import React, { useState } from 'react';
import { X, Sparkles, Lock } from 'lucide-react';
import {
  FORTUNE_CARDS,
  FORTUNE_SERIES_TITLE,
  FORTUNE_SERIES_SUB,
  type FortuneCard,
  type FortuneState,
  getTodayDateStr,
  getDateFortuneCards,
} from '../config/fortuneConfig';
import { FortuneCardView } from './FortuneCardView';
import { FortuneModal } from './FortuneModal';

interface FortuneGalleryModalProps {
  state: FortuneState;
  onDrawToday: () => { card: FortuneCard; isNew: boolean; triggeredPity: boolean };
  onClose: () => void;
}

export const FortuneGalleryModal: React.FC<FortuneGalleryModalProps> = ({
  state,
  onDrawToday,
  onClose,
}) => {
  const [selectedCard, setSelectedCard] = useState<FortuneCard | null>(null);
  const [showDrawToday, setShowDrawToday] = useState(false);

  const todayStr = getTodayDateStr();
  const todayCards = getDateFortuneCards(state, todayStr);

  const totalCollected = FORTUNE_CARDS.filter((c) => Boolean(state.collection[c.id])).length;
  const rCount = FORTUNE_CARDS.filter((c) => c.rarity === 'R' && state.collection[c.id]).length;
  const srCount = FORTUNE_CARDS.filter((c) => c.rarity === 'SR' && state.collection[c.id]).length;
  const ssrCount = FORTUNE_CARDS.filter((c) => c.rarity === 'SSR' && state.collection[c.id]).length;

  return (
    <>
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/45 p-3 sm:p-5 backdrop-blur-[3px]"
        onClick={onClose}
      >
        <div
          className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800">{FORTUNE_SERIES_TITLE}</h2>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-600">
                  {totalCollected} / {FORTUNE_CARDS.length}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {FORTUNE_SERIES_SUB} · R {rCount}/20 · SR {srCount}/12 · SSR {ssrCount}/4
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            >
              <X size={18} />
            </button>
          </div>

          {/* Today's fortune quick bar */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Sparkles size={14} className="text-indigo-500 shrink-0" />
              {todayCards.length > 0 ? (
                <span>
                  今日已抽 {todayCards.length} 签：
                  <strong className="ml-1 text-slate-800">
                    {todayCards.map((c) => c.name).join(' · ')}
                  </strong>
                </span>
              ) : (
                <span>今日尚未抽取运势签</span>
              )}
            </div>
            {todayCards.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelectedCard(todayCards[todayCards.length - 1])}
                className="shrink-0 rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-50"
              >
                重温今日签
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowDrawToday(true)}
                className="shrink-0 rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
              >
                抽取今日签
              </button>
            )}
          </div>

          {/* Cards grid */}
          <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-4">
              {FORTUNE_CARDS.map((card) => {
                const entry = state.collection[card.id];
                const unlocked = Boolean(entry);
                return (
                  <div key={card.id} className="flex flex-col items-center">
                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => setSelectedCard(card)}
                        className="w-full transition-transform duration-200 hover:-translate-y-0.5 focus:outline-none"
                      >
                        <FortuneCardView card={card} size="sm" className="w-full" />
                      </button>
                    ) : (
                      <div
                        className="flex w-full flex-col items-center justify-center rounded-[12px] border border-dashed border-slate-200 bg-slate-50/80 text-slate-300"
                        style={{ aspectRatio: '480 / 740' }}
                      >
                        <Lock size={16} className="mb-1.5 opacity-70" />
                        <span className="font-mono text-[11px] font-semibold">NO.{card.num}</span>
                        <span className="mt-0.5 text-[10px]">{card.rarity}</span>
                      </div>
                    )}
                    <div className="mt-1.5 text-center leading-tight">
                      {unlocked && entry ? (
                        <>
                          <div className="text-[11px] font-semibold text-slate-700 truncate max-w-[96px]">
                            {card.name}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {entry.firstDate} · {entry.count}次
                          </div>
                        </>
                      ) : (
                        <div className="text-[11px] text-slate-300">未解锁</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* View single card modal */}
      {selectedCard && (
        <FortuneModal
          mode="view"
          cards={[selectedCard]}
          dateLabel={
            state.collection[selectedCard.id]?.firstDate
              ? `首次遇见 ${state.collection[selectedCard.id].firstDate}`
              : undefined
          }
          onClose={() => setSelectedCard(null)}
        />
      )}

      {/* Draw today's card from gallery */}
      {showDrawToday && (
        <FortuneModal
          mode="draw"
          trigger="login"
          onDraw={onDrawToday}
          onClose={() => setShowDrawToday(false)}
        />
      )}
    </>
  );
};
