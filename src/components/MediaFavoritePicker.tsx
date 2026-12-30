import { useEffect, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import type { MediaCategory, MediaCreator } from '../types';
import type { Place } from './favoriteModel';
import { MEDIA_CATEGORIES, getMediaCategoryMeta, getCoverProxyUrl } from './MediaFormSection';

interface Candidate {
  uuid: string;
  category: string;
  title: string;
  creators?: MediaCreator[];
  year?: number;
  genres?: string[];
  regions?: string[];
  originalLanguage?: string;
  coverUrl?: string;
  externalUrl?: string;
  apiUrl?: string;
  brief?: string;
}

export function MediaFavoritePicker({
  name,
  place,
  onSelect,
}: {
  name: string;
  place: Place;
  onSelect: (patch: { name?: string; place: Place }) => void;
}) {
  const category = (place.mediaCategory as MediaCategory) || 'book';
  const catMeta = getMediaCategoryMeta(category);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [pickingUuid, setPickingUuid] = useState<string | null>(null);
  const [results, setResults] = useState<Candidate[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const runSearch = async (q: string, cat: MediaCategory) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setResults([]);
      setOpen(false);
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSearching(true);
    setError('');
    setOpen(true);
    try {
      const resp = await fetch(
        `/api/media-search?q=${encodeURIComponent(trimmed)}&category=${encodeURIComponent(cat)}`,
        { signal: controller.signal },
      );
      const json = await resp.json();
      if (!resp.ok) {
        setError(json?.error || '搜索失败，可直接保留上方名称收藏');
        setResults([]);
      } else {
        setResults(Array.isArray(json?.items) ? json.items : []);
        if (!json?.items?.length) setError('未找到匹配作品，可直接保留上方名称收藏');
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setError('无法连接搜索服务');
      setResults([]);
    } finally {
      if (abortRef.current === controller) setSearching(false);
    }
  };

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const t = setTimeout(() => void runSearch(q, category), 450);
    return () => clearTimeout(t);
  }, [query, category]);

  const pick = async (item: Candidate) => {
    setPickingUuid(item.uuid);
    let detailed = item;
    if (item.apiUrl) {
      try {
        const resp = await fetch(`/api/media-search?detail=${encodeURIComponent(item.apiUrl)}`);
        if (resp.ok) {
          const json = await resp.json();
          if (json?.item) detailed = { ...item, ...json.item };
        }
      } catch {}
    }
    setPickingUuid(null);
    setOpen(false);
    const creators = detailed.creators || [];
    onSelect({
      name: detailed.title || name,
      place: {
        note: place.note,
        mediaCategory: category,
        mediaCover: detailed.coverUrl || undefined,
        mediaCreators: creators.map((c) => c.name).join(' / ') || undefined,
        mediaCreatorsJson: creators.length ? JSON.stringify(creators) : undefined,
        mediaYear: detailed.year ? String(detailed.year) : undefined,
        mediaRegions: detailed.regions?.length ? detailed.regions.join(' / ') : undefined,
        mediaGenres: detailed.genres?.length ? detailed.genres.join(' / ') : undefined,
        mediaOrigLang: detailed.originalLanguage || undefined,
        mediaExtUrl: detailed.externalUrl || undefined,
      },
    });
  };

  return (
    <div className="space-y-3">
      {/* Subcategory pills */}
      <div className="flex flex-wrap gap-1.5">
        {MEDIA_CATEGORIES.map((c) => {
          const Icon = c.icon;
          const active = category === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelect({ place: { ...place, mediaCategory: c.id } })}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold border transition-all ${
                active
                  ? 'bg-rose-500 text-white border-rose-500 shadow-xs'
                  : 'bg-rose-50/60 text-rose-700/80 border-rose-200/70 hover:bg-rose-100/70'
              }`}
            >
              <Icon size={12} />
              {c.label}
            </button>
          );
        })}
      </div>

      {/* Autocomplete search */}
      <div ref={boxRef} className="relative">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-rose-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void runSearch(query || name, category);
                }
              }}
              placeholder={`搜索${catMeta.label}自动拉取封面与作品信息…`}
              className="w-full pl-8 pr-8 py-2 rounded-xl border border-rose-200/80 bg-rose-50/35 text-xs text-slate-700 focus:outline-none focus:border-rose-400"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  setOpen(false);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void runSearch(query || name, category)}
            disabled={searching}
            className="px-3 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 disabled:opacity-60 text-white text-xs font-bold shrink-0 inline-flex items-center gap-1"
          >
            {searching ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            搜索
          </button>
        </div>

        {open && (
          <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl border border-rose-200/80 bg-white shadow-xl overflow-hidden max-h-60 overflow-y-auto">
            {searching ? (
              <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin text-rose-500" />
                正在检索…
              </div>
            ) : error ? (
              <div className="p-3 text-xs text-rose-700 bg-rose-50/60 flex items-center justify-between gap-2">
                <span>{error}</span>
                <button type="button" onClick={() => setOpen(false)} className="font-bold shrink-0">
                  关闭
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {results.map((item) => (
                  <button
                    key={item.uuid || item.title}
                    type="button"
                    onClick={() => void pick(item)}
                    className="w-full p-2.5 flex items-start gap-2.5 text-left hover:bg-rose-50/60 transition-colors"
                  >
                    {item.coverUrl ? (
                      <img
                        src={getCoverProxyUrl(item.coverUrl)}
                        alt={item.title}
                        className="w-8 h-11 rounded object-cover shrink-0 border border-slate-200/60"
                      />
                    ) : (
                      <div className="w-8 h-11 rounded bg-rose-50 border border-rose-200/60 shrink-0 grid place-items-center text-rose-400">
                        <catMeta.icon size={14} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        {item.title} {item.year ? <span className="text-slate-400 font-normal">({item.year})</span> : null}
                      </div>
                      {item.brief && <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{item.brief}</div>}
                    </div>
                    {pickingUuid === item.uuid && <Loader2 size={14} className="animate-spin text-rose-500 shrink-0 mt-1" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Selected media preview */}
      {(place.mediaCover || place.mediaCreators || place.mediaYear) && (
        <div className="p-3 rounded-xl bg-rose-50/45 border border-rose-200/60 flex items-start gap-3">
          {place.mediaCover && (
            <img
              src={getCoverProxyUrl(place.mediaCover)}
              alt={name}
              className="w-12 h-16 rounded-lg object-cover shrink-0 shadow-xs border border-rose-200/60 bg-white"
            />
          )}
          <div className="flex-1 min-w-0 space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-rose-700 truncate">{catMeta.label}信息已关联</span>
              <button
                type="button"
                onClick={() =>
                  onSelect({
                    place: { note: place.note, mediaCategory: category },
                  })
                }
                className="text-[11px] font-bold text-slate-400 hover:text-rose-500 shrink-0"
              >
                清除
              </button>
            </div>
            {place.mediaCreators && <div className="text-slate-600 truncate">{catMeta.creatorLabel}：{place.mediaCreators}</div>}
            <div className="text-[11px] text-slate-500 truncate">
              {[place.mediaYear, place.mediaRegions, place.mediaOrigLang].filter(Boolean).join(' · ')}
            </div>
            {place.mediaGenres && <div className="text-[11px] text-rose-600/80 truncate">{place.mediaGenres}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
