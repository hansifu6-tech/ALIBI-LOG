import { useEffect, useState } from 'react';
import { Feather, RefreshCw, Pencil, Check, Trash2 } from 'lucide-react';
import type { EventRecord } from '../types';

interface SavedEpilogue {
  title: string;
  paragraphs: string[];
}

export interface HabitBrief {
  name: string;
  total: number;
  longest: number;
}

function cacheKey(mode: 'personal' | 'shared', scopeId: string, periodKey: string) {
  return `alibi_epilogue_v2_${mode}_${scopeId}_${periodKey}`;
}

function loadCached(key: string): SavedEpilogue | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveCached(key: string, val: SavedEpilogue | null) {
  try {
    if (!val) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore
  }
}

function extractScore(r: EventRecord): number | undefined {
  const ex = (r.extra_data || {}) as Record<string, unknown>;
  const n = Number(ex.score ?? ex.rating);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function compactRecord(r: EventRecord) {
  const ex = (r.extra_data || {}) as Record<string, unknown>;
  const note = String(r.reflection || ex.thought || ex.comment || '').trim().slice(0, 160);
  const place =
    ex.theater ||
    ex.restaurant ||
    ex.poiName ||
    (Array.isArray(ex.destinations) ? ex.destinations.slice(0, 2).join('/') : undefined);
  return {
    mode: r.parent_tag || '普通模式',
    title: r.title,
    date: r.dateStr,
    place: place ? String(place) : undefined,
    score: extractScore(r),
    tags: (r.tag_names || []).slice(0, 3),
    note: note || undefined,
  };
}

interface SummaryEpilogueProps {
  mode: 'personal' | 'shared';
  scopeId?: string;
  spaceName?: string;
  rangeLabel: string;
  rows: EventRecord[];
  cities?: string[];
  habits?: HabitBrief[];
}

export function SummaryEpilogue({
  mode,
  scopeId = 'self',
  spaceName,
  rangeLabel,
  rows,
  cities = [],
  habits = [],
}: SummaryEpilogueProps) {
  const key = cacheKey(mode, scopeId, rangeLabel);
  const [saved, setSaved] = useState<SavedEpilogue | null>(() => loadCached(key));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');

  useEffect(() => {
    setSaved(loadCached(key));
    setEditing(false);
    setError('');
  }, [key]);

  if (rows.length === 0 && habits.length === 0) return null;

  const generate = async () => {
    setLoading(true);
    setError('');
    try {
      const scored = rows
        .map((r) => ({ r, s: extractScore(r) }))
        .filter((x): x is { r: EventRecord; s: number } => x.s != null);
      const topRated = [...scored]
        .sort((a, b) => b.s - a.s)
        .slice(0, 6)
        .map((x) => compactRecord(x.r));
      const lowRatedOrSalty = [...scored]
        .filter((x) => x.s <= 3.5)
        .sort((a, b) => a.s - b.s)
        .slice(0, 4)
        .map((x) => compactRecord(x.r));

      // Prioritize records that have rich reflections so AI captures real emotions
      const withNotes = rows.filter((r) => {
        const ex = (r.extra_data || {}) as Record<string, unknown>;
        return String(r.reflection || ex.thought || ex.comment || '').trim().length > 4;
      });
      const withoutNotes = rows.filter((r) => !withNotes.includes(r));
      const highlights = [...withNotes.slice(0, 18), ...withoutNotes.slice(0, 8)]
        .slice(0, 24)
        .map(compactRecord);

      const res = await fetch('/api/summary-epilogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          spaceName,
          rangeLabel,
          habits: habits.filter((h) => h.total > 0).slice(0, 8),
          cities: cities.slice(0, 12),
          topRated,
          lowRatedOrSalty,
          highlights,
        }),
      });
      const data = (await res.json()) as { title?: string; paragraphs?: string[]; error?: string };
      if (!res.ok || !data.title || !Array.isArray(data.paragraphs) || data.paragraphs.length === 0) {
        throw new Error(data.error || '生成失败，请稍后重试');
      }
      const next: SavedEpilogue = { title: data.title, paragraphs: data.paragraphs };
      setSaved(next);
      saveCached(key, next);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : '生成失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const clear = () => {
    setSaved(null);
    saveCached(key, null);
    setEditing(false);
  };

  const startEdit = () => {
    if (!saved) return;
    setDraftTitle(saved.title);
    setDraftBody(saved.paragraphs.join('\n\n'));
    setEditing(true);
  };

  const commitEdit = () => {
    const t = draftTitle.trim();
    const ps = draftBody
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!t || ps.length === 0) return;
    const next: SavedEpilogue = { title: t, paragraphs: ps };
    setSaved(next);
    saveCached(key, next);
    setEditing(false);
  };

  if (!saved) {
    return (
      <section className="memory-card export-hide !py-4 !px-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-base font-black text-slate-800">
              <Feather size={16} style={{ color: 'var(--space, #f43f5e)' }} />
              <span>总结寄语</span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              结合本时间段的记录与感想，为你写一封专属回顾信笺
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={generate}
            className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold border transition-all disabled:opacity-60"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--space, #f43f5e) 10%, white)',
              color: 'var(--space, #f43f5e)',
              borderColor: 'color-mix(in srgb, var(--space, #f43f5e) 25%, white)',
            }}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : 'hidden'} />
            {loading ? '正在细读记录并撰写…' : '生成寄语'}
          </button>
        </div>
        {error && <p className="text-xs text-rose-500 font-semibold mt-2">{error}</p>}
      </section>
    );
  }

  return (
    <section className="memory-card !py-6 !px-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
            <Feather size={13} style={{ color: 'var(--space, #f43f5e)' }} />
            <span>{rangeLabel}</span>
          </div>
          {!editing && (
            <h3 className="text-lg font-black text-slate-800 tracking-tight">{saved.title}</h3>
          )}
        </div>

        <div className="export-hide flex items-center gap-1 shrink-0">
          {!editing && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={generate}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                title="重新生成"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
              <button
                type="button"
                onClick={startEdit}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                title="微调文字"
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                onClick={clear}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-colors"
                title="移除寄语"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      {editing ? (
        <div className="space-y-2.5 export-hide">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-black text-slate-800 focus:outline-none focus:border-slate-400"
            placeholder="专属标题"
          />
          <textarea
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            rows={6}
            className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-700 leading-relaxed focus:outline-none focus:border-slate-400"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100"
            >
              取消
            </button>
            <button
              type="button"
              onClick={commitEdit}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--space, #f43f5e)' }}
            >
              <Check size={13} /> 保存修改
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 text-[14.5px] text-slate-700 leading-8 font-normal">
          {saved.paragraphs.map((p, i) => (
            <p key={i} className="m-0">
              {p}
            </p>
          ))}
        </div>
      )}
      {error && <p className="text-xs text-rose-500 font-semibold">{error}</p>}
    </section>
  );
}
