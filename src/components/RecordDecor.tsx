import React, { useState } from 'react';
import { X } from 'lucide-react';

export interface RecordDecor {
  tape?: string;
  sticker?: string;
  stamp?: string;
}

export function cleanDecor(decor?: RecordDecor | null): RecordDecor | undefined {
  if (!decor || typeof decor !== 'object') return undefined;
  const out: RecordDecor = {};
  if (typeof decor.tape === 'string' && decor.tape.trim()) out.tape = decor.tape.trim();
  if (typeof decor.sticker === 'string' && decor.sticker.trim()) out.sticker = decor.sticker.trim();
  if (typeof decor.stamp === 'string' && decor.stamp.trim()) out.stamp = decor.stamp.trim();
  return Object.keys(out).length > 0 ? out : undefined;
}

export interface DecorOption {
  id: string;
  label: string;
  theme: string;
  color: string;
  tapeStyle?: React.CSSProperties;
  stampText?: string;
  stampSub?: string;
  stampShape?: 'circle' | 'rect' | 'ticket' | 'postmark';
}

export const DECOR_THEMES = [
  { id: 'alibi', name: '不在场证明 · 推理', emoji: '🔍' },
] as const;

export const TAPE_OPTIONS: DecorOption[] = [
  {
    id: 'alibi-tape-caution',
    label: '警戒斜纹',
    theme: 'alibi',
    color: '#d97706',
    tapeStyle: {
      backgroundImage:
        'repeating-linear-gradient(-45deg, rgba(254, 240, 138, 0.85) 0 8px, rgba(148, 163, 184, 0.28) 8px 16px)',
    },
  },
  {
    id: 'alibi-tape-grid',
    label: '线索方格',
    theme: 'alibi',
    color: '#6366f1',
    tapeStyle: {
      backgroundColor: 'rgba(224, 231, 255, 0.78)',
      backgroundImage:
        'linear-gradient(rgba(99, 102, 241, 0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(99, 102, 241, 0.18) 1px, transparent 1px)',
      backgroundSize: '8px 8px',
    },
  },
  {
    id: 'alibi-tape-stripe',
    label: '档案条纹',
    theme: 'alibi',
    color: '#b45309',
    tapeStyle: {
      backgroundImage:
        'repeating-linear-gradient(90deg, rgba(254, 243, 199, 0.88) 0 6px, rgba(251, 191, 36, 0.28) 6px 12px)',
    },
  },
  {
    id: 'alibi-tape-dots',
    label: '星点密函',
    theme: 'alibi',
    color: '#9333ea',
    tapeStyle: {
      backgroundColor: 'rgba(243, 232, 255, 0.82)',
      backgroundImage:
        'radial-gradient(circle, rgba(147, 51, 234, 0.30) 2px, transparent 2.5px)',
      backgroundSize: '10px 10px',
    },
  },
  {
    id: 'alibi-tape-mint',
    label: '薄荷斜纹',
    theme: 'alibi',
    color: '#059669',
    tapeStyle: {
      backgroundImage:
        'repeating-linear-gradient(-45deg, rgba(209, 250, 229, 0.88) 0 7px, rgba(16, 185, 129, 0.22) 7px 14px)',
    },
  },
  {
    id: 'alibi-tape-rose',
    label: '玫瑰菱格',
    theme: 'alibi',
    color: '#e11d48',
    tapeStyle: {
      backgroundColor: 'rgba(255, 228, 230, 0.82)',
      backgroundImage:
        'repeating-linear-gradient(45deg, rgba(244, 63, 94, 0.16) 0 2px, transparent 2px 8px), repeating-linear-gradient(-45deg, rgba(244, 63, 94, 0.16) 0 2px, transparent 2px 8px)',
    },
  },
];

export const STICKER_OPTIONS: DecorOption[] = [
  { id: 'alibi-sticker-magnifier', label: '放大镜', theme: 'alibi', color: '#6366f1' },
  { id: 'alibi-sticker-paw', label: '神秘脚印', theme: 'alibi', color: '#ea580c' },
  { id: 'alibi-sticker-letter', label: '爱心密函', theme: 'alibi', color: '#e11d48' },
  { id: 'alibi-sticker-key', label: '线索钥匙', theme: 'alibi', color: '#d97706' },
  { id: 'alibi-sticker-hat', label: '侦探小帽', theme: 'alibi', color: '#7c3aed' },
  { id: 'alibi-sticker-clip', label: '档案夹', theme: 'alibi', color: '#059669' },
];

export const STAMP_OPTIONS: DecorOption[] = [
  { id: 'alibi-stamp-proof', label: '不在场证明', theme: 'alibi', color: '#6366f1', stampText: '不在场证明', stampSub: 'ALIBI LOG', stampShape: 'circle' },
  { id: 'alibi-stamp-joy', label: '快乐无罪', theme: 'alibi', color: '#d97706', stampText: '快乐无罪', stampSub: 'JOYFUL', stampShape: 'circle' },
  { id: 'alibi-stamp-secret', label: '绝密回忆', theme: 'alibi', color: '#e11d48', stampText: '绝密回忆', stampSub: 'TOP SECRET', stampShape: 'rect' },
  { id: 'alibi-stamp-closed', label: '已结案', theme: 'alibi', color: '#059669', stampText: '已结案', stampSub: 'CASE CLOSED', stampShape: 'circle' },
  { id: 'alibi-stamp-scene', label: '现场直击', theme: 'alibi', color: '#9333ea', stampText: '现场直击', stampSub: 'ON SCENE', stampShape: 'ticket' },
  { id: 'alibi-stamp-escape', label: '完美逃离', theme: 'alibi', color: '#ea580c', stampText: '完美逃离', stampSub: 'ESCAPED', stampShape: 'postmark' },
];

function StickerSvg({ id, size = 34 }: { id: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className="drop-shadow-[0_2px_4px_rgba(15,23,42,0.14)]"
    >
      {/* White die-cut sticker backing */}
      <circle cx="24" cy="24" r="21" fill="#ffffff" />
      {id === 'alibi-sticker-magnifier' && (
        <>
          <circle cx="24" cy="24" r="18" fill="#eef2ff" />
          <circle cx="21" cy="21" r="8.5" fill="#dbeafe" stroke="#4f46e5" strokeWidth="3.2" />
          <path d="M27.5 27.5L34.5 34.5" stroke="#4f46e5" strokeWidth="4" strokeLinecap="round" />
          <path d="M17.5 18.5C18.5 17 20 16.2 21.6 16.2" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {id === 'alibi-sticker-paw' && (
        <>
          <circle cx="24" cy="24" r="18" fill="#fff7ed" />
          <ellipse cx="24" cy="28" rx="6.8" ry="5.5" fill="#f97316" />
          <circle cx="15.5" cy="20.5" r="2.8" fill="#fb923c" />
          <circle cx="20.8" cy="15.8" r="2.8" fill="#fb923c" />
          <circle cx="27.2" cy="15.8" r="2.8" fill="#fb923c" />
          <circle cx="32.5" cy="20.5" r="2.8" fill="#fb923c" />
        </>
      )}
      {id === 'alibi-sticker-letter' && (
        <>
          <circle cx="24" cy="24" r="18" fill="#fff1f2" />
          <rect x="11" y="16" width="26" height="17" rx="3.5" fill="#fecdd3" stroke="#e11d48" strokeWidth="2.4" />
          <path d="M12.5 17.5L24 26L35.5 17.5" stroke="#e11d48" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="25.5" r="3.4" fill="#f43f5e" />
        </>
      )}
      {id === 'alibi-sticker-key' && (
        <>
          <circle cx="24" cy="24" r="18" fill="#fffbeb" />
          <circle cx="18" cy="24" r="6" fill="#fde68a" stroke="#d97706" strokeWidth="3" />
          <circle cx="18" cy="24" r="2" fill="#d97706" />
          <path d="M24 24H36" stroke="#d97706" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M31.5 24V29M35 24V27.5" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {id === 'alibi-sticker-hat' && (
        <>
          <circle cx="24" cy="24" r="18" fill="#f5f3ff" />
          <path d="M14 27C14 19 18 14 24 14C30 14 34 19 34 27" fill="#c4b5fd" stroke="#7c3aed" strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="10" y="26.5" width="28" height="4.8" rx="2.4" fill="#7c3aed" />
          <path d="M16 23.5H32" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </>
      )}
      {id === 'alibi-sticker-clip' && (
        <>
          <circle cx="24" cy="24" r="18" fill="#ecfdf5" />
          <rect x="14" y="13" width="20" height="24" rx="4" fill="#a7f3d0" stroke="#059669" strokeWidth="2.4" />
          <rect x="19" y="10.5" width="10" height="5" rx="2" fill="#059669" />
          <path d="M19 22H29M19 27H29M19 32H25" stroke="#047857" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

function StampSvg({ option, size = 74 }: { option: DecorOption; size?: number }) {
  const c = option.color;
  if (option.stampShape === 'rect') {
    return (
      <svg width={size * 1.18} height={size * 0.66} viewBox="0 0 112 62" fill="none">
        <rect x="3" y="3" width="106" height="56" rx="8" stroke={c} strokeWidth="3.2" />
        <rect x="8" y="8" width="96" height="46" rx="5" stroke={c} strokeWidth="1.2" strokeDasharray="3 2" />
        <text x="56" y="33" textAnchor="middle" fill={c} fontSize="18" fontWeight="900" letterSpacing="2">
          {option.stampText}
        </text>
        <text x="56" y="48" textAnchor="middle" fill={c} fontSize="8.5" fontWeight="700" letterSpacing="1.6">
          {option.stampSub}
        </text>
      </svg>
    );
  }
  if (option.stampShape === 'ticket') {
    return (
      <svg width={size * 1.18} height={size * 0.68} viewBox="0 0 112 64" fill="none">
        <path
          d="M6 10a4 4 0 0 1 4-4h92a4 4 0 0 1 4 4v14a8 8 0 0 0 0 16v14a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V40a8 8 0 0 0 0-16V10Z"
          stroke={c}
          strokeWidth="2.8"
        />
        <text x="56" y="33" textAnchor="middle" fill={c} fontSize="17" fontWeight="900" letterSpacing="1.8">
          {option.stampText}
        </text>
        <text x="56" y="49" textAnchor="middle" fill={c} fontSize="8.5" fontWeight="700" letterSpacing="1.5">
          {option.stampSub}
        </text>
      </svg>
    );
  }
  if (option.stampShape === 'postmark') {
    return (
      <svg width={size * 1.24} height={size * 0.92} viewBox="0 0 116 86" fill="none">
        <circle cx="42" cy="43" r="36" stroke={c} strokeWidth="2.6" />
        <circle cx="42" cy="43" r="29" stroke={c} strokeWidth="1.2" strokeDasharray="3 2" />
        <path d="M78 30C88 26 98 34 110 30M78 43C88 39 98 47 110 43M78 56C88 52 98 60 110 56" stroke={c} strokeWidth="2" strokeLinecap="round" />
        <text x="42" y="43" textAnchor="middle" fill={c} fontSize="13.5" fontWeight="900" letterSpacing="0.8">
          {option.stampText}
        </text>
        <text x="42" y="57" textAnchor="middle" fill={c} fontSize="7.2" fontWeight="700" letterSpacing="1">
          {option.stampSub}
        </text>
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      <circle cx="44" cy="44" r="39" stroke={c} strokeWidth="3" />
      <circle cx="44" cy="44" r="32" stroke={c} strokeWidth="1.3" strokeDasharray="3 2" />
      <text x="44" y="43" textAnchor="middle" fill={c} fontSize="13.5" fontWeight="900" letterSpacing="0.8">
        {option.stampText}
      </text>
      <text x="44" y="58" textAnchor="middle" fill={c} fontSize="7.4" fontWeight="700" letterSpacing="1">
        {option.stampSub}
      </text>
      <circle cx="44" cy="21" r="1.8" fill={c} />
      <circle cx="44" cy="67" r="1.8" fill={c} />
    </svg>
  );
}

export function RecordDecorOverlay({ decor }: { decor?: RecordDecor | null }) {
  const d = cleanDecor(decor);
  if (!d) return null;
  const tape = d.tape ? TAPE_OPTIONS.find((t) => t.id === d.tape) : undefined;
  const sticker = d.sticker ? STICKER_OPTIONS.find((s) => s.id === d.sticker) : undefined;
  const stamp = d.stamp ? STAMP_OPTIONS.find((s) => s.id === d.stamp) : undefined;

  return (
    <div className="pointer-events-none select-none absolute inset-0 z-20" aria-hidden="true">
      {tape && (
        <div
          className="absolute -top-3 left-1/2 -translate-x-1/2 w-36 sm:w-44 h-6 -rotate-[1.2deg] drop-shadow-[0_1px_2px_rgba(15,23,42,0.08)] opacity-90"
          style={{
            ...tape.tapeStyle,
            clipPath:
              'polygon(0% 0%, 98% 0%, 100% 16%, 97.5% 34%, 100% 50%, 97.5% 68%, 100% 84%, 98% 100%, 2% 100%, 0% 84%, 2.5% 68%, 0% 50%, 2.5% 34%, 0% 16%)',
          }}
        />
      )}
      {sticker && (
        <div className="absolute -top-5 -right-3 rotate-12">
          <StickerSvg id={sticker.id} size={52} />
        </div>
      )}
      {stamp && (
        <div className="absolute right-3 bottom-3 -rotate-12 opacity-30">
          <StampSvg option={stamp} size={72} />
        </div>
      )}
    </div>
  );
}

export function RecordDecorSummary({ decor }: { decor?: RecordDecor | null }) {
  const d = cleanDecor(decor);
  if (!d) return null;
  const parts: string[] = [];
  if (d.tape) parts.push('胶带');
  if (d.sticker) parts.push('贴纸');
  if (d.stamp) parts.push('印章');
  return <span className="text-[11px] font-bold text-indigo-500">{parts.join(' · ')}</span>;
}

export function RecordDecorPicker({
  value,
  onChange,
}: {
  value?: RecordDecor;
  onChange: (next: RecordDecor | undefined) => void;
}) {
  const [tab, setTab] = useState<'tape' | 'sticker' | 'stamp'>('tape');
  const current = cleanDecor(value) || {};

  const update = (key: keyof RecordDecor, id?: string) => {
    const next: RecordDecor = { ...current };
    if (next[key] === id || !id) delete next[key];
    else next[key] = id;
    onChange(cleanDecor(next));
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex p-0.5 rounded-xl bg-slate-100/90 gap-0.5">
          {([
            ['tape', '胶带'],
            ['sticker', '贴纸'],
            ['stamp', '印章'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                tab === key
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {label}
              {current[key] ? ' ·' : ''}
            </button>
          ))}
        </div>
        {(current.tape || current.sticker || current.stamp) && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-rose-500 transition-colors"
          >
            <X size={13} /> 清空装饰
          </button>
        )}
      </div>

      <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
        <span>🔍</span>
        <span>不在场证明 · 推理主题</span>
      </div>

      {tab === 'tape' && (
        <div className="grid grid-cols-3 gap-2">
          {TAPE_OPTIONS.map((t) => {
            const active = current.tape === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => update('tape', t.id)}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all ${
                  active
                    ? 'border-indigo-400 bg-indigo-50/60 shadow-sm'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <span className="w-full h-5 rounded-[3px] block" style={t.tapeStyle} />
                <span className="text-[11px] font-semibold text-slate-600">{t.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'sticker' && (
        <div className="grid grid-cols-3 gap-2">
          {STICKER_OPTIONS.map((s) => {
            const active = current.sticker === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => update('sticker', s.id)}
                className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition-all ${
                  active
                    ? 'border-indigo-400 bg-indigo-50/60 shadow-sm'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <StickerSvg id={s.id} size={36} />
                <span className="text-[11px] font-semibold text-slate-600">{s.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'stamp' && (
        <div className="grid grid-cols-3 gap-2">
          {STAMP_OPTIONS.map((s) => {
            const active = current.stamp === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => update('stamp', s.id)}
                className={`flex flex-col items-center justify-center gap-1 p-2 rounded-xl border transition-all min-h-[78px] ${
                  active
                    ? 'border-indigo-400 bg-indigo-50/60 shadow-sm'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <div className="-rotate-6 opacity-85">
                  <StampSvg option={s} size={46} />
                </div>
                <span className="text-[10px] font-semibold text-slate-600">{s.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
