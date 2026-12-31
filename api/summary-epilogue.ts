import type { VercelRequest, VercelResponse } from '@vercel/node';

type EpilogueTone = 'editorial' | 'warm' | 'witty';

const TONE_GUIDE: Record<EpilogueTone, string> = {
  editorial: '独立生活杂志卷首语风格：克制、有画面感、细腻高级，不堆砌鸡汤和感叹号。',
  warm: '温暖真诚的私人日记风格：像老朋友在旁轻声回顾这段日子，温柔自然、有温度。',
  witty: '轻松机智的幽默风格：带一点朋友间的善意调侃和生活观察，风趣鲜活、绝不油腻尴尬。',
};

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
    const tone: EpilogueTone =
      body.tone === 'warm' || body.tone === 'witty' ? body.tone : 'editorial';
    const stats = body.stats || {};
    const highlights = Array.isArray(body.highlights) ? body.highlights.slice(0, 28) : [];

    const systemPrompt = [
      '你是 ALIBI LOG（一本安静、有审美的生活档案手帐）的策展编辑。',
      '请根据用户提供的这一时间段的真实生活记录摘要，提炼出 3 个精准凝练的中文关键词（每个 2-4 字），并写一段 80-120 字的总结寄语。',
      `写作风格：${TONE_GUIDE[tone]}`,
      mode === 'shared'
        ? `这是共享空间「${spaceName || '共同回忆'}」的多人共同回忆总结，请使用“你们”作为人称，突出共同经历的默契与陪伴感。`
        : '这是用户的个人生活总结，请使用“你”或自然陈述语气。',
      '严格要求：',
      '1. 严禁出现“在这段时间里，你一共记录了X条”这类机械报数套话；',
      '2. 请自然地把记录里真实出现过的 2-3 个具体细节（如某本书、某场演出、某座城市、某道菜或某次同行）织进文字里，让人读到会心一笑；',
      '3. 只返回合法 JSON，格式严格为：{"keywords":["词1","词2","词3"],"epilogue":"寄语正文"}，不要输出任何额外解释或 Markdown 代码块。',
    ].join('\n');

    const userPayload = JSON.stringify({
      range: rangeLabel,
      stats,
      highlights,
    });

    const dsRes = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        temperature: 0.85,
        max_tokens: 320,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPayload },
        ],
      }),
    });

    if (!dsRes.ok) {
      const errText = await dsRes.text().catch(() => '');
      return res.status(502).json({ error: `DeepSeek 请求失败 (${dsRes.status}): ${errText.slice(0, 120)}` });
    }

    const data = (await dsRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content?.trim() || '{}';
    const parsed = JSON.parse(rawContent) as { keywords?: unknown; epilogue?: unknown };

    const keywords = Array.isArray(parsed.keywords)
      ? parsed.keywords
          .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
          .map((k) => k.trim())
          .slice(0, 3)
      : [];
    const epilogue = typeof parsed.epilogue === 'string' ? parsed.epilogue.trim() : '';

    if (!epilogue) {
      return res.status(502).json({ error: '未能生成有效寄语，请稍后重试' });
    }

    return res.status(200).json({ keywords, epilogue });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '生成寄语失败';
    return res.status(500).json({ error: msg });
  }
}
