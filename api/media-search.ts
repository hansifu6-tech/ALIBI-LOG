const NEODB_BASE = 'https://neodb.social';
const ALLOWED_CATEGORIES = new Set(['book', 'movie', 'tv', 'music', 'podcast', 'game']);

function pickText(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  return '';
}

function pickLocalizedTitle(item: any): string {
  if (Array.isArray(item?.localized_title)) {
    const zh = item.localized_title.find(
      (t: any) => typeof t?.lang === 'string' && t.lang.toLowerCase().startsWith('zh') && t?.text,
    );
    if (zh?.text) return String(zh.text).trim();
  }
  return pickText(item?.display_title) || pickText(item?.title);
}

function normalizeList(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => (typeof x === 'string' ? x.trim() : pickText((x as any)?.name)))
    .filter(Boolean)
    .slice(0, 8);
}

function extractCreators(item: any): string[] {
  const raw =
    item?.author ||
    item?.director ||
    item?.artist ||
    item?.developer ||
    item?.host ||
    item?.playwright ||
    [];
  return normalizeList(raw).slice(0, 5);
}

function extractYear(item: any): number | undefined {
  const candidates = [item?.year, item?.pub_year, item?.release_year];
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isInteger(n) && n >= 1800 && n <= 2100) return n;
  }
  const dateStr = pickText(item?.release_date || item?.pub_date);
  const m = dateStr.match(/^(\d{4})/);
  if (m) return Number(m[1]);
  return undefined;
}

function normalizeItem(item: any) {
  const category = pickText(item?.category) || 'book';
  const apiUrl = pickText(item?.api_url);
  const rawUrl = pickText(item?.url);
  const externalUrl = rawUrl
    ? rawUrl.startsWith('http')
      ? rawUrl
      : `${NEODB_BASE}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`
    : '';
  return {
    uuid: pickText(item?.uuid) || pickText(item?.id),
    category,
    title: pickLocalizedTitle(item),
    creators: extractCreators(item),
    year: extractYear(item),
    genres: normalizeList(item?.genre || item?.tags),
    regions: normalizeList(item?.area || item?.region || item?.country),
    coverUrl: pickText(item?.cover_image_url),
    externalUrl,
    apiUrl,
    brief: pickText(item?.brief).slice(0, 180),
  };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const token = process.env.NEODB_ACCESS_TOKEN?.trim();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'ALIBI-LOG/1.1',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const detail = pickText(req.query?.detail);
    if (detail) {
      if (!/^\/[a-z]+\/[a-zA-Z0-9_-]+$/.test(detail)) {
        return res.status(400).json({ error: 'Invalid detail path' });
      }
      const resp = await fetch(`${NEODB_BASE}/api${detail}`, { headers });
      if (!resp.ok) {
        return res.status(resp.status).json({
          error: resp.status === 429 ? 'NeoDB 请求过于频繁，请稍后再试' : '获取作品详情失败',
        });
      }
      const json = await resp.json();
      return res.status(200).json({ item: normalizeItem(json) });
    }

    const q = pickText(req.query?.q);
    if (!q) {
      return res.status(200).json({ items: [] });
    }
    const category = pickText(req.query?.category);
    const params = new URLSearchParams({ query: q, page: '1' });
    if (category && ALLOWED_CATEGORIES.has(category)) {
      params.set('category', category);
    }

    const resp = await fetch(`${NEODB_BASE}/api/catalog/search?${params.toString()}`, { headers });
    if (!resp.ok) {
      return res.status(resp.status).json({
        error:
          resp.status === 401 || resp.status === 403
            ? '需要在 Vercel 配置 NEODB_ACCESS_TOKEN 后使用搜索'
            : resp.status === 429
              ? 'NeoDB 搜索限流中，请稍后再试或手动填写'
              : 'NeoDB 搜索暂时不可用，可直接手动填写',
      });
    }

    const json = await resp.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    const items = list.slice(0, 12).map(normalizeItem);
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ items });
  } catch (err: any) {
    return res.status(502).json({
      error: '连接 NeoDB 失败，可直接手动填写',
      detail: err?.message || 'unknown',
    });
  }
}
