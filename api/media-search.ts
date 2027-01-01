const NEODB_BASE = 'https://neodb.social';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p/w500';
const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const mediaAiCounters = new Map<string, number>();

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
  const day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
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
        return { ok: false, status: 429, error: `今日书影音 AI 补全次数已达上限（${dailyLimit} 次/天），明天再来吧` };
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
    // fallback
  }
  const memKey = `${userId}:${kind}:${day}`;
  const used = mediaAiCounters.get(memKey) || 0;
  if (used >= dailyLimit) {
    return { ok: false, status: 429, error: `今日书影音 AI 补全次数已达上限（${dailyLimit} 次/天），明天再来吧` };
  }
  mediaAiCounters.set(memKey, used + 1);
  return { ok: true };
}

const STANDARD_BOOK_GENRES = [
  '小说', '文学', '社科', '历史', '哲学', '传记', '科幻',
  '悬疑推理', '心理', '商业经济', '科普', '艺术设计', '随笔散文', '诗歌戏剧', '漫画绘本',
];

const STANDARD_VIDEO_GENRES = [
  '剧情', '喜剧', '动作', '科幻', '悬疑', '惊悚', '爱情',
  '动画', '纪录片', '犯罪', '奇幻', '冒险', '战争', '历史', '家庭', '音乐', '恐怖', '综艺',
];

const STANDARD_MUSIC_GENRES = [
  '流行', '华语流行', '摇滚', '独立/另类', '民谣', '爵士',
  '古典', '电子', '嘻哈说唱', 'R&B', '原声配乐', '轻音乐',
];

const ISO_COUNTRY_ZH: Record<string, string> = {
  CN: '中国', HK: '中国香港', TW: '中国台湾', US: '美国', GB: '英国', JP: '日本',
  KR: '韩国', FR: '法国', DE: '德国', IT: '意大利', ES: '西班牙', RU: '俄罗斯',
  SU: '俄罗斯', CA: '加拿大', AU: '澳大利亚', NZ: '新西兰', IN: '印度', BR: '巴西',
  MX: '墨西哥', AR: '阿根廷', CL: '智利', CO: '哥伦比亚', PE: '秘鲁', SE: '瑞典',
  NO: '挪威', DK: '丹麦', FI: '芬兰', NL: '荷兰', BE: '比利时', CH: '瑞士',
  AT: '奥地利', PL: '波兰', CZ: '捷克', IE: '爱尔兰', PT: '葡萄牙', GR: '希腊',
  TR: '土耳其', IR: '伊朗', IL: '以色列', TH: '泰国', VN: '越南', SG: '新加坡',
  MY: '马来西亚', ID: '印度尼西亚', PH: '菲律宾', ZA: '南非', EG: '埃及', UA: '乌克兰',
};

const ISO_LANG_ZH: Record<string, string> = {
  zh: '中文', cn: '中文', yue: '粤语', en: '英语', ja: '日语', ko: '韩语',
  fr: '法语', de: '德语', es: '西班牙语', it: '意大利语', ru: '俄语', pt: '葡萄牙语',
  ar: '阿拉伯语', hi: '印地语', th: '泰语', sv: '瑞典语', da: '丹麦语', no: '挪威语',
  fi: '芬兰语', nl: '荷兰语', pl: '波兰语', tr: '土耳其语', fa: '波斯语', he: '希伯来语',
  el: '希腊语', cs: '捷克语', vi: '越南语', id: '印尼语',
};

const ITUNES_GENRE_ZH: Record<string, string> = {
  Pop: '流行', Mandopop: '华语流行', Cantopop: '华语流行', 'C-Pop': '华语流行',
  'J-Pop': '流行', 'K-Pop': '流行', Rock: '摇滚', Alternative: '独立/另类',
  Indie: '独立/另类', Folk: '民谣', 'Singer/Songwriter': '民谣', Jazz: '爵士',
  Classical: '古典', Electronic: '电子', Dance: '电子', 'Hip-Hop/Rap': '嘻哈说唱',
  'R&B/Soul': 'R&B', Soundtrack: '原声配乐', Instrumental: '轻音乐', Easy: '轻音乐',
};

const COUNTRY_ABBR_MAP: Record<string, string> = {
  中: '中国', 美: '美国', 英: '英国', 日: '日本', 法: '法国', 德: '德国',
  俄: '俄罗斯', 苏: '俄罗斯', 意: '意大利', 西: '西班牙', 韩: '韩国', 加: '加拿大',
  澳: '澳大利亚', 奥: '奥地利', 荷: '荷兰', 瑞: '瑞士', 葡: '葡萄牙', 印: '印度',
  哥: '哥伦比亚', 阿: '阿根廷', 智: '智利', 捷: '捷克', 波: '波兰', 希: '希腊',
  以: '以色列', 挪: '挪威', 丹: '丹麦', 芬: '芬兰', 爱: '爱尔兰', 秘: '秘鲁',
};

function pickText(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function pickYear(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isInteger(val) && val >= 1800 && val <= 2100) return val;
  if (typeof val === 'string') {
    const m = val.match(/(\d{4})/);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1800 && n <= 2100) return n;
    }
  }
  return undefined;
}

function slugKey(prefix: string, raw: string): string {
  return `${prefix}:${raw.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

// ── DeepSeek AI Normalization Helper ─────────────────────────────────
async function cleanWithDeepSeek(input: {
  category: string;
  title: string;
  rawCreators?: string[];
  rawYear?: number;
  rawRegions?: string[];
  rawGenres?: string[];
  rawLanguage?: string;
  brief?: string;
}) {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) return null;

  const allowedGenres =
    input.category === 'book'
      ? STANDARD_BOOK_GENRES
      : input.category === 'movie' || input.category === 'tv'
        ? STANDARD_VIDEO_GENRES
        : input.category === 'music'
          ? STANDARD_MUSIC_GENRES
          : input.category === 'podcast'
            ? ['文化', '闲聊', '科技', '商业', '历史', '社会', '心理', '喜剧', '影视书评', '生活方式']
            : ['角色扮演', '动作冒险', '策略解谜', '独立游戏', '模拟经营', '叙事互动', '射击', '体育竞速'];

  const prompt = `你是书影音数据标准化清洗官。请根据以下作品信息（结合你的可靠常识），输出严格 JSON，不要包含任何多余文字：
作品类型: ${input.category}
标题: ${input.title}
原始创作者: ${JSON.stringify(input.rawCreators || [])}
原始年份: ${input.rawYear ?? '未知'}
原始地区: ${JSON.stringify(input.rawRegions || [])}
原始语言: ${input.rawLanguage || '未知'}
原始杂乱标签: ${JSON.stringify(input.rawGenres || [])}
简介: ${(input.brief || '').slice(0, 260)}

请返回 JSON 字段（尽量补全，不要轻易留空）：
{
  "creators": [
    { "name": "大陆最常用简体中文标准译名（不含国籍前缀如[美]）；若原始创作者已有名字必须保留", "canonicalName": "外文标准原名（中文作者则填标准中文名），用于跨译名去重统计" }
  ],
  "year": 4位整数年份或null（图书优先填该书首版或中文版出版年份，影视填上映/首播年份）,
  "regions": ["标准简体中文国家或地区名，如 中国、美国、日本、英国、法国、秘鲁、中国香港、中国台湾，最多2个；若作者为中国大陆常见中文姓名且无外国前缀，填[\"中国\"]"],
  "originalLanguage": "标准简体中文语言名，如 中文、英语、日语、法语、西班牙语、德语、俄语、韩语、意大利语、粤语；中国作者作品填\"中文\"",
  "genres": ["严格仅从以下列表中选1-2个最贴切的分类，禁止自造词: ${allowedGenres.join('、')}"]
}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const resp = await fetch(DEEPSEEK_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: '你是一个严谨的书影音元数据标准化助手，只返回合法 JSON。' },
          { role: 'user', content: prompt },
        ],
      }),
    });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = await resp.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content);
    const allowedSet = new Set(allowedGenres);
    const creators = Array.isArray(parsed.creators)
      ? parsed.creators
          .map((c: any) => {
            const name = pickText(c?.name);
            const canonical = pickText(c?.canonicalName) || name;
            return name ? { name, canonicalId: slugKey('creator', canonical) } : null;
          })
          .filter(Boolean)
          .slice(0, 4)
      : undefined;
    const genres = Array.isArray(parsed.genres)
      ? parsed.genres.map(pickText).filter((g: string) => allowedSet.has(g)).slice(0, 3)
      : undefined;
    const regions = Array.isArray(parsed.regions)
      ? parsed.regions.map(pickText).filter(Boolean).slice(0, 3)
      : undefined;
    return {
      creators: creators?.length ? creators : undefined,
      year: pickYear(parsed.year),
      regions: regions?.length ? regions : undefined,
      originalLanguage: pickText(parsed.originalLanguage) || undefined,
      genres: genres?.length ? genres : undefined,
    };
  } catch {
    return null;
  }
}

// ── TMDB (Movie & TV) ────────────────────────────────────────────────
function tmdbHeaders() {
  const key = process.env.TMDB_API_KEY?.trim() || '';
  const isJwt = key.length > 45 && key.includes('.');
  return {
    key,
    isJwt,
    headers: isJwt
      ? { Accept: 'application/json', Authorization: `Bearer ${key}` }
      : { Accept: 'application/json' },
  };
}

function buildTmdbUrl(path: string, params: Record<string, string>) {
  const { key, isJwt } = tmdbHeaders();
  const sp = new URLSearchParams({ language: 'zh-CN', ...params });
  if (!isJwt && key) sp.set('api_key', key);
  return `${TMDB_BASE}${path}?${sp.toString()}`;
}

async function searchTmdb(category: 'movie' | 'tv', q: string) {
  const { key, headers } = tmdbHeaders();
  if (!key) return null;
  const resp = await fetch(buildTmdbUrl(`/search/${category}`, { query: q, include_adult: 'false' }), { headers });
  if (!resp.ok) return null;
  const json = await resp.json();
  const list = Array.isArray(json?.results) ? json.results : [];
  return list.slice(0, 12).map((item: any) => ({
    uuid: `tmdb:${category}:${item.id}`,
    source: 'tmdb',
    category,
    title: pickText(item.title || item.name || item.original_title || item.original_name),
    year: pickYear(item.release_date || item.first_air_date),
    coverUrl: item.poster_path ? `${TMDB_IMG}${item.poster_path}` : '',
    externalUrl: `https://www.themoviedb.org/${category}/${item.id}`,
    apiUrl: `tmdb:${category}:${item.id}`,
    brief: pickText(item.overview).slice(0, 180),
  }));
}

async function detailTmdb(category: 'movie' | 'tv', id: string) {
  const { key, headers } = tmdbHeaders();
  if (!key) return null;
  const resp = await fetch(buildTmdbUrl(`/${category}/${id}`, { append_to_response: 'credits' }), { headers });
  if (!resp.ok) return null;
  const item = await resp.json();

  // Extract directors (movie) or creators/directors (tv) with canonical TMDB person ID
  let rawPeople: { id: number; name: string }[] = [];
  if (category === 'movie') {
    const crew = Array.isArray(item?.credits?.crew) ? item.credits.crew : [];
    rawPeople = crew
      .filter((p: any) => p.job === 'Director')
      .map((p: any) => ({ id: p.id, name: pickText(p.name) }))
      .filter((p: any) => p.name);
  } else {
    const createdBy = Array.isArray(item?.created_by) ? item.created_by : [];
    rawPeople = createdBy
      .map((p: any) => ({ id: p.id, name: pickText(p.name) }))
      .filter((p: any) => p.name);
    if (!rawPeople.length) {
      const crew = Array.isArray(item?.credits?.crew) ? item.credits.crew : [];
      rawPeople = crew
        .filter((p: any) => p.job === 'Director' || p.job === 'Executive Producer')
        .slice(0, 2)
        .map((p: any) => ({ id: p.id, name: pickText(p.name) }))
        .filter((p: any) => p.name);
    }
  }
  rawPeople = rawPeople.slice(0, 3);

  const regions: string[] = [];
  const prodCountries = Array.isArray(item?.production_countries) ? item.production_countries : [];
  for (const c of prodCountries) {
    const code = pickText(c?.iso_3166_1).toUpperCase();
    if (code) regions.push(ISO_COUNTRY_ZH[code] || pickText(c?.name) || code);
  }
  if (!regions.length && Array.isArray(item?.origin_country)) {
    for (const code of item.origin_country) {
      const up = String(code).toUpperCase();
      regions.push(ISO_COUNTRY_ZH[up] || up);
    }
  }

  const origLangCode = pickText(item?.original_language).toLowerCase();
  const originalLanguage = ISO_LANG_ZH[origLangCode] || origLangCode || undefined;

  const genres = Array.isArray(item?.genres)
    ? item.genres.map((g: any) => pickText(g?.name)).filter(Boolean).slice(0, 3)
    : [];

  let creators = rawPeople.map((p) => ({
    name: p.name,
    canonicalId: `tmdb:${p.id}`,
  }));

  // If director names are in Latin script (TMDB often stores person names in English), normalize to Chinese via DeepSeek while keeping exact tmdb:id!
  const hasLatinCreator = creators.some((c) => /^[A-Za-z0-9\s.'-]+$/.test(c.name));
  if (hasLatinCreator && process.env.DEEPSEEK_API_KEY) {
    const ai = await cleanWithDeepSeek({
      category,
      title: pickText(item.title || item.name),
      rawCreators: creators.map((c) => c.name),
      rawYear: pickYear(item.release_date || item.first_air_date),
      rawRegions: regions,
      rawGenres: genres,
      rawLanguage: originalLanguage,
      brief: pickText(item.overview),
    });
    if (ai?.creators?.length) {
      creators = creators.map((orig, idx) => ({
        name: ai.creators![idx]?.name || orig.name,
        canonicalId: orig.canonicalId, // Preserve immutable TMDB person ID!
      }));
    }
  }

  return {
    uuid: `tmdb:${category}:${item.id}`,
    source: 'tmdb',
    category,
    title: pickText(item.title || item.name || item.original_title || item.original_name),
    creators,
    year: pickYear(item.release_date || item.first_air_date),
    genres,
    regions: Array.from(new Set(regions)).slice(0, 3),
    originalLanguage,
    coverUrl: item.poster_path ? `${TMDB_IMG}${item.poster_path}` : '',
    externalUrl: `https://www.themoviedb.org/${category}/${item.id}`,
    brief: pickText(item.overview).slice(0, 180),
  };
}

// ── Apple iTunes Search (Music & Podcast, free no key) ───────────────
async function searchItunes(category: 'music' | 'podcast', q: string) {
  const entity = category === 'music' ? 'album' : 'podcast';
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=cn&entity=${entity}&limit=12`;
  const resp = await fetch(url);
  if (!resp.ok) return [];
  const json = await resp.json();
  const list = Array.isArray(json?.results) ? json.results : [];
  return list.map((item: any) => {
    const art = pickText(item.artworkUrl100).replace('100x100bb', '600x600bb');
    const rawGenre = pickText(item.primaryGenreName);
    const mappedGenre = ITUNES_GENRE_ZH[rawGenre] || rawGenre;
    const artistName = pickText(item.artistName);
    return {
      uuid: `itunes:${category}:${item.collectionId || item.trackId}`,
      source: 'itunes',
      category,
      title: pickText(item.collectionName || item.trackName),
      creators: artistName
        ? [{ name: artistName, canonicalId: item.artistId ? `itunes:${item.artistId}` : slugKey('creator', artistName) }]
        : [],
      year: pickYear(item.releaseDate),
      genres: mappedGenre ? [mappedGenre] : [],
      regions: [],
      originalLanguage: undefined,
      coverUrl: art,
      externalUrl: pickText(item.collectionViewUrl || item.trackViewUrl),
      apiUrl: '', // Already complete; optional AI enrich on client if desired
      brief: [artistName, pickYear(item.releaseDate), mappedGenre].filter(Boolean).join(' · '),
    };
  });
}

// ── NeoDB (Books & Games + Fallback) ─────────────────────────────────
function neodbHeaders() {
  const token = process.env.NEODB_ACCESS_TOKEN?.trim();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'ALIBI-LOG/1.2',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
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

function parseNeoCreators(item: any) {
  const raw = item?.author || item?.director || item?.artist || item?.developer || item?.host || [];
  const list = Array.isArray(raw) ? raw.map((x) => (typeof x === 'string' ? x.trim() : pickText(x?.name))).filter(Boolean) : [];
  const creators: { name: string; canonicalId: string }[] = [];
  const regions = new Set<string>(
    Array.isArray(item?.area || item?.region)
      ? (item.area || item.region).map((x: any) => pickText(x)).filter(Boolean)
      : [],
  );
  const prefixRe = /^[\[【(（]\s*([^\]】)）]{1,10})\s*[\]】)）]\s*(.+)$/;
  for (const entry of list) {
    const m = entry.match(prefixRe);
    if (m) {
      const rc = m[1].trim();
      const cn = m[2].trim();
      if (rc) regions.add(COUNTRY_ABBR_MAP[rc] || rc);
      if (cn) creators.push({ name: cn, canonicalId: slugKey('creator', cn) });
    } else {
      creators.push({ name: entry, canonicalId: slugKey('creator', entry) });
    }
  }
  return { creators: creators.slice(0, 4), regions: Array.from(regions).slice(0, 3) };
}

async function searchNeodb(category: string, q: string) {
  const params = new URLSearchParams({ query: q, page: '1' });
  if (category) params.set('category', category);
  const resp = await fetch(`${NEODB_BASE}/api/catalog/search?${params.toString()}`, { headers: neodbHeaders() });
  if (!resp.ok) {
    throw new Error(
      resp.status === 401 || resp.status === 403
        ? '需要配置 NEODB_ACCESS_TOKEN'
        : resp.status === 429
          ? 'NeoDB 搜索限流中，请稍后再试'
          : 'NeoDB 搜索暂时不可用',
    );
  }
  const json = await resp.json();
  const list = Array.isArray(json?.data) ? json.data : [];
  return list.slice(0, 12).map((item: any) => {
    const rawUrl = pickText(item?.url);
    const { creators, regions } = parseNeoCreators(item);
    return {
      uuid: pickText(item?.uuid),
      source: 'neodb',
      category: pickText(item?.category) || category,
      title: pickLocalizedTitle(item),
      creators,
      year: pickYear(item?.year || item?.pub_year || item?.release_date),
      regions,
      coverUrl: pickText(item?.cover_image_url),
      externalUrl: rawUrl ? (rawUrl.startsWith('http') ? rawUrl : `${NEODB_BASE}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`) : '',
      apiUrl: pickText(item?.api_url),
      brief: pickText(item?.brief).slice(0, 180),
    };
  });
}

async function detailNeodb(detailPath: string) {
  const resp = await fetch(`${NEODB_BASE}/api${detailPath}`, { headers: neodbHeaders() });
  if (!resp.ok) return null;
  const item = await resp.json();
  const category = pickText(item?.category) || 'book';
  const title = pickLocalizedTitle(item);
  const { creators: fallbackCreators, regions: fallbackRegions } = parseNeoCreators(item);
  const fallbackYear = pickYear(item?.year || item?.pub_year || item?.release_date);
  const rawTags = Array.isArray(item?.genre || item?.tags)
    ? (item.genre || item.tags).map((x: any) => pickText(x)).filter(Boolean)
    : [];
  const rawLang = Array.isArray(item?.language) ? pickText(item.language[0]) : pickText(item?.language);
  const rawUrl = pickText(item?.url);

  // Run DeepSeek AI cleaning to unify author names, fill missing year/country/originalLanguage, and map to clean standard genres!
  const ai = await cleanWithDeepSeek({
    category,
    title,
    rawCreators: fallbackCreators.map((c) => c.name),
    rawYear: fallbackYear,
    rawRegions: fallbackRegions,
    rawGenres: rawTags,
    rawLanguage: rawLang,
    brief: pickText(item?.brief),
  });

  return {
    uuid: pickText(item?.uuid),
    source: 'neodb',
    category,
    title,
    creators: ai?.creators || fallbackCreators,
    year: fallbackYear || ai?.year,
    genres: ai?.genres || [],
    regions: ai?.regions || fallbackRegions,
    originalLanguage: ai?.originalLanguage || (rawLang ? ISO_LANG_ZH[rawLang.toLowerCase()] || rawLang : undefined),
    readingLanguage: category === 'book' ? '中文' : undefined,
    coverUrl: pickText(item?.cover_image_url),
    externalUrl: rawUrl ? (rawUrl.startsWith('http') ? rawUrl : `${NEODB_BASE}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`) : '',
    brief: pickText(item?.brief).slice(0, 180),
    aiCleaned: !!ai,
  };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // 1. Standalone AI completion button ("✨ AI 智能补全")
    if (req.query?.ai === '1') {
      const title = pickText(req.query?.title);
      const category = pickText(req.query?.category) || 'book';
      const rawCreators = pickText(req.query?.creators)
        ? pickText(req.query?.creators).split(/[,，、/|]/).map((s) => s.trim()).filter(Boolean)
        : undefined;
      const rawYear = pickYear(req.query?.year);
      if (!title) return res.status(400).json({ error: '请先输入作品名称' });
      if (!process.env.DEEPSEEK_API_KEY) {
        return res.status(400).json({ error: '尚未在 Vercel 配置 DEEPSEEK_API_KEY' });
      }
      const quota = await checkAndConsumeAiQuota(req, 'media', 20);
      if (!quota.ok) {
        return res.status(quota.status).json({ error: quota.error });
      }
      const ai = await cleanWithDeepSeek({ category, title, rawCreators, rawYear });
      if (!ai) return res.status(502).json({ error: 'AI 补全暂时不可用，请手动填写' });
      return res.status(200).json({
        item: {
          title,
          category,
          source: 'ai',
          creators: ai.creators || [],
          year: ai.year ?? rawYear,
          genres: ai.genres || [],
          regions: ai.regions || [],
          originalLanguage: ai.originalLanguage,
          readingLanguage: category === 'book' ? '中文' : undefined,
          aiCleaned: true,
        },
      });
    }

    // 2. Detail lookup (TMDB or NeoDB + DeepSeek normalization)
    const detail = pickText(req.query?.detail);
    if (detail) {
      const tmdbMatch = detail.match(/^tmdb:(movie|tv):(\d+)$/);
      if (tmdbMatch) {
        const item = await detailTmdb(tmdbMatch[1] as 'movie' | 'tv', tmdbMatch[2]);
        if (!item) return res.status(502).json({ error: '获取 TMDB 详情失败' });
        return res.status(200).json({ item });
      }
      if (/^\/[a-z]+\/[a-zA-Z0-9_-]+$/.test(detail)) {
        const item = await detailNeodb(detail);
        if (!item) return res.status(502).json({ error: '获取 NeoDB 详情失败' });
        return res.status(200).json({ item });
      }
      return res.status(400).json({ error: 'Invalid detail path' });
    }

    // 3. Search dispatch by category
    const q = pickText(req.query?.q);
    const category = pickText(req.query?.category) || 'book';
    if (!q) return res.status(200).json({ items: [] });

    // Movie & TV: prefer TMDB (authoritative year, canonical person IDs, clean genres & languages), fallback to NeoDB if TMDB key not set yet
    if (category === 'movie' || category === 'tv') {
      const tmdbItems = await searchTmdb(category, q);
      if (tmdbItems) {
        res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
        return res.status(200).json({ items: tmdbItems, provider: 'tmdb' });
      }
    }

    // Music & Podcast: Apple iTunes Search (free, no key, crisp covers & canonical artistId)
    if (category === 'music' || category === 'podcast') {
      const itunesItems = await searchItunes(category, q);
      if (itunesItems.length > 0) {
        res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
        return res.status(200).json({ items: itunesItems, provider: 'itunes' });
      }
    }

    // Book & Game (and fallback for others): NeoDB
    const neodbItems = await searchNeodb(category, q);
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ items: neodbItems, provider: 'neodb' });
  } catch (err: any) {
    return res.status(502).json({
      error: err?.message || '检索暂时不可用，可使用「AI 补全」或手动填写',
    });
  }
}
