import { useState } from 'react';
import { Award, X, Sparkles } from 'lucide-react';
import {
  BADGE_CATEGORIES,
  type BadgeStampStyle,
  type EvaluatedBadge,
} from '../config/badgesConfig';

interface BadgeGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  badges: EvaluatedBadge[];
}

function LockedSilhouette({ style }: { style: BadgeStampStyle }) {
  if (style === 'wax') {
    return (
      <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
        <path
          d="M32 4 C42 4 50 9 55 17 C60 25 60 36 55 45 C50 54 41 60 31 60 C21 60 12 55 8 46 C3 37 4 25 9 16 C14 8 22 4 32 4 Z"
          fill="#e2e8f0"
        />
      </svg>
    );
  }
  if (style === 'postmark') {
    return (
      <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
        <rect
          x="7"
          y="7"
          width="50"
          height="50"
          rx="8"
          fill="#e2e8f0"
          stroke="#cbd5e1"
          strokeWidth="2"
          strokeDasharray="5 3"
        />
      </svg>
    );
  }
  if (style === 'riso') {
    return (
      <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
        <polygon points="32,4 57,18 57,46 32,60 7,46 7,18" fill="#e2e8f0" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r="27"
        fill="#e2e8f0"
        stroke="#cbd5e1"
        strokeWidth="2"
        strokeDasharray="4 3"
      />
    </svg>
  );
}

function BadgeImage({ badge, sizeClass = 'w-14 h-14' }: { badge: EvaluatedBadge; sizeClass?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${sizeClass} rounded-full flex items-center justify-center font-extrabold text-sm shadow-inner shrink-0`}
        style={{ backgroundColor: badge.tint, color: badge.color }}
      >
        {badge.threshold}
      </div>
    );
  }

  return (
    <img
      src={badge.image}
      alt={badge.name}
      onError={() => setFailed(true)}
      className={`${sizeClass} object-contain shrink-0 drop-shadow-sm`}
    />
  );
}

export function BadgeGalleryModal({ isOpen, onClose, badges }: BadgeGalleryModalProps) {
  const [selected, setSelected] = useState<EvaluatedBadge | null>(null);

  if (!isOpen) return null;

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-[28px] shadow-2xl border border-slate-200/80 flex flex-col max-h-[86dvh] overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-gradient-to-r from-rose-50/60 via-white to-amber-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center">
              <Award size={19} />
            </div>
            <div>
              <h3 className="text-[17px] font-extrabold text-slate-800 tracking-tight leading-tight">
                纪念贴纸图鉴
              </h3>
              <p className="text-[11px] font-semibold text-slate-400">
                已点亮 <span className="text-rose-500 font-bold">{unlockedCount}</span> / {badges.length} 枚
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Selected unlocked badge spotlight */}
        {selected && selected.unlocked && (
          <div
            className="mx-5 mt-4 p-3.5 rounded-2xl border flex items-center gap-3.5 animate-in fade-in slide-in-from-top-1 duration-150"
            style={{
              backgroundColor: `${selected.tint}66`,
              borderColor: `${selected.color}33`,
            }}
          >
            <BadgeImage badge={selected} sizeClass="w-16 h-16" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold text-slate-800">{selected.name}</span>
                <Sparkles size={13} style={{ color: selected.color }} />
              </div>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">
                达成里程碑：{selected.threshold} {selected.unit}
              </p>
              {selected.unlockedAt && (
                <p className="text-[11px] text-slate-400 mt-0.5">解锁于 {selected.unlockedAt}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Categories Grid */}
        <div className="px-5 py-4 overflow-y-auto custom-scrollbar flex-1 space-y-5">
          {BADGE_CATEGORIES.map((cat) => {
            const catBadges = badges.filter((b) => b.category === cat.id);
            const catUnlocked = catBadges.filter((b) => b.unlocked).length;
            return (
              <div key={cat.id} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-[13.5px] font-extrabold text-slate-800">{cat.label}</span>
                    <span
                      className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: cat.tint, color: cat.color }}
                    >
                      {cat.styleLabel}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {catUnlocked} / {catBadges.length}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2.5">
                  {catBadges.map((badge) => (
                    <button
                      key={badge.id}
                      type="button"
                      disabled={!badge.unlocked}
                      onClick={() => badge.unlocked && setSelected(badge)}
                      className={`rounded-2xl border p-2.5 flex flex-col items-center gap-1.5 text-center transition-all ${
                        badge.unlocked
                          ? 'bg-white hover:shadow-md hover:-translate-y-0.5 cursor-pointer'
                          : 'bg-slate-50/80 border-slate-100 cursor-default'
                      }`}
                      style={
                        badge.unlocked
                          ? {
                              borderColor: `${badge.color}30`,
                              background: `linear-gradient(180deg, #ffffff 0%, ${badge.tint}45 100%)`,
                            }
                          : undefined
                      }
                    >
                      {badge.unlocked ? (
                        <BadgeImage badge={badge} sizeClass="w-14 h-14" />
                      ) : (
                        <LockedSilhouette style={badge.style} />
                      )}
                      <span
                        className={`text-[11.5px] font-bold leading-tight truncate max-w-full ${
                          badge.unlocked ? 'text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        {badge.unlocked ? badge.name : '???'}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">
                        {badge.unlocked ? `${badge.threshold}${badge.unit}` : '未解锁'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
