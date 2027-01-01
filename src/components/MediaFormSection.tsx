import React, { useEffect, useRef, useState } from 'react';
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
  Film,
  Home,
  Sparkles,
  Plus,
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
  renderRating: (value: number, onChange: (val: number) => void) => React.ReactNode;
}

export function MediaFormSection({
  title,
  onTitleChange,
  value,
  onChange,
  renderRating,
}: MediaFormSectionProps) {
  const [searching, setSearching] = useState(false);
  const [aiFilling, setAiFilling] = useState(false);
  const [pickingUuid, setPickingUuid] = useState<string | null>(null);
  const [searchError, setSearchError] = useState('');
  const [aiBadge, setAiBadge] = useState(false);
  const [results, setResults] = useState<SearchCandidate[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [newCreatorInput, setNewCreatorInput] = useState('');

  // Suppress auto-search immediately after user picks a candidate or when modal loads existing title
  const skipAutoSearchRef = useRef(true);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showDropdown) return;
    const onPointerDown = (e: PointerEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDropdown(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showDropdown]);

  const catMeta = getMediaCategoryMeta(value.category);
  const creatorList = normalizeCreatorList(value.creators);

  const runSearch = async (q: string, category: MediaCategory) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setResults([]);
      setShowDropdown(false);
      return;
    }
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setSearchError('');
    setShowDropdown(true);
    try {
      const resp = await fetch(
        `/api/media-search?q=${encodeURIComponent(trimmed)}&category=${encodeURIComponent(category)}`,
        { signal: controller.signal },
      );
      const json = await resp.json();
      if (!resp.ok) {
        setSearchError(json?.error || '搜索失败，可点「AI 补全」或手动填写');
        setResults([]);
      } else {
        setResults(Array.isArray(json?.items) ? json.items : []);
        if (!json?.items?.length) {
          setSearchError('未找到匹配作品，可直接保留此名称并手动填写或点「AI 补全」');
        }
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setSearchError('无法连接搜索服务，可直接手动填写');
      setResults([]);
    } finally {
      if (searchAbortRef.current === controller) {
        setSearching(false);
      }
    }
  };

  // Debounced auto-autocomplete as user types (like AMap POI autocomplete)
  useEffect(() => {
    if (skipAutoSearchRef.current) {
      skipAutoSearchRef.current = false;
      return;
    }
    const q = title.trim();
    if (q.length < 2) {
      setResults([]);
      setShowDropdown(false);
      return;
    }
    const timer = setTimeout(() => {
      void runSearch(q, value.category);
    }, 450);
    return () => clearTimeout(timer);
  }, [title, value.category]);

  const handleAiFill = async () => {
    const q = title.trim();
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
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      const resp = await fetch(`/api/media-search?${params.toString()}`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      });
      const json = await resp.json();
      if (!resp.ok || !json?.item) {
        setSearchError(json?.error || 'AI 补全失败，请检查 Vercel 是否配置 DEEPSEEK_API_KEY');
        setShowDropdown(true);
      } else {
        const d = json.item as SearchCandidate;
        setAiBadge(true);
        setShowDropdown(false);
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

    if (detailed.title) {
      skipAutoSearchRef.current = true;
      onTitleChange(detailed.title);
    }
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

  const addCreator = () => {
    const names = newCreatorInput
      .split(/[,，、/|]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!names.length) return;
    const next = [...creatorList];
    for (const n of names) {
      if (!next.some((c) => c.name === n)) {
        next.push({ name: n });
      }
    }
    onChange({ ...value, creators: next });
    setNewCreatorInput('');
  };

  const removeCreator = (idx: number) => {
    const next = creatorList.filter((_, i) => i !== idx);
    onChange({ ...value, creators: next });
  };

  const parseTags = (raw: string) =>
    raw
      .split(/[,，、/|]/)
      .map((s) => s.trim())
      .filter(Boolean);

  return (
    <div className="space-y-4">
      {/* 1. 作品类型 */}
      <div className="space-y-2">
        <label className="block text-sm font-bold text-gray-700">👓 作品类型</label>
        <div className="flex flex-wrap gap-1.5">
          {MEDIA_CATEGORIES.map((c) => {
            const Icon = c.icon;
            const active = value.category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  skipAutoSearchRef.current = true;
                  onChange({
                    ...value,
                    category: c.id,
                    watchMode: c.id === 'movie' ? value.watchMode : undefined,
                    readingLanguage: c.id === 'book' ? (value.readingLanguage || '中文') : undefined,
                  });
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  active
                    ? 'bg-rose-500 text-white border-rose-500 shadow-sm'
                    : 'bg-rose-50/60 text-rose-700/70 border-rose-200/70 hover:bg-rose-100/70'
                }`}
              >
                <Icon size={13} />
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 合并的作品名称 + 自动防抖联想检索框 */}
      <div ref={searchBoxRef} className="space-y-2 relative">
        <div className="flex items-center justify-between">
          <label className="text-sm font-bold text-gray-700">作品名称</label>
          <button
            type="button"
            onClick={handleAiFill}
            disabled={aiFilling}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100/80 text-rose-700 hover:bg-rose-200/80 disabled:opacity-60 transition-colors"
          >
            {aiFilling ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
            AI 智能补全
          </button>
        </div>

        <div className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void runSearch(title, value.category);
                }
              }}
              placeholder={`输入${catMeta.label}名自动联想，或直接手动输入…`}
              className="w-full p-3 pr-16 rounded-xl border border-gray-200 bg-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none text-sm text-slate-900 transition-all"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {title && (
                <button
                  type="button"
                  onClick={() => {
                    skipAutoSearchRef.current = true;
                    onTitleChange('');
                    setResults([]);
                    setShowDropdown(false);
                    setSearchError('');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="button"
                title="立即搜索"
                onClick={() => void runSearch(title, value.category)}
                disabled={searching}
                className="p-1.5 rounded-lg bg-rose-50 text-rose-500 hover:bg-rose-100 transition-colors"
              >
                {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              </button>
            </div>
          </div>
        </div>

        {showDropdown && (
          <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl border border-rose-200/80 bg-white shadow-xl overflow-hidden max-h-64 overflow-y-auto">
            {searching ? (
              <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin text-rose-500" />
                正在联想检索…
              </div>
            ) : searchError ? (
              <div className="p-3 text-xs text-rose-700 bg-rose-50/60 flex items-center justify-between gap-2">
                <span>{searchError}</span>
                <button
                  type="button"
                  onClick={() => setShowDropdown(false)}
                  className="text-rose-500 font-bold shrink-0"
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
                    className="w-full p-2.5 flex items-start gap-2.5 text-left hover:bg-rose-50/60 transition-colors"
                  >
                    {item.coverUrl ? (
                      <img
                        src={getCoverProxyUrl(item.coverUrl)}
                        alt={item.title}
                        className="w-9 h-12 rounded-md object-cover bg-slate-100 shrink-0 border border-slate-200/60"
                      />
                    ) : (
                      <div className="w-9 h-12 rounded-md bg-rose-50 border border-rose-200/60 shrink-0 flex items-center justify-center text-rose-500/40">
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
                      <Loader2 size={14} className="animate-spin text-rose-500 shrink-0 mt-1" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {aiBadge && (
        <div className="flex items-center gap-1 text-[11px] font-semibold text-rose-500/80">
          <Sparkles size={12} />
          <span>已由 DeepSeek 自动标准化译名、国家、语言与分类（可自由微调）</span>
        </div>
      )}

      {/* 3. 作品元数据容器（封面 + 创作者 + 年份/国家/语言 + 题材 + 阅读语言/观看方式） */}
      <div className="p-3.5 rounded-2xl bg-rose-50/40 border border-rose-200/60 space-y-3.5">
      <div className="flex gap-3.5 items-start">
        {value.coverUrl && (
          <div className="relative shrink-0 group">
            <img
              src={getCoverProxyUrl(value.coverUrl)}
              alt={title || '封面'}
              className="w-16 h-24 rounded-xl object-cover shadow-sm border border-slate-200/80 bg-white"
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

        <div className="flex-1 space-y-3 min-w-0">
          {/* 创作者：独立人物胶囊，清晰区分多位作者/导演 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-gray-600">{catMeta.creatorLabel}</label>
            <div className="flex flex-wrap items-center gap-1.5">
              {creatorList.map((c, idx) => (
                <span
                  key={`${c.name}-${idx}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200/80"
                >
                  <span>{c.name}</span>
                  <button
                    type="button"
                    onClick={() => removeCreator(idx)}
                    className="text-rose-500/50 hover:text-rose-500 transition-colors"
                    aria-label={`移除 ${c.name}`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={newCreatorInput}
                  onChange={(e) => setNewCreatorInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCreator();
                    }
                  }}
                  onBlur={addCreator}
                  placeholder={`+ 添加${catMeta.creatorLabel}`}
                  className="w-28 px-2.5 py-1 rounded-full border border-dashed border-gray-300 bg-white text-xs text-slate-700 focus:outline-none focus:border-rose-500"
                />
                {newCreatorInput.trim() && (
                  <button
                    type="button"
                    onClick={addCreator}
                    className="p-1 rounded-full bg-rose-500 text-white"
                  >
                    <Plus size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 年份 / 国家 / 语言 */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">年份</label>
              <input
                type="number"
                value={value.year ?? ''}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  onChange({ ...value, year: e.target.value ? (Number.isNaN(n) ? undefined : n) : undefined });
                }}
                placeholder="2025"
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-rose-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">国家/地区</label>
              <input
                type="text"
                value={(value.regions || []).join(' / ')}
                onChange={(e) => onChange({ ...value, regions: parseTags(e.target.value) })}
                placeholder="中国"
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-rose-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                {value.category === 'book' ? '原著语言' : '原声语言'}
              </label>
              <input
                type="text"
                value={value.originalLanguage || ''}
                onChange={(e) => onChange({ ...value, originalLanguage: e.target.value.trim() || undefined })}
                placeholder="中文"
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4. 固定标准题材/流派 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-gray-600">题材 / 流派（可多选）</label>
          {value.genres && value.genres.length > 0 && (
            <button
              type="button"
              onClick={() => onChange({ ...value, genres: [] })}
              className="text-[11px] font-bold text-slate-400 hover:text-rose-500"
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
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                  active
                    ? 'bg-rose-500 text-white border-rose-500 shadow-xs'
                    : 'bg-white text-slate-600 border-gray-200 hover:border-rose-300'
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. 图书阅读语言 / 电影观看方式 */}
      {value.category === 'book' && (
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-gray-600">阅读语言</div>
          <div className="flex flex-wrap gap-1.5">
            {READING_LANGUAGES.map((lang) => {
              const active = (value.readingLanguage || '中文') === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onChange({ ...value, readingLanguage: lang })}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                    active
                      ? 'bg-rose-500 text-white border-rose-500'
                      : 'bg-white text-slate-600 border-gray-200 hover:border-rose-300'
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {value.category === 'movie' && (
        <div className="flex items-center justify-between pt-1.5 border-t border-rose-200/50">
          <span className="text-xs font-bold text-gray-600">观看方式</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...value,
                  watchMode: value.watchMode === 'cinema' ? undefined : 'cinema',
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                value.watchMode === 'cinema'
                  ? 'bg-rose-500 text-white border-rose-500'
                  : 'bg-white text-slate-600 border-gray-200 hover:border-rose-300'
              }`}
            >
              <Film size={13} />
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
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                value.watchMode === 'home'
                  ? 'bg-rose-500 text-white border-rose-500'
                  : 'bg-white text-slate-600 border-gray-200 hover:border-rose-300'
              }`}
            >
              <Home size={13} />
              家里看
            </button>
          </div>
        </div>
      )}
      </div>

      {/* 6. 复用美食/演出同款 0.1 精度评分组件（与全局标签、感想同层级字号） */}
      <div className="space-y-2">
        <label className="block text-sm font-bold text-gray-700">⭐ 个人评分</label>
        {renderRating(value.score || 0, (val) =>
          onChange({ ...value, score: val > 0 ? val : undefined }),
        )}
      </div>
    </div>
  );
}
