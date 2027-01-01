import type { VercelRequest, VercelResponse } from '@vercel/node';

export const maxDuration = 60;

const memoryCounters = new Map<string, number>();

function todayKey(): string {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

async function checkAndConsumeAiQuota(
  req: VercelRequest,
  kind: 'epilogue' | 'media',
  dailyLimit: number,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

  if (!supabaseUrl || !supabaseAnonKey) return { ok: true };
  if (!token) return { ok: false, status: 401, error: '请先登录后再使用 AI 功能' };

  let userId = '';
  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: supabaseAnonKey },
    });
    if (!userRes.ok) return { ok: false, status: 401, error: '登录状态已失效，请刷新页面重新登录' };
    const userData = (await userRes.json()) as { id?: string };
    userId = userData.id || '';
    if (!userId) return { ok: false, status: 401, error: '无法验证用户身份' };
  } catch {
    return { ok: false, status: 502, error: '身份校验服务暂时不可用，请稍后重试' };
  }

  const day = todayKey();
  const restHeaders = {
    Authorization: `Bearer ${token}`,
    apikey: supabaseAnonKey,
    'Content-Type': 'application/json',
  };

  try {
    const queryUrl = `${supabaseUrl}/rest/v1/summary_awards?user_id=eq.${encodeURIComponent(
      userId,
    )}&scope=eq.ai_quota&period_key=eq.${encodeURIComponent(day)}&select=awards`;
    const getRes = await fetch(queryUrl, { headers: restHeaders });
    if (getRes.ok) {
      const rows = (await getRes.json()) as Array<{ awards?: Record<string, number> }>;
      const currentObj: Record<string, number> =
        rows[0]?.awards && typeof rows[0].awards === 'object' && !Array.isArray(rows[0].awards)
          ? { ...rows[0].awards }
          : {};
      const used = Number(currentObj[kind] || 0);
      if (used >= dailyLimit) {
        return { ok: false, status: 429, error: `今日总结寄语次数已达上限（${dailyLimit} 次/天），明天再来吧` };
      }
      currentObj[kind] = used + 1;
      await fetch(`${supabaseUrl}/rest/v1/summary_awards?on_conflict=user_id,scope,period_key`, {
        method: 'POST',
        headers: { ...restHeaders, Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({
          user_id: userId,
          scope: 'ai_quota',
          period_key: day,
          awards: currentObj,
          updated_at: new Date().toISOString(),
        }),
      });
      return { ok: true };
    }
  } catch {
    // fallback to memory counter
  }

  const memKey = `${userId}:${kind}:${day}`;
  const used = memoryCounters.get(memKey) || 0;
  if (used >= dailyLimit) {
    return { ok: false, status: 429, error: `今日总结寄语次数已达上限（${dailyLimit} 次/天），明天再来吧` };
  }
  memoryCounters.set(memKey, used + 1);
  return { ok: true };
}

function extractJsonObject(text: string): { title?: string; paragraphs?: string[] } {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  const slice = start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed;
  return JSON.parse(slice) as { title?: string; paragraphs?: string[] };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: '尚未在 Vercel 配置 DEEPSEEK_API_KEY' });
  }

  const quota = await checkAndConsumeAiQuota(req, 'epilogue', 5);
  if (!quota.ok) {
    return res.status(quota.status).json({ error: quota.error });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const mode = body.mode === 'shared' ? 'shared' : 'personal';
    const spaceName = typeof body.spaceName === 'string' ? body.spaceName.trim() : '';
    const rangeLabel = typeof body.rangeLabel === 'string' ? body.rangeLabel.trim() : '这段时间';

    const systemPrompt = [
      '你是 ALIBI LOG 的私人生活档案馆编辑，正在为读者写一封真诚、温柔、有分寸的阶段总结信笺。',
      mode === 'shared'
        ? `这是一份共享空间「${spaceName || '共同回忆'}」的共同回忆总结，请使用“你们”作为人称，写出彼此陪伴与共同经历的温暖默契。`
        : '这是一份个人生活总结，请使用第二人称“你”，像一位懂你且真诚的老朋友，温柔地肯定你认真走过的这段日子。',
      '',
      '写作原则（极其重要，务必严格遵守）：',
      '1. 输出一个 5-10 字的专属短标题，温润自然，不带书名号。',
      '2. 正文为 3 段自然流畅的散文段落（总字数控制在 260-340 字，每段约 80-115 字，内容丰满但不拖沓），**严禁写成诗歌分行体**。',
      '3. **只写正向、温暖、肯定的内容**：严禁出现任何负面评价、挑刺或揭短（例如不要说“节奏松散”“断断续续”“没坚持住”），也不要引用或调侃用户的吐槽/差评原话。',
      '4. **总分得宜、克制留白**：',
      '   - 不要把太多琐碎的日常细节堆在一起，更不要把不搭边的生活细节生硬拼贴成奇怪的比喻（如“XX配XX”）；',
      '   - 每段以一句温暖真诚的**总括观察**起笔，只轻描淡写带出 1-2 个真正有温度、有画面的细节作为落点，点到为止，保持干净舒展的阅读感；',
      '   - 严禁报数流水账（不要说“你一共记录了X条、去了X个地方”）。',
      '5. **三段结构**：',
      '   - 第 1 段：看见你在日常里的认真与坚持（如习惯、学习、阅读或认真生活的步调）；',
      '   - 第 2 段：看见你对世界的热爱与敏锐（如在剧场、书影音、旅途或好味里收获的心动与快乐）；',
      '   - 第 3 段：用一句自然真诚的总结收束，最后落回一句具体而温柔的祝愿。',
      '6. 只返回合法 JSON，不要输出任何额外解释或代码块：{"title":"专属标题","paragraphs":["第一段","第二段","第三段"]}',
    ].join('\n');

    const userPayload = JSON.stringify({
      range: rangeLabel,
      habits: Array.isArray(body.habits) ? body.habits.slice(0, 10) : [],
      cities: Array.isArray(body.cities) ? body.cities.slice(0, 15) : [],
      topRated: Array.isArray(body.topRated) ? body.topRated.slice(0, 8) : [],
      highlights: Array.isArray(body.highlights) ? body.highlights.slice(0, 20) : [],
    });

    const callDeepSeek = async (model: string) => {
      const payload: Record<string, unknown> = {
        model,
        max_tokens: model === 'deepseek-reasoner' ? 2200 : 600,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPayload },
        ],
      };
      if (model === 'deepseek-chat') {
        payload.temperature = 0.85;
        payload.response_format = { type: 'json_object' };
      }
      return fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
      });
    };

    let dsRes = await callDeepSeek('deepseek-reasoner');
    if (!dsRes.ok) {
      dsRes = await callDeepSeek('deepseek-chat');
    }

    if (!dsRes.ok) {
      const errText = await dsRes.text().catch(() => '');
      return res.status(502).json({ error: `DeepSeek 请求失败 (${dsRes.status}): ${errText.slice(0, 120)}` });
    }

    const data = (await dsRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content?.trim() || '';
    const parsed = extractJsonObject(rawContent);

    const title = typeof parsed.title === 'string' ? parsed.title.trim().replace(/^[《「]|[》」]$/g, '') : '';
    const paragraphs = Array.isArray(parsed.paragraphs)
      ? parsed.paragraphs
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .map((p) => p.trim())
      : [];

    if (!title || paragraphs.length === 0) {
      return res.status(502).json({ error: '未能生成有效寄语，请稍后重试' });
    }

    return res.status(200).json({ title, paragraphs });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '生成寄语失败';
    return res.status(500).json({ error: msg });
  }
}
