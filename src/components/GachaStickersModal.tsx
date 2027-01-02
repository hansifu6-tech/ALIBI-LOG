import { useState } from 'react';
import { Gift, Lock, Sparkles, X } from 'lucide-react';
import {
  GACHA_SERIES,
  GACHA_PITY_THRESHOLD,
  isSeriesUnlocked,
  type GachaRarity,
  type GachaState,
  type GachaSticker,
} from '../config/gachaStickersConfig';

interface GachaStickersModalProps {
  isOpen: boolean;
  onClose: () => void;
  gachaState: GachaState;
  availableDraws: number;
  onDrawGacha: (seriesId: string) => {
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

export function GachaStickersModal({
  isOpen,
  onClose,
  gachaState,
  availableDraws,
  onDrawGacha,
}: GachaStickersModalProps) {
  const [activeSeriesId, setActiveSeriesId] = useState<string>(GACHA_SERIES[0]?.id || 'botanical_v1');
  const [drawReveal, setDrawReveal] = useState<{
    sticker: GachaSticker;
    isNew: boolean;
    triggeredPity: boolean;
  } | null>(null);

  if (!isOpen) return null;

  const activeSeries = GACHA_SERIES.find((s) => s.id === activeSeriesId) || GACHA_SERIES[0];
  const gachaUnlockedMap = gachaState.unlocked || {};
  const totalGachaUnlocked = GACHA_SERIES.reduce(
    (sum, s) => sum + s.stickers.filter((st) => Boolean(gachaUnlockedMap[st.id])).length,
    0,
  );
  const totalGachaCount = GACHA_SERIES.reduce((sum, s) => sum + s.stickers.length, 0);
  const seriesUnlockedCount = activeSeries.stickers.filter((st) => Boolean(gachaUnlockedMap[st.id])).length;
  const seriesCompleted = seriesUnlockedCount >= activeSeries.stickers.length;
  const currentDupStreak = gachaState.dupStreakBySeries?.[activeSeries.id] || 0;
  const seriesCanDraw = isSeriesUnlocked(activeSeries, gachaState);
  const reqSeries = activeSeries.requiresSeriesId
    ? GACHA_SERIES.find((s) => s.id === activeSeries.requiresSeriesId)
    : undefined;
  const isTapeSeries = activeSeries.kind === 'tape';

  const handlePull = () => {
    if (availableDraws <= 0 || !seriesCanDraw || seriesCompleted) return;
    const res = onDrawGacha(activeSeries.id);
    if (res) setDrawReveal(res);
  };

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
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-gradient-to-r from-emerald-50/60 via-white to-teal-50/40">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Gift size={19} />
            </div>
            <div>
              <h3 className="text-[17px] font-extrabold text-slate-800 tracking-tight leading-tight">
                打卡奖励图鉴
              </h3>
              <p className="text-[11px] font-semibold text-slate-400">
                已收集 <span className="text-emerald-600 font-bold">{totalGachaUnlocked}</span> / {totalGachaCount} 枚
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

        {/* Body */}
        <div className="px-5 py-4 overflow-y-auto custom-scrollbar flex-1 space-y-4">
          {/* Series Switcher (scales automatically as new series are added) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {GACHA_SERIES.map((series) => {
              const active = series.id === activeSeries.id;
              const unlocked = isSeriesUnlocked(series, gachaState);
              const count = series.stickers.filter((st) => Boolean(gachaUnlockedMap[st.id])).length;
              return (
                <button
                  key={series.id}
                  type="button"
                  onClick={() => setActiveSeriesId(series.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                    active
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
                  }`}
                >
                  {!unlocked && <Lock size={12} className="text-slate-400" />}
                  <span>
                    {series.name} · {count}/{series.stickers.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Draw Banner */}
          <div className="rounded-2xl border border-emerald-200/70 bg-gradient-to-r from-emerald-50/70 via-white to-teal-50/50 p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13.5px] font-extrabold text-slate-800">
                可用抽奖次数：<span className="text-emerald-600 text-[15px]">{availableDraws}</span> 次
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {!seriesCanDraw && reqSeries
                  ? `集齐《${reqSeries.name}》(${reqSeries.stickers.length}/${reqSeries.stickers.length}) 后解锁本辑抽奖`
                  : `每打齐 1 天全部习惯自动 +1 抽 · 连续 ${GACHA_PITY_THRESHOLD} 次重复必出新${isTapeSeries ? '胶带' : '贴纸'}`}
              </p>
            </div>
            <button
              type="button"
              disabled={availableDraws <= 0 || !seriesCanDraw || seriesCompleted}
              onClick={handlePull}
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-all active:scale-95 shadow-sm"
            >
              {!seriesCanDraw ? <Lock size={13} /> : <Gift size={14} />}
              <span>
                {!seriesCanDraw ? '未解锁' : seriesCompleted ? '本辑已集齐' : '抽奖 1 次'}
              </span>
            </button>
          </div>

          {/* 24 Items Grid (4-col for stickers, 2/3-col horizontal strips for tapes) */}
          <div className={isTapeSeries ? 'grid grid-cols-2 sm:grid-cols-3 gap-2.5' : 'grid grid-cols-4 gap-2.5'}>
            {activeSeries.stickers.map((st) => {
              const entry = gachaUnlockedMap[st.id];
              const unlocked = Boolean(entry);
              const rStyle = RARITY_STYLES[st.rarity];
              return (
                <div
                  key={st.id}
                  className={`relative rounded-2xl border p-2.5 flex flex-col items-center gap-1.5 text-center ${
                    unlocked ? `${rStyle.border} ${rStyle.bg}` : 'bg-slate-50/80 border-slate-100'
                  }`}
                >
                  <span
                    className={`absolute top-1.5 right-1.5 px-1.5 py-0.2 rounded-full text-[9px] font-extrabold z-10 ${rStyle.pill}`}
                  >
                    {rStyle.label}
                  </span>
                  {isTapeSeries ? (
                    <div className="w-full pt-3 pb-0.5 flex items-center justify-center">
                      {unlocked ? (
                        <div
                          className="w-full h-8 rounded-[3px] shadow-xs"
                          style={{
                            backgroundImage: `url(${st.image})`,
                            backgroundSize: 'auto 100%',
                            backgroundPosition: st.bgPos || 'center',
                            backgroundRepeat: 'no-repeat',
                            clipPath:
                              'polygon(0% 0%, 98% 0%, 100% 18%, 97.5% 36%, 100% 54%, 97.5% 72%, 100% 88%, 98% 100%, 2% 100%, 0% 86%, 2.5% 68%, 0% 50%, 2.5% 32%, 0% 16%)',
                          }}
                        />
                      ) : (
                        <div
                          className="w-full h-8 rounded-[3px] bg-slate-200/80"
                          style={{
                            clipPath:
                              'polygon(0% 0%, 98% 0%, 100% 18%, 97.5% 36%, 100% 54%, 97.5% 72%, 100% 88%, 98% 100%, 2% 100%, 0% 86%, 2.5% 68%, 0% 50%, 2.5% 32%, 0% 16%)',
                          }}
                        />
                      )}
                    </div>
                  ) : unlocked ? (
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
                <div className="relative flex justify-center w-full">
                  {drawReveal.sticker.kind === 'tape' ? (
                    <div
                      className="w-52 h-11 rounded-[4px] shadow-md"
                      style={{
                        backgroundImage: `url(${drawReveal.sticker.image})`,
                        backgroundSize: 'auto 100%',
                        backgroundPosition: drawReveal.sticker.bgPos || 'center',
                        backgroundRepeat: 'no-repeat',
                        clipPath:
                          'polygon(0% 0%, 98% 0%, 100% 18%, 97.5% 36%, 100% 54%, 97.5% 72%, 100% 88%, 98% 100%, 2% 100%, 0% 86%, 2.5% 68%, 0% 50%, 2.5% 32%, 0% 16%)',
                      }}
                    />
                  ) : (
                    <img
                      src={drawReveal.sticker.image}
                      alt={drawReveal.sticker.name}
                      className="w-28 h-28 object-contain drop-shadow-md"
                    />
                  )}
                  {drawReveal.isNew && (
                    <span className="absolute -top-3 right-3 inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 shadow-sm">
                      <Sparkles size={10} />
                      NEW
                    </span>
                  )}
                </div>
              </div>

              <h4 className="text-base font-extrabold text-slate-800">{drawReveal.sticker.name}</h4>
              <p className="mt-1 text-xs text-slate-500">
                {drawReveal.isNew
                  ? `新${drawReveal.sticker.kind === 'tape' ? '纸胶带' : '贴纸'}已解锁，可在写记录时直接使用！`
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
                {availableDraws > 0 && !seriesCompleted && (
                  <button
                    type="button"
                    onClick={handlePull}
                    className="flex-1 py-2 rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
                  >
                    再抽 1 次 ({availableDraws})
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
