import { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, Pencil, Check, Trash2 } from 'lucide-react';
import type { EventRecord } from '../types';

export type EpilogueTone = 'editorial' | 'warm' | 'witty';

interface SavedEpilogue {
  keywords: string[];
  epilogue: string;
  tone: EpilogueTone;
}

const TONES: Array<{ id: EpilogueTone; label: string }> = [
  { id: 'editorial', label: '文艺' },
  { id: 'warm', label: '温暖' },
  { id: 'witty', label: '幽默' },
];

function cacheKey(mode: 'personal' | 'shared', scopeId: string, periodKey: string) {
  return `alibi_epilogue_v1_${mode}_${scopeId}_${periodKey}`;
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

interface SummaryEpilogueProps {
  mode: 'personal' | 'shared';
  scopeId?: string;
  spaceName?: string;
  rangeLabel: string;
  rows: EventRecord[];
  stats: Record<string, number | string>;
}

export function SummaryEpilogue({
  mode,
  scopeId = 'self',
  spaceName,
  rangeLabel,
  rows,
  stats,
}: SummaryEpilogueProps) {
  const key = cacheKey(mode, scopeId, rangeLabel);
  const [saved, setSaved] = useState<SavedEpilogue | null>(() => loadCached(key));
  const [tone, setTone] = useState<EpilogueTone>(() => loadCached(key)?.tone || 'editorial');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState('');

  useEffect(() => {
    const next = loadCached(key);
    setSaved(next);
    if (next?.tone) setTone(next.tone);
    setEditing(false);
    setError('');
  }, [key]);

  if (rows.length === 0) return null;

  const generate = async (targetTone: EpilogueTone = tone) => {
    setLoading(true);
    setError('');
    try {
      // Sample up to 28 representative records with compact metadata
      const highlights = rows.slice(0, 28).map((r) => {
        const ex = (r.extra_data || {}) as Record<string, unknown>;
        const note = String(r.reflection || ex.thought || ex.comment || '').trim().slice(0, 50);
        return {
          mode: r.parent_tag || '普通模式',
          title: r.title,
          date: r.dateStr,
          place: ex.theater || ex.restaurant || ex.poiName || (Array.isArray(ex.destinations) ? ex.destinations.slice(0, 2).join('/') : undefined),
          score: ex.score ?? ex.rating,
          note: note || undefined,
        };
      });

      const res = await fetch('/api/summary-epilogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          spaceName,
          rangeLabel,
          tone: targetTone,
          stats,
          highlights,
        }),
      });
      const data = (await res.json()) as { keywords?: string[]; epilogue?: string; error?: string };
      if (!res.ok || !data.epilogue) {
        throw new Error(data.error || '生成失败，请稍后重试');
      }
      const next: SavedEpilogue = {
        keywords: Array.isArray(data.keywords) ? data.keywords : [],
        epilogue: data.epilogue,
        tone: targetTone,
      };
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
    setDraftText(saved.epilogue);
    setEditing(true);
  };

  const commitEdit = () => {
    if (!saved) return;
    const trimmed = draftText.trim();
    if (!trimmed) return;
    const next = { ...saved, epilogue: trimmed };
    setSaved(next);
    saveCached(key, next);
    setEditing(false);
  };

  if (!saved) {
    return (
      <section className="memory-card export-hide !py-4 !px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-black text-slate-800">
            <Sparkles size={15} style={{ color: 'var(--space, #f43f5e)' }} />
            <span>本期总结寄语</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 rounded-full bg-slate-100 border border-slate-200/70">
              {TONES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTone(t.id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold transition-all ${
                    tone === t.id
                      ? 'bg-white text-slate-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => generate(tone)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-60 transition-all"
              style={{ backgroundColor: 'var(--space, #f43f5e)' }}
            >
              <Sparkles size={13} className={loading ? 'animate-spin' : ''} />
              {loading ? '撰写中…' : '生成寄语'}
            </button>
          </div>
        </div>
        {error && <p className="text-xs text-rose-500 font-semibold mt-2">{error}</p>}
      </section>
    );
  }

  return (
    <section className="memory-card !py-5 !px-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-black text-slate-800">
            <Sparkles size={15} style={{ color: 'var(--space, #f43f5e)' }} />
            本期寄语
          </span>
          {saved.keywords.map((kw) => (
            <span
              key={kw}
              className="px-2.5 py-0.5 rounded-full text-xs font-bold"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--space, #f43f5e) 12%, white)',
                color: 'var(--space, #f43f5e)',
              }}
            >
              # {kw}
            </span>
          ))}
        </div>

        <div className="export-hide flex items-center gap-1.5">
          {!editing && (
            <>
              <div className="inline-flex p-0.5 rounded-full bg-slate-100 border border-slate-200/60 mr-1">
                {TONES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setTone(t.id);
                      void generate(t.id);
                    }}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition-all ${
                      saved.tone === t.id
                        ? 'bg-white text-slate-800 shadow-sm'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => generate(tone)}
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
        <div className="space-y-2 export-hide">
          <textarea
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            rows={3}
            className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-700 leading-relaxed focus:outline-none focus:border-slate-400"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100"
            >
              取消
            </button>
            <button
              type="button"
              onClick={commitEdit}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--space, #f43f5e)' }}
            >
              <Check size={13} /> 保存修改
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-700 leading-7 font-medium">{saved.epilogue}</p>
      )}
      {error && <p className="text-xs text-rose-500 font-semibold">{error}</p>}
    </section>
  );
}
