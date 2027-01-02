import React, { useState, useEffect } from 'react';
import { X, Sparkles } from 'lucide-react';
import {
  type FortuneCard,
  type FortuneRarity,
  FORTUNE_SERIES_TITLE,
} from '../config/fortuneConfig';
import { FortuneCardView } from './FortuneCardView';

const RARITY_BADGE: Record<FortuneRarity, { label: string; cls: string }> = {
  R: { label: 'R · 常规线索', cls: 'bg-slate-100 text-slate-600 border-slate-200/80' },
  SR: { label: 'SR · 关键证物', cls: 'bg-purple-50 text-purple-700 border-purple-200/80' },
  SSR: { label: 'SSR · 终极档案', cls: 'bg-amber-50 text-amber-700 border-amber-200/90' },
};

interface FortuneModalProps {
  mode: 'draw' | 'view';
  /** For draw mode: why it was triggered */
  trigger?: 'login' | 'record';
  /** For view mode: cards to display (1 or 2 cards for a date) */
  cards?: FortuneCard[];
  dateLabel?: string;
  /** Called when user clicks the card back to draw in draw mode */
  onDraw?: () => { card: FortuneCard; isNew: boolean; triggeredPity: boolean };
  /** Called when user closes without drawing (skip) */
  onSkip?: () => void;
  onClose: () => void;
}

export const FortuneModal: React.FC<FortuneModalProps> = ({
  mode,
  trigger = 'login',
  cards = [],
  dateLabel,
  onDraw,
  onSkip,
  onClose,
}) => {
  const [drawn, setDrawn] = useState<{
    card: FortuneCard;
    isNew: boolean;
    triggeredPity: boolean;
  } | null>(null);
  const [flipping, setFlipping] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const cardsKey = cards.map((c) => c.id).join(',');

  useEffect(() => {
    setActiveIndex(0);
    setDrawn(null);
    setFlipping(false);
  }, [mode, cardsKey, trigger]);

  const handleFlip = () => {
    if (flipping || drawn || !onDraw) return;
    setFlipping(true);
    window.setTimeout(() => {
      const result = onDraw();
      setDrawn(result);
      setFlipping(false);
    }, 240);
  };

  const handleDismiss = () => {
    if (mode === 'draw' && !drawn && onSkip) {
      onSkip();
    }
    onClose();
  };

  const currentCard: FortuneCard | undefined =
    mode === 'draw' ? drawn?.card : cards[activeIndex] || cards[0];

  const isRevealed = mode === 'view' || Boolean(drawn);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[3px]"
      onClick={handleDismiss}
    >
      <div
        className="relative w-full max-w-[360px] rounded-3xl border border-slate-100 bg-white/95 px-5 pb-5 pt-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="关闭"
          className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
        >
          <X size={18} />
        </button>

        {/* Header */}
        <div className="mb-3.5 text-center">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400">
            {FORTUNE_SERIES_TITLE}
          </p>
          <h3 className="mt-0.5 text-[16px] font-bold text-slate-800">
            {mode === 'draw'
              ? trigger === 'record'
                ? '新增记录 · 额外运势签'
                : '今日不在场证明签'
              : dateLabel
              ? `${dateLabel} · 运势签`
              : '运势签详情'}
          </h3>
        </div>

        {/* Multi-card switcher in view mode (when user drew 2 cards on the same day) */}
        {mode === 'view' && cards.length > 1 && (
          <div className="mb-3 flex justify-center gap-2">
            {cards.map((c, idx) => (
              <button
                key={`${c.id}-${idx}`}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                  activeIndex === idx
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                <img src={c.icon} alt="" className="h-3.5 w-3.5 rounded-full object-contain" />
                <span>第 {idx + 1} 签</span>
              </button>
            ))}
          </div>
        )}

        {/* Card stage */}
        <div className="flex flex-col items-center">
          {!isRevealed ? (
            /* Unflipped card back */
            <button
              type="button"
              onClick={handleFlip}
              className={`group relative w-[210px] cursor-pointer overflow-hidden rounded-[14px] border border-indigo-200/80 bg-gradient-to-b from-slate-50 via-indigo-50/60 to-purple-50/60 shadow-[0_12px_32px_rgba(99,102,241,0.16)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_16px_38px_rgba(99,102,241,0.24)] ${
                flipping ? 'scale-x-0 opacity-60' : 'scale-x-100 opacity-100'
              }`}
              style={{ aspectRatio: '480 / 740' }}
            >
              <div className="absolute inset-2.5 flex flex-col items-center justify-center rounded-[10px] border border-indigo-200/70 bg-white/60">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-indigo-200/80 bg-indigo-50/70 text-indigo-500 transition-transform duration-300 group-hover:scale-110">
                  <Sparkles size={22} />
                </div>
                <span className="text-[11px] font-semibold tracking-[0.22em] text-indigo-400">
                  ALIBI FILES
                </span>
                <span className="mt-2 text-sm font-bold text-slate-700">轻触翻开今日签</span>
                <span className="mt-1 text-[11px] text-slate-400">
                  {trigger === 'record' ? '今日记录奖励' : '每日首次开启'}
                </span>
              </div>
            </button>
          ) : currentCard ? (
            <>
              {/* Revealed tarot card */}
              <div className="relative w-[212px] transition-all duration-300">
                <FortuneCardView card={currentCard} size="lg" className="w-full" />
                {mode === 'draw' && drawn?.isNew && (
                  <span className="absolute -right-2 -top-2 inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 shadow-sm">
                    <Sparkles size={11} />
                    NEW · 已入图鉴
                  </span>
                )}
              </div>

              {/* Rarity pill + icon */}
              <div className="mt-3.5 flex items-center justify-center gap-2">
                <img
                  src={currentCard.icon}
                  alt=""
                  className="h-5 w-5 rounded-full object-contain"
                />
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    RARITY_BADGE[currentCard.rarity].cls
                  }`}
                >
                  {RARITY_BADGE[currentCard.rarity].label}
                </span>
              </div>

              {/* Fortune message */}
              <p className="mt-3 px-2 text-center text-[13.5px] leading-relaxed text-slate-700">
                {currentCard.message}
              </p>

              {/* Yi pill */}
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-3.5 py-1 text-xs font-medium text-slate-600">
                <span className="font-bold text-indigo-600">宜</span>
                <span>{currentCard.yi}</span>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer action */}
        <div className="mt-5 flex justify-center">
          {!isRevealed ? (
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-xl px-4 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            >
              今日先跳过
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl bg-indigo-600 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-indigo-700"
            >
              {mode === 'draw' ? '收下今日签' : '知道了'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
