import { useState } from 'react';
import {
  BookOpen,
  Clapperboard,
  Tv,
  Disc3,
  Mic,
  Gamepad2,
  Search,
  Loader2,
  X,
  Star,
  Film,
  Home,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../supabase';
import type { MediaCategory, MediaCreator, MediaMetadata } from '../types';

export const MEDIA_CATEGORIES: {
  id: MediaCategory;
  label: string;
  creatorLabel: string;
  sourceHint: string;
  icon: typeof BookOpen;
}[] = [
  { id: 'book', label: '图书', creatorLabel: '作者', sourceHint: 'NeoDB + AI清洗', icon: BookOpen },
  { id: 'movie', label: '电影', creatorLabel: '导演', sourceHint: 'TMDB 标准库', icon: Clapperboard },
  { id: 'tv', label: '剧集', creatorLabel: '导演/主创', sourceHint: 'TMDB 标准库', icon: Tv },
  { id: 'music', label: '音乐', creatorLabel: '歌手/音乐人', sourceHint: 'Apple Music', icon: Disc3 },
  { id: 'podcast', label: '播客', creatorLabel: '主播', sourceHint: 'Apple Podcasts', icon: Mic },
  { id: 'game', label: '游戏', creatorLabel: '开发商', sourceHint: 'NeoDB + AI清洗', icon: Gamepad2 },
];

export const READING_LANGUAGES = ['中文', '英文', '日文', '法文', '德文', '其他'];

export const STANDARD_GENRES_BY_CATEGORY: Record<MediaCategory, string[]> = {
  book: ['小说', '文学', '社科', '历史', '哲学', '传记', '科幻', '悬疑推理', '心理', '商业经济', '科普', '艺术设计', '随笔散文', '诗歌戏剧', '漫画绘本'],
  movie: ['剧情', '喜剧', '动作', '科幻', '悬疑', '惊悚', '爱情', '动画', '纪录片', '犯罪', '奇幻', '冒险', '战争', '历史', '家庭', '音乐', '恐怖'],
  tv: ['剧情', '喜剧', '动作', '科幻', '悬疑', '惊悚', '爱情', '动画', '纪录片', '犯罪', '奇幻', '冒险', '战争', '历史', '家庭', '综艺'],
  music: ['流行', '华语流行', '摇滚', '独立/另类', '民谣', '爵士', '古典', '电子', '嘻哈说唱', 'R&B', '原声配乐', '轻音乐'],
  podcast: ['文化', '闲聊', '科技', '商业', '历史', '社会', '心理', '喜剧', '影视书评', '生活方式'],
  game: ['角色扮演', '动作冒险', '策略解谜', '独立游戏', '模拟经营', '叙事互动', '射击', '体育竞速'],
};

function filterToStandardGenres(category: MediaCategory, raw?: string[]): string[] {
  if (!raw?.length) return [];
  const allowed = STANDARD_GENRES_BY_CATEGORY[category] || [];
  const out: string[] = [];
  for (const g of raw) {
    if (allowed.includes(g) && !out.includes(g)) {
      out.push(g);
    } else {
      // Fuzzy match (e.g. "悬疑" -> "悬疑推理" for books)
      const hit = allowed.find((a) => a.includes(g) || g.includes(a));
      if (hit && !out.includes(hit)) out.push(hit);
    }
  }
  return out;
}

export function getMediaCategoryMeta(cat?: MediaCategory) {
  return MEDIA_CATEGORIES.find((c) => c.id === cat) || MEDIA_CATEGORIES[0];
}

export function normalizeCreatorList(creators?: (MediaCreator | string)[]): MediaCreator[] {
  if (!Array.isArray(creators)) return [];
  return creators
    .map((c) => (typeof c === 'string' ? { name: c.trim() } : { name: (c?.name || '').trim(), canonicalId: c?.canonicalId }))
    .filter((c) => c.name);
}

export function creatorNamesText(creators?: (MediaCreator | string)[]): string {
  return normalizeCreatorList(creators).map((c) => c.name).join(' / ');
}

export function getCoverProxyUrl(url?: string): string {
  if (!url) return '';
  if (url.includes('supabase.co/storage') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  return `/api/media-cover?url=${encodeURIComponent(url)}`;
}

export async function localizeMediaCover(coverUrl?: string): Promise<string | undefined> {
  if (!coverUrl) return undefined;
  if (coverUrl.includes('supabase.co/storage')) return coverUrl;

  try {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return coverUrl;

    const resp = await fetch(getCoverProxyUrl(coverUrl));
    if (!resp.ok) return coverUrl;
    const blob = await resp.blob();

    const img = await createImageBitmap(blob);
    const maxW = 420;
    const scale = img.width > maxW ? maxW / img.width : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return coverUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const webpBlob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.84),
    );
    if (!webpBlob) return coverUrl;

    const filePath = `${userId}/media-covers/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.webp`;
    const { error } = await supabase.storage.from('images').upload(filePath, webpBlob, {
      contentType: 'image/webp',
      cacheControl: '31536000',
      upsert: false,
    });
    if (error) return coverUrl;

    const { data } = supabase.storage.from('images').getPublicUrl(filePath);
    return data?.publicUrl || coverUrl;
  } catch {
    return coverUrl;
  }
}

interface SearchCandidate {
  uuid: string;
  source?: 'tmdb' | 'neodb' | 'itunes' | 'ai';
  category: string;
  title: string;
  creators?: MediaCreator[];
  year?: number;
  genres?: string[];
  regions?: string[];
  originalLanguage?: string;
  readingLanguage?: string;
  coverUrl?: string;
  externalUrl?: string;
  apiUrl?: string;
  brief?: string;
  aiCleaned?: boolean;
}

interface MediaFormSectionProps {
  title: string;
  onTitleChange: (title: string) => void;
  value: MediaMetadata;
  onChange: (next: MediaMetadata) => void;
}

export function MediaFormSection({ title, onTitleChange, value, onChange }: MediaFormSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [aiFilling, setAiFilling] = useState(false);
  const [pickingUuid, setPickingUuid] = useState<string | null>(null);
  const [searchError, setSearchError] = useState('');
  const [aiBadge, setAiBadge] = useState(false);
  const [results, setResults] = useState<SearchCandidate[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);

  const catMeta = getMediaCategoryMeta(value.category);

  const handleSearch = async () => {
    const q = (searchQuery || title).trim();
    if (!q) return;
    setSearching(true);
    setSearchError('');
    setShowDropdown(true);
    try {
      const resp = await fetch(
        `/api/media-search?q=${encodeURIComponent(q)}&category=${encodeURIComponent(value.category)}`,
      );
      const json = await resp.json();
      if (!resp.ok) {
        setSearchError(json?.error || '搜索失败，可点「AI 补全」或手动填写');
        setResults([]);
      } else {
        setResults(Array.isArray(json?.items) ? json.items : []);
        if (!json?.items?.length) {
          setSearchError('未找到匹配作品，可点「AI 补全」或直接手动填写');
        }
      }
    } catch {
      setSearchError('无法连接搜索服务，可直接手动填写');
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleAiFill = async () => {
    const q = (title || searchQuery).trim();
    if (!q) {
      setSearchError('请先输入作品名称，再点击 AI 补全');
      setShowDropdown(true);
      return;
    }
    setAiFilling(true);
    setSearchError('');
    try {
      const params = new URLSearchParams({ ai: '1', title: q, category: value.category });
      const existingCreators = creatorNamesText(value.creators);
      if (existingCreators) params.set('creators', existingCreators);
      if (value.year) params.set('year', String(value.year));
      const resp = await fetch(`/api/media-search?${params.toString()}`);
      const json = await resp.json();
      if (!resp.ok || !json?.item) {
        setSearchError(json?.error || 'AI 补全失败，请检查 Vercel 是否配置 DEEPSEEK_API_KEY');
        setShowDropdown(true);
      } else {
        const d = json.item as SearchCandidate;
        if (!title.trim() && d.title) onTitleChange(d.title);
        setAiBadge(true);
        onChange({
          ...value,
          creators: d.creators?.length ? d.creators : value.creators,
          year: d.year ?? value.year,
          genres: d.genres?.length ? filterToStandardGenres(value.category, d.genres) : value.genres,
          regions: d.regions?.length ? d.regions : value.regions,
          originalLanguage: d.originalLanguage || value.originalLanguage,
          readingLanguage: value.category === 'book' ? (value.readingLanguage || '中文') : undefined,
          source: value.source || 'ai',
        });
      }
    } catch {
      setSearchError('AI 补全连接失败');
      setShowDropdown(true);
    } finally {
      setAiFilling(false);
    }
  };

  const handlePickCandidate = async (item: SearchCandidate) => {
    setPickingUuid(item.uuid);
    let detailed = item;
    if (item.apiUrl) {
      try {
        const resp = await fetch(`/api/media-search?detail=${encodeURIComponent(item.apiUrl)}`);
        if (resp.ok) {
          const json = await resp.json();
          if (json?.item) detailed = { ...item, ...json.item };
        }
      } catch {
        // Keep basic search fields
      }
    }
    setPickingUuid(null);
    setShowDropdown(false);
    setAiBadge(!!detailed.aiCleaned);

    if (detailed.title) onTitleChange(detailed.title);
    onChange({
      ...value,
      creators: detailed.creators || [],
      year: detailed.year,
      genres: filterToStandardGenres(value.category, detailed.genres),
      regions: detailed.regions || [],
      originalLanguage: detailed.originalLanguage || undefined,
      readingLanguage: value.category === 'book' ? (detailed.readingLanguage || '中文') : undefined,
      coverUrl: detailed.coverUrl || undefined,
      externalUrl: detailed.externalUrl || undefined,
      source: detailed.source || value.source,
    });
  };

  const parseTags = (raw: string) =>
    raw
      .split(/[,，、/|]/)
      .map((s) => s.trim())
      .filter(Boolean);

  return (
    <div className="space-y-4">
      {/* 1. 子类切换 */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-black text-amber-800/80">作品类型</label>
          <span className="text-[10px] font-semibold text-amber-700/60">{catMeta.sourceHint}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MEDIA_CATEGORIES.map((c) => {
            const Icon = c.icon;
            const active = value.category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    category: c.id,
                    watchMode: c.id === 'movie' ? value.watchMode : undefined,
                    readingLanguage: c.id === 'book' ? (value.readingLanguage || '中文') : undefined,
                  })
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  active
                    ? 'bg-amber-700 text-white border-amber-700 shadow-sm'
                    : 'bg-amber-50/60 text-amber-900/70 border-amber-200/70 hover:bg-amber-100/70'
                }`}
              >
                <Icon size={13} />
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 多源检索 + AI 补全 */}
      <div className="relative">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs font-black text-amber-800/80">快速检索作品信息</label>
          <button
            type="button"
            onClick={handleAiFill}
            disabled={aiFilling}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100/80 text-amber-800 hover:bg-amber-200/80 disabled:opacity-60 transition-colors"
          >
            {aiFilling ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
            AI 智能补全
          </button>
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-700/50" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSearch();
                }
              }}
              placeholder={`输入${catMeta.label}名搜索，自动填入封面与标准元数据…`}
              className="w-full pl-8 pr-8 py-2 rounded-xl border border-amber-200/80 bg-amber-50/40 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-600/30 focus:border-amber-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setResults([]);
                  setShowDropdown(false);
                  setSearchError('');
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleSearch}
            disabled={searching}
            className="px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-xs font-bold shrink-0 inline-flex items-center gap-1.5 transition-colors"
          >
            {searching ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            搜索
          </button>
        </div>

        {showDropdown && (
          <div className="mt-2 rounded-2xl border border-amber-200/80 bg-white shadow-lg overflow-hidden max-h-64 overflow-y-auto">
            {searching ? (
              <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin text-amber-700" />
                正在检索…
              </div>
            ) : searchError ? (
              <div className="p-3 text-xs text-amber-800 bg-amber-50/60 flex items-center justify-between gap-2">
                <span>{searchError}</span>
                <button
                  type="button"
                  onClick={() => setShowDropdown(false)}
                  className="text-amber-700 font-bold shrink-0"
                >
                  关闭
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {results.map((item) => (
                  <button
                    key={item.uuid || item.title}
                    type="button"
                    onClick={() => handlePickCandidate(item)}
                    className="w-full p-2.5 flex items-start gap-2.5 text-left hover:bg-amber-50/60 transition-colors"
                  >
                    {item.coverUrl ? (
                      <img
                        src={getCoverProxyUrl(item.coverUrl)}
                        alt={item.title}
                        className="w-9 h-12 rounded-md object-cover bg-slate-100 shrink-0 border border-slate-200/60"
                      />
                    ) : (
                      <div className="w-9 h-12 rounded-md bg-amber-50 border border-amber-200/60 shrink-0 flex items-center justify-center text-amber-700/40">
                        <catMeta.icon size={16} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-800 truncate flex items-center gap-1.5">
                        <span className="truncate">{item.title}</span>
                        {item.year && (
                          <span className="text-[10px] font-medium text-slate-400 shrink-0">
                            ({item.year})
                          </span>
                        )}
                      </div>
                      {item.brief && (
                        <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 leading-snug">
                          {item.brief}
                        </div>
                      )}
                    </div>
                    {pickingUuid === item.uuid && (
                      <Loader2 size={14} className="animate-spin text-amber-700 shrink-0 mt-1" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. 标准化元数据卡片（自动填充 + AI 清洗，可手动微调） */}
      <div className="p-3.5 rounded-2xl bg-amber-50/40 border border-amber-200/60 space-y-3">
        {aiBadge && (
          <div className="flex items-center gap-1 text-[10px] font-bold text-amber-700/80">
            <Sparkles size={11} />
            <span>已由 DeepSeek 自动标准化译名、国家、语言与分类（可自由微调）</span>
          </div>
        )}

        <div className="flex gap-3 items-start">
          {value.coverUrl && (
            <div className="relative shrink-0 group">
              <img
                src={getCoverProxyUrl(value.coverUrl)}
                alt={title || '封面'}
                className="w-14 h-20 rounded-lg object-cover shadow-sm border border-amber-200/80 bg-white"
              />
              <button
                type="button"
                title="移除封面"
                onClick={() => onChange({ ...value, coverUrl: undefined })}
                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-800/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X size={11} />
              </button>
            </div>
          )}
          <div className="flex-1 grid grid-cols-2 gap-2.5 min-w-0">
            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {catMeta.creatorLabel}
              </label>
              <input
                type="text"
                value={creatorNamesText(value.creators)}
                onChange={(e) => {
                  const names = parseTags(e.target.value);
                  const existing = normalizeCreatorList(value.creators);
                  onChange({
                    ...value,
                    creators: names.map((name, idx) => ({
                      name,
                      canonicalId: existing[idx]?.name === name ? existing[idx]?.canonicalId : undefined,
                    })),
                  });
                }}
                placeholder={`输入${catMeta.creatorLabel}（多个用 / 分隔）`}
                className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200/70 bg-white text-xs text-slate-700 focus:outline-none focus:border-amber-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">年份</label>
              <input
                type="number"
                value={value.year ?? ''}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  onChange({ ...value, year: e.target.value ? (Number.isNaN(n) ? undefined : n) : undefined });
                }}
                placeholder="如 2024"
                className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200/70 bg-white text-xs text-slate-700 focus:outline-none focus:border-amber-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">国家/地区</label>
              <input
                type="text"
                value={(value.regions || []).join(' / ')}
                onChange={(e) => onChange({ ...value, regions: parseTags(e.target.value) })}
                placeholder="如 中国 / 秘鲁"
                className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200/70 bg-white text-xs text-slate-700 focus:outline-none focus:border-amber-600"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {value.category === 'book' ? '原著语言' : '原声语言'}
              </label>
              <input
                type="text"
                value={value.originalLanguage || ''}
                onChange={(e) => onChange({ ...value, originalLanguage: e.target.value.trim() || undefined })}
                placeholder="如 中文 / 英语"
                className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200/70 bg-white text-xs text-slate-700 focus:outline-none focus:border-amber-600"
              />
            </div>
          </div>
        </div>

        {/* 固定标准题材/流派（多选胶囊，自动勾选 + 可手动点选） */}
        <div className="space-y-1.5 pt-1.5 border-t border-amber-200/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500">题材 / 流派（可多选）</span>
            {value.genres && value.genres.length > 0 && (
              <button
                type="button"
                onClick={() => onChange({ ...value, genres: [] })}
                className="text-[10px] font-bold text-slate-400 hover:text-rose-500"
              >
                清空
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(STANDARD_GENRES_BY_CATEGORY[value.category] || []).map((g) => {
              const active = (value.genres || []).includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    const prev = value.genres || [];
                    const next = active ? prev.filter((x) => x !== g) : [...prev, g];
                    onChange({ ...value, genres: next });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                    active
                      ? 'bg-amber-700 text-white border-amber-700 shadow-xs'
                      : 'bg-white text-slate-600 border-amber-200/70 hover:bg-amber-50'
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </div>

        {/* 图书专属：阅读语言 */}
        {value.category === 'book' && (
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-200/50">
            <span className="text-[11px] font-bold text-slate-500 shrink-0">阅读语言</span>
            <div className="flex flex-wrap justify-end gap-1">
              {READING_LANGUAGES.map((lang) => {
                const active = (value.readingLanguage || '中文') === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => onChange({ ...value, readingLanguage: lang })}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold border transition-all ${
                      active
                        ? 'bg-amber-700 text-white border-amber-700'
                        : 'bg-white text-slate-600 border-amber-200/70 hover:bg-amber-50'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 电影专属：影院 / 家里 */}
        {value.category === 'movie' && (
          <div className="flex items-center justify-between pt-1.5 border-t border-amber-200/50">
            <span className="text-[11px] font-bold text-slate-500">观看方式</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    watchMode: value.watchMode === 'cinema' ? undefined : 'cinema',
                  })
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                  value.watchMode === 'cinema'
                    ? 'bg-amber-700 text-white border-amber-700'
                    : 'bg-white text-slate-600 border-amber-200/70 hover:bg-amber-50'
                }`}
              >
                <Film size={12} />
                影院看
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    watchMode: value.watchMode === 'home' ? undefined : 'home',
                  })
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                  value.watchMode === 'home'
                    ? 'bg-amber-700 text-white border-amber-700'
                    : 'bg-white text-slate-600 border-amber-200/70 hover:bg-amber-50'
                }`}
              >
                <Home size={12} />
                家里看
              </button>
            </div>
          </div>
        )}

        {/* 评分 */}
        <div className="flex items-center justify-between pt-1.5 border-t border-amber-200/50">
          <span className="text-[11px] font-bold text-slate-500">个人评分</span>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = (value.score || 0) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => onChange({ ...value, score: value.score === star ? 0 : star })}
                    className="p-0.5 transition-transform active:scale-90"
                  >
                    <Star
                      size={16}
                      className={active ? 'fill-amber-500 text-amber-500' : 'text-slate-300'}
                    />
                  </button>
                );
              })}
            </div>
            <input
              type="number"
              min={0}
              max={5}
              step={0.1}
              value={value.score || ''}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChange({
                  ...value,
                  score: e.target.value ? Math.min(5, Math.max(0, v)) : undefined,
                });
              }}
              placeholder="0-5"
              className="w-14 px-2 py-1 rounded-lg border border-amber-200/70 bg-white text-xs font-bold text-center text-amber-800 focus:outline-none focus:border-amber-600"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
