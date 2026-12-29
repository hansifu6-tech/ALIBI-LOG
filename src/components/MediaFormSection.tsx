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
} from 'lucide-react';
import { supabase } from '../supabase';
import type { MediaCategory, MediaMetadata } from '../types';

export const MEDIA_CATEGORIES: {
  id: MediaCategory;
  label: string;
  creatorLabel: string;
  icon: typeof BookOpen;
}[] = [
  { id: 'book', label: '图书', creatorLabel: '作者', icon: BookOpen },
  { id: 'movie', label: '电影', creatorLabel: '导演', icon: Clapperboard },
  { id: 'tv', label: '剧集', creatorLabel: '导演/主创', icon: Tv },
  { id: 'music', label: '音乐', creatorLabel: '歌手/音乐人', icon: Disc3 },
  { id: 'podcast', label: '播客', creatorLabel: '主播', icon: Mic },
  { id: 'game', label: '游戏', creatorLabel: '开发商', icon: Gamepad2 },
];

export function getMediaCategoryMeta(cat?: MediaCategory) {
  return MEDIA_CATEGORIES.find((c) => c.id === cat) || MEDIA_CATEGORIES[0];
}

export function getCoverProxyUrl(url?: string): string {
  if (!url) return '';
  if (url.includes('supabase.co/storage') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  return `/api/media-cover?url=${encodeURIComponent(url)}`;
}

/**
 * Downloads an external cover via our Vercel proxy, compresses to WebP (~20-40KB),
 * and uploads to Supabase Storage so covers never break if NeoDB changes/stops.
 */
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

    // Compress to WebP max 400px wide
    const img = await createImageBitmap(blob);
    const maxW = 400;
    const scale = img.width > maxW ? maxW / img.width : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return coverUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const webpBlob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.82),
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
  category: string;
  title: string;
  creators?: string[];
  year?: number;
  genres?: string[];
  regions?: string[];
  coverUrl?: string;
  externalUrl?: string;
  apiUrl?: string;
  brief?: string;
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
  const [pickingUuid, setPickingUuid] = useState<string | null>(null);
  const [searchError, setSearchError] = useState('');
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
        setSearchError(json?.error || '搜索失败，可直接手动填写');
        setResults([]);
      } else {
        setResults(Array.isArray(json?.items) ? json.items : []);
        if (!json?.items?.length) {
          setSearchError('未找到匹配作品，可切换分类或直接手动填写');
        }
      }
    } catch {
      setSearchError('无法连接搜索服务，可直接手动填写');
      setResults([]);
    } finally {
      setSearching(false);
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

    if (detailed.title) onTitleChange(detailed.title);
    onChange({
      ...value,
      creators: detailed.creators?.length ? detailed.creators : value.creators,
      year: detailed.year ?? value.year,
      genres: detailed.genres?.length ? detailed.genres : value.genres,
      regions: detailed.regions?.length ? detailed.regions : value.regions,
      coverUrl: detailed.coverUrl || value.coverUrl,
      externalUrl: detailed.externalUrl || value.externalUrl,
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
        <label className="block text-xs font-black text-amber-800/80 mb-2">作品类型</label>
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

      {/* 2. NeoDB 搜索联想 */}
      <div className="relative">
        <label className="block text-xs font-black text-amber-800/80 mb-1.5">
          快速检索作品信息（NeoDB）
        </label>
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
              placeholder={`输入${catMeta.label}名搜索，自动填入封面与信息…`}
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
                正在检索 NeoDB…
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

      {/* 3. 元数据卡片（自动填充，也支持手动微调） */}
      <div className="p-3.5 rounded-2xl bg-amber-50/40 border border-amber-200/60 space-y-3">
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
                value={(value.creators || []).join(' / ')}
                onChange={(e) => onChange({ ...value, creators: parseTags(e.target.value) })}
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
                placeholder="如 中国 / 日本"
                className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200/70 bg-white text-xs text-slate-700 focus:outline-none focus:border-amber-600"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-slate-500 mb-1">题材/流派</label>
              <input
                type="text"
                value={(value.genres || []).join(' / ')}
                onChange={(e) => onChange({ ...value, genres: parseTags(e.target.value) })}
                placeholder="如 科幻 / 悬疑 / 剧情"
                className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200/70 bg-white text-xs text-slate-700 focus:outline-none focus:border-amber-600"
              />
            </div>
          </div>
        </div>

        {/* 电影专属：影院 / 家里 */}
        {value.category === 'movie' && (
          <div className="flex items-center justify-between pt-1 border-t border-amber-200/50">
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
        <div className="flex items-center justify-between pt-1 border-t border-amber-200/50">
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
