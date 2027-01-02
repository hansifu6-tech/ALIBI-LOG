import React from 'react';
import type { FortuneCard, FortuneRarity } from '../config/fortuneConfig';

const RARITY_TEXT_COLOR: Record<FortuneRarity, string> = {
  R: '#5c728a',
  SR: '#7c65a8',
  SSR: '#a88432',
};

interface FortuneCardViewProps {
  card: FortuneCard;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Renders a complete tarot-style fortune card by compositing:
 * 1) Full-bleed arch-clipped artwork
 * 2) Transparent rarity frame overlay (R / SR / SSR)
 * 3) Top circular badge number & bottom nameplate title
 */
export const FortuneCardView: React.FC<FortuneCardViewProps> = ({
  card,
  size = 'lg',
  className = '',
}) => {
  const accent = RARITY_TEXT_COLOR[card.rarity];
  const isSm = size === 'sm';
  const isMd = size === 'md';

  return (
    <div
      className={`relative select-none overflow-hidden rounded-[12px] bg-white ${
        card.rarity === 'SSR'
          ? 'shadow-[0_10px_30px_rgba(212,180,106,0.28)]'
          : card.rarity === 'SR'
          ? 'shadow-[0_10px_28px_rgba(154,140,184,0.22)]'
          : 'shadow-[0_8px_24px_rgba(100,116,139,0.16)]'
      } ${className}`}
      style={{ aspectRatio: '480 / 740' }}
    >
      {/* 1. Artwork clipped inside the arch window */}
      <div
        className="absolute overflow-hidden bg-slate-50"
        style={{
          left: '9.5%',
          right: '9.5%',
          top: '9.8%',
          bottom: '13.2%',
          borderTopLeftRadius: '48% 30%',
          borderTopRightRadius: '48% 30%',
          borderBottomLeftRadius: '10px',
          borderBottomRightRadius: '10px',
        }}
      >
        <img
          src={card.art}
          alt={card.name}
          className="h-full w-full object-cover"
          loading="lazy"
          draggable={false}
        />
      </div>

      {/* 2. Frame overlay */}
      <img
        src={card.frame}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-fill"
        draggable={false}
      />

      {/* 3. Top circle number */}
      <div
        className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center font-mono font-bold tracking-tight"
        style={{
          top: '7.4%',
          color: accent,
          fontSize: isSm ? '9px' : isMd ? '11px' : '13px',
        }}
      >
        {card.num}
      </div>

      {/* 4. Bottom nameplate title */}
      <div
        className="pointer-events-none absolute flex items-center justify-center px-1 text-center font-bold tracking-wider"
        style={{
          left: '18%',
          right: '18%',
          bottom: '3.7%',
          height: '6.2%',
          color: accent,
          fontSize: isSm ? '9px' : isMd ? '11px' : '13.5px',
          lineHeight: 1,
        }}
      >
        <span className="truncate">{card.name}</span>
      </div>
    </div>
  );
};
