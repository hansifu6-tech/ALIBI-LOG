import type { VercelRequest, VercelResponse } from '@vercel/node';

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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: '尚未在 Vercel 配置 DEEPSEEK_API_KEY' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const mode = body.mode === 'shared' ? 'shared' : 'personal';
    const spaceName = typeof body.spaceName === 'string' ? body.spaceName.trim() : '';
    const rangeLabel = typeof body.rangeLabel === 'string' ? body.rangeLabel.trim() : '这段时间';

    const systemPrompt = [
      '你是 ALIBI LOG 的私人生活档案馆编辑，正在为读者写一封真诚、克制、极具画面感的阶段总结信笺。',
      mode === 'shared'
        ? `这是一份共享空间「${spaceName || '共同回忆'}」的共同回忆总结，请使用“你们”作为人称，写出彼此陪伴与共同经历的默契。`
        : '这是一份个人生活总结，请使用第二人称“你”，像一位细心且懂分寸的老朋友，温柔地把这段日子讲给你听。',
      '',
      '写作要求（极其重要）：',
      '1. 输出一个 5-10 字的专属意象标题（如「在剧场与书页之间」「台下最亮的那盏灯」），不带书名号。',
      '2. 正文为 3 段散文式短段落（总字数 180-260 字），**严禁写成诗歌分行体**，必须是自然流畅的散文句子。',
      '3. **严禁报菜名和机械报数**：绝对不要出现“你一共记录了X条、去了X个地方、看了X部电影”或把一堆书名/店名生硬串成流水账。',
      '4. **按生活切面组织**：',
      '   - 第 1 段：提炼一个清晰的生活侧面（例如坚持的习惯、忙碌中的认真、或走过的城市与烟火气），写具体动作、画面与情绪，只顺口点出 1-2 个最传神的细节。',
      '   - 第 2 段：提炼另一个反差或热爱侧面（例如在剧场、书影音、美食或吐槽里展现出的真实性格与审美底色，高分偏爱与毫不留情的锐评都可以化作鲜活的观察）。',
      '   - 第 3 段：先用一句有画面感的**并置/反差金句**收束全篇（把上述两个看似无关的侧面温柔合拢），最后落回一句**具体而不空泛的祝愿**（与用户真正在坚持的习惯、热爱或下一步有关）。',
      '5. 语气克制真诚，不堆砌鸡汤、不滥用感叹号、不油腻。',
      '6. 只返回合法 JSON，不要输出任何额外解释或代码块：{"title":"专属标题","paragraphs":["第一段","第二段","第三段"]}',
    ].join('\n');

    const userPayload = JSON.stringify({
      range: rangeLabel,
      habits: Array.isArray(body.habits) ? body.habits.slice(0, 10) : [],
      cities: Array.isArray(body.cities) ? body.cities.slice(0, 15) : [],
      topRated: Array.isArray(body.topRated) ? body.topRated.slice(0, 8) : [],
      lowRatedOrSalty: Array.isArray(body.lowRatedOrSalty) ? body.lowRatedOrSalty.slice(0, 5) : [],
      highlights: Array.isArray(body.highlights) ? body.highlights.slice(0, 24) : [],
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
