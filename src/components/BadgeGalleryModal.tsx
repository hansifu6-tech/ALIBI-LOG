import { useState } from 'react';
import { Award, Gift, Sparkles, X } from 'lucide-react';
import {
  BADGE_CATEGORIES,
  type EvaluatedBadge,
} from '../config/badgesConfig';
import {
  GACHA_SERIES,
  GACHA_PITY_THRESHOLD,
  type GachaRarity,
  type GachaState,
  type GachaSticker,
} from '../config/gachaStickersConfig';

interface BadgeGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  badges: EvaluatedBadge[];
  /** Enabled automatically when Habit Mode is ON */
  enableGacha?: boolean;
  gachaState?: GachaState;
  availableDraws?: number;
  onDrawGacha?: (seriesId: string) => {
    sticker: GachaSticker;
    isNew: boolean;
    triggeredPity: boolean;
  } | null;
}

const RARITY_STYLES: Record<GachaRarity, { label: string; pill: string; border: string; bg: string }> = {
  R: {
    label: 'R',
    pill: 'bg-slate-100 text-slate-500',
    border: 'border-slate-200/80',
    bg: 'bg-white',
  },
  SR: {
    label: 'SR',
    pill: 'bg-purple-100/80 text-purple-700',
    border: 'border-purple-200/80',
    bg: 'bg-gradient-to-b from-white to-purple-50/45',
  },
  SSR: {
    label: 'SSR',
    pill: 'bg-amber-100/90 text-amber-700',
    border: 'border-amber-200/90',
    bg: 'bg-gradient-to-b from-white to-amber-50/55',
  },
};

function LockedSilhouette({ src }: { src: string }) {
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      className="w-14 h-14 object-contain shrink-0 select-none pointer-events-none"
      style={{ filter: 'brightness(0) opacity(0.14)' }}
    />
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

export function BadgeGalleryModal({
  isOpen,
  onClose,
  badges,
  enableGacha = false,
  gachaState,
  availableDraws = 0,
  onDrawGacha,
}: BadgeGalleryModalProps) {
  const [activeTab, setActiveTab] = useState<'milestone' | 'gacha'>('milestone');
  const [activeSeriesId, setActiveSeriesId] = useState<string>(GACHA_SERIES[0]?.id || 'botanical_v1');
  const [drawReveal, setDrawReveal] = useState<{
    sticker: GachaSticker;
    isNew: boolean;
    triggeredPity: boolean;
  } | null>(null);

  if (!isOpen) return null;

  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const activeSeries = GACHA_SERIES.find((s) => s.id === activeSeriesId) || GACHA_SERIES[0];
  const gachaUnlockedMap = gachaState?.unlocked || {};
  const totalGachaUnlocked = GACHA_SERIES.reduce(
    (sum, s) => sum + s.stickers.filter((st) => Boolean(gachaUnlockedMap[st.id])).length,
    0,
  );
  const totalGachaCount = GACHA_SERIES.reduce((sum, s) => sum + s.stickers.length, 0);
  const seriesUnlockedCount = activeSeries.stickers.filter((st) => Boolean(gachaUnlockedMap[st.id])).length;
  const currentDupStreak = gachaState?.dupStreakBySeries?.[activeSeries.id] || 0;

  const handlePull = () => {
    if (!onDrawGacha || availableDraws <= 0) return;
    const res = onDrawGacha(activeSeries.id);
    if (res) setDrawReveal(res);
  };

  const showingGacha = enableGacha && activeTab === 'gacha';

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl bg-white rounded-[28px] shadow-2xl border border-slate-200/80 flex flex-col max-h-[86dvh] overflow-hidden animate-in zoom-in-95 duration-200"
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
                {showingGacha ? (
                  <>
                    盲盒已收集 <span className="text-emerald-600 font-bold">{totalGachaUnlocked}</span> / {totalGachaCount} 枚
                  </>
                ) : (
                  <>
                    已点亮 <span className="text-rose-500 font-bold">{unlockedCount}</span> / {badges.length} 枚
                  </>
                )}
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

        {/* Top Tabs (shown when Habit Mode is enabled) */}
        {enableGacha && (
          <div className="px-5 pt-3 pb-2 border-b border-slate-100 flex items-center gap-2 shrink-0 bg-white">
            <button
              type="button"
              onClick={() => setActiveTab('milestone')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'milestone'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-500 hover:text-slate-700'
              }`}
            >
              里程碑贴纸 ({unlockedCount}/{badges.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('gacha')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'gacha'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-500 hover:text-slate-700'
              }`}
            >
              <Gift size={13} />
              <span>打卡盲盒 ({totalGachaUnlocked}/{totalGachaCount})</span>
              {availableDraws > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    activeTab === 'gacha'
                      ? 'bg-white text-emerald-700'
                      : 'bg-emerald-500 text-white'
                  }`}
                >
                  {availableDraws}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Body */}
        {!showingGacha ? (
          /* Milestone Badges Grid */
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
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400">
                      {catUnlocked} / {catBadges.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2.5">
                    {catBadges.map((badge) => (
                      <div
                        key={badge.id}
                        className={`rounded-2xl border p-2.5 flex flex-col items-center gap-1 text-center ${
                          badge.unlocked
                            ? 'bg-white'
                            : 'bg-slate-50/80 border-slate-100'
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
                          <LockedSilhouette src={badge.image} />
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
                        {badge.unlocked && badge.unlockedAt && (
                          <span className="text-[9.5px] font-medium text-slate-400/90 leading-none">
                            {badge.unlockedAt.replace(/-/g, '.')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Habit Gacha Stickers View (multi-series ready) */
          <div className="px-5 py-4 overflow-y-auto custom-scrollbar flex-1 space-y-4">
            {/* Series Switcher (scales automatically as new series are added) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {GACHA_SERIES.map((series) => {
                const active = series.id === activeSeries.id;
                const count = series.stickers.filter((st) => Boolean(gachaUnlockedMap[st.id])).length;
                return (
                  <button
                    key={series.id}
                    type="button"
                    onClick={() => setActiveSeriesId(series.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                      active
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
                    }`}
                  >
                    {series.name} · {count}/{series.stickers.length}
                  </button>
                );
              })}
            </div>

            {/* Draw Banner */}
            <div className="rounded-2xl border border-emerald-200/70 bg-gradient-to-r from-emerald-50/70 via-white to-teal-50/50 p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] font-extrabold text-slate-800">
                  可用抽奖次数：<span className="text-emerald-600 text-[15px]">{availableDraws}</span> 次
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  每打齐 1 天全部习惯自动 +1 抽 · 连续 {GACHA_PITY_THRESHOLD} 次重复必出新贴纸
                </p>
              </div>
              <button
                type="button"
                disabled={availableDraws <= 0}
                onClick={handlePull}
                className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-all active:scale-95 shadow-sm"
              >
                <Gift size={14} />
                <span>拆 1 个盲盒</span>
              </button>
            </div>

            {/* Series Info */}
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">{activeSeries.subtitle}</span>
              <span className="text-slate-400 font-semibold">
                本套已集齐 {seriesUnlockedCount} / {activeSeries.stickers.length}
              </span>
            </div>

            {/* 24 Stickers Grid */}
            <div className="grid grid-cols-4 gap-2.5">
              {activeSeries.stickers.map((st) => {
                const entry = gachaUnlockedMap[st.id];
                const unlocked = Boolean(entry);
                const rStyle = RARITY_STYLES[st.rarity];
                return (
                  <div
                    key={st.id}
                    className={`relative rounded-2xl border p-2.5 flex flex-col items-center gap-1 text-center ${
                      unlocked ? `${rStyle.border} ${rStyle.bg}` : 'bg-slate-50/80 border-slate-100'
                    }`}
                  >
                    <span
                      className={`absolute top-1.5 right-1.5 px-1.5 py-0.2 rounded-full text-[9px] font-extrabold ${rStyle.pill}`}
                    >
                      {rStyle.label}
                    </span>
                    {unlocked ? (
                      <img
                        src={st.image}
                        alt={st.name}
                        className="w-14 h-14 object-contain shrink-0 drop-shadow-sm"
                      />
                    ) : (
                      <LockedSilhouette src={st.image} />
                    )}
                    <span
                      className={`text-[11.5px] font-bold leading-tight truncate max-w-full ${
                        unlocked ? 'text-slate-800' : 'text-slate-400'
                      }`}
                    >
                      {unlocked ? st.name : '???'}
                    </span>
                    {unlocked && entry ? (
                      <span className="text-[9.5px] font-medium text-slate-400 leading-none">
                        {entry.firstDate.replace(/-/g, '.')} · ×{entry.count}
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-slate-400">未解锁</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Draw Reveal Overlay */}
        {drawReveal && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-5 animate-in fade-in duration-150"
            onClick={() => setDrawReveal(null)}
          >
            <div
              className="w-full max-w-[300px] rounded-3xl bg-white border border-slate-100 p-6 text-center shadow-2xl animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    RARITY_STYLES[drawReveal.sticker.rarity].pill
                  }`}
                >
                  {drawReveal.sticker.rarity} · {activeSeries.name}
                </span>
              </div>

              <div className="my-5 flex justify-center">
                <div className="relative">
                  <img
                    src={drawReveal.sticker.image}
                    alt={drawReveal.sticker.name}
                    className="w-28 h-28 object-contain drop-shadow-md"
                  />
                  {drawReveal.isNew && (
                    <span className="absolute -top-2 -right-4 inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 shadow-sm">
                      <Sparkles size={10} />
                      NEW
                    </span>
                  )}
                </div>
              </div>

              <h4 className="text-base font-extrabold text-slate-800">{drawReveal.sticker.name}</h4>
              <p className="mt-1 text-xs text-slate-500">
                {drawReveal.isNew
                  ? '新贴纸已解锁，可在写记录时直接贴上！'
                  : `已拥有 ×${gachaUnlockedMap[drawReveal.sticker.id]?.count || 1}${
                      seriesUnlockedCount < activeSeries.stickers.length
                        ? `（再重复 ${Math.max(0, GACHA_PITY_THRESHOLD - currentDupStreak)} 次必出新）`
                        : '（本套已全集齐）'
                    }`}
              </p>

              <div className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawReveal(null)}
                  className="flex-1 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-600 hover:bg-slate-200 transition-colors"
                >
                  收下
                </button>
                {availableDraws > 0 && (
                  <button
                    type="button"
                    onClick={handlePull}
                    className="flex-1 py-2 rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
                  >
                    再拆 1 个 ({availableDraws})
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
