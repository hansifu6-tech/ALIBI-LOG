import { useEffect, useMemo, useState } from 'react';
import { Trophy, Plus, Sparkles, X, Trash2, Quote, GripVertical, Check } from 'lucide-react';
import type { EventRecord, MediaCategory, MediaMetadata } from '../types';
import { MEDIA_CATEGORIES, getMediaCategoryMeta, normalizeCreatorList, getCoverProxyUrl } from './MediaFormSection';

export type AwardTone = 'gold' | 'rose' | 'slate';

export interface AwardPreset {
  title: string;
  tone: AwardTone;
}

export interface MediaAwardEntry {
  id: string;
  category: MediaCategory;
  title: string;
  tone: AwardTone;
  recordId?: string;
  blurb?: string;
}

export const MEDIA_AWARD_PRESETS: Record<MediaCategory, AwardPreset[]> = {
  book: [
    { title: '最喜欢', tone: 'gold' },
    { title: '最惊喜', tone: 'gold' },
    { title: '最读不下去', tone: 'slate' },
    { title: '最希望重读', tone: 'gold' },
    { title: '最拓宽视野', tone: 'gold' },
    { title: '陪我度过低谷', tone: 'rose' },
    { title: '最温暖', tone: 'rose' },
    { title: '最感动', tone: 'rose' },
  ],
  movie: [
    { title: '最喜欢', tone: 'gold' },
    { title: '最惊喜', tone: 'gold' },
    { title: '最失望', tone: 'slate' },
    { title: '最感动', tone: 'rose' },
    { title: '最温暖', tone: 'rose' },
    { title: '剧情最佳', tone: 'gold' },
    { title: '视听最佳', tone: 'gold' },
    { title: '后劲最大', tone: 'rose' },
  ],
  tv: [
    { title: '最喜欢', tone: 'gold' },
    { title: '最惊喜', tone: 'gold' },
    { title: '最失望', tone: 'slate' },
    { title: '最感动', tone: 'rose' },
    { title: '最温暖', tone: 'rose' },
    { title: '剧情最佳', tone: 'gold' },
    { title: '最希望重刷', tone: 'gold' },
  ],
  music: [
    { title: '最喜欢', tone: 'gold' },
    { title: '单曲循环最多', tone: 'gold' },
    { title: '最治愈', tone: 'rose' },
    { title: '最适合深夜', tone: 'slate' },
    { title: '最惊喜的发现', tone: 'gold' },
    { title: '最难忘的旋律', tone: 'rose' },
  ],
  podcast: [
    { title: '最喜欢', tone: 'gold' },
    { title: '最有启发', tone: 'gold' },
    { title: '最温暖', tone: 'rose' },
    { title: '最有趣', tone: 'gold' },
    { title: '最佳通勤陪伴', tone: 'slate' },
    { title: '最想分享给朋友', tone: 'rose' },
  ],
  game: [
    { title: '最喜欢', tone: 'gold' },
    { title: '最惊喜', tone: 'gold' },
    { title: '最失望', tone: 'slate' },
    { title: '最沉浸', tone: 'gold' },
    { title: '剧情最佳', tone: 'gold' },
    { title: '美术最佳', tone: 'rose' },
    { title: '最想二周目', tone: 'gold' },
  ],
};

const TONE_STYLE: Record<AwardTone, { bg: string; border: string; badgeBg: string; badgeText: string; ring: string }> = {
  gold: {
    bg: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 65%)',
    border: '#fde68a',
    badgeBg: '#fef3c7',
    badgeText: '#b45309',
    ring: '#f59e0b',
  },
  rose: {
    bg: 'linear-gradient(135deg, #fff1f2 0%, #ffffff 65%)',
    border: '#fecdd3',
    badgeBg: '#ffe4e6',
    badgeText: '#be123c',
    ring: '#f43f5e',
  },
  slate: {
    bg: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 65%)',
    border: '#cbd5e1',
    badgeBg: '#f1f5f9',
    badgeText: '#475569',
    ring: '#64748b',
  },
};

function storageKey(periodKey: string) {
  return `alibi_media_awards_v1_${periodKey}`;
}

function loadAwards(periodKey: string): MediaAwardEntry[] {
  try {
    const raw = localStorage.getItem(storageKey(periodKey));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveAwards(periodKey: string, list: MediaAwardEntry[]) {
  try {
    localStorage.setItem(storageKey(periodKey), JSON.stringify(list));
  } catch {
    // ignore quota
  }
}

interface MediaAwardsSectionProps {
  records: EventRecord[];
  periodKey: string;
}

export function MediaAwardsSection({ records, periodKey }: MediaAwardsSectionProps) {
  const [awards, setAwards] = useState<MediaAwardEntry[]>(() => loadAwards(periodKey));
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    setAwards(loadAwards(periodKey));
  }, [periodKey]);

  const updateAwards = (updater: (prev: MediaAwardEntry[]) => MediaAwardEntry[]) => {
    setAwards((prev) => {
      const next = updater(prev);
      saveAwards(periodKey, next);
      return next;
    });
  };

  const recordMap = useMemo(() => {
    const m = new Map<string, EventRecord>();
    for (const r of records) m.set(r.id, r);
    return m;
  }, [records]);

  // Completed awards that point to a record in current period
  const filledAwards = useMemo(
    () => awards.filter((a) => a.recordId && recordMap.has(a.recordId)),
    [awards, recordMap],
  );

  const groupedShowcase = useMemo(() => {
    const groups: Array<{ cat: MediaCategory; items: MediaAwardEntry[] }> = [];
    for (const cat of MEDIA_CATEGORIES) {
      const items = filledAwards.filter((a) => a.category === cat.id);
      if (items.length > 0) groups.push({ cat: cat.id, items });
    }
    return groups;
  }, [filledAwards]);

  if (records.length === 0) return null;

  return (
    <>
      {groupedShowcase.length === 0 ? (
        <div className="export-hide p-5 rounded-3xl bg-gradient-to-r from-amber-50/80 via-rose-50/50 to-white border border-amber-200/70 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-rose-400 text-white shadow-md shadow-amber-300/30 flex items-center justify-center shrink-0">
              <Trophy size={21} />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                私人颁奖台
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                  可入海报
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                为本期书影音评选年度书王、票价血赚、含登量超标或自定义脑洞奖项
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-white text-xs font-extrabold shadow-md shadow-rose-400/20 hover:brightness-105 active:scale-[0.98] transition-all"
          >
            <Sparkles size={14} />
            进入颁奖台
          </button>
        </div>
      ) : (
        <div className="p-5 rounded-3xl bg-white border border-amber-200/70 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
              <Trophy size={16} className="text-amber-500" />
              私人颁奖台
            </h2>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="export-hide inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100/80 text-amber-700 text-xs font-bold border border-amber-200/70 transition-colors"
            >
              <Sparkles size={12} />
              编辑 / 继续颁奖
            </button>
          </div>

          <div className="space-y-6">
            {groupedShowcase.map(({ cat, items }) => {
              const meta = getMediaCategoryMeta(cat);
              const podiumItems = items.slice(0, 3);
              const restItems = items.slice(3);
              // Visual podium order: [2nd, 1st (center tallest), 3rd] when 3 items; [1st, 2nd] when 2; [1st] when 1
              const podiumDisplay =
                podiumItems.length === 3
                  ? [
                      { award: podiumItems[1], rank: 2 },
                      { award: podiumItems[0], rank: 1 },
                      { award: podiumItems[2], rank: 3 },
                    ]
                  : podiumItems.map((award, idx) => ({ award, rank: idx + 1 }));

              return (
                <div key={cat} className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-500">
                    <span>{meta.label}大赏</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-400 font-semibold">{items.length} 项</span>
                  </div>

                  {/* Stepped Podium Stage for top 1–3 awards */}
                  <div className="rounded-3xl bg-gradient-to-b from-amber-50/55 via-rose-50/25 to-amber-50/40 border border-amber-100/90 px-3 pt-5 pb-0 overflow-hidden">
                    <div className="flex items-end justify-center gap-2.5 sm:gap-5 max-w-2xl mx-auto">
                      {podiumDisplay.map(({ award, rank }) => {
                        const rec = award.recordId ? recordMap.get(award.recordId) : undefined;
                        if (!rec) return null;
                        const ex = (rec.extra_data || {}) as MediaMetadata;
                        const tone = TONE_STYLE[award.tone] || TONE_STYLE.gold;
                        const isCenter = rank === 1;
                        const pedestalH =
                          rank === 1 ? 'min-h-[82px]' : rank === 2 ? 'min-h-[64px]' : 'min-h-[54px]';
                        return (
                          <div
                            key={award.id}
                            className={`flex flex-col items-center text-center ${
                              podiumDisplay.length === 1
                                ? 'w-48'
                                : podiumDisplay.length === 2
                                  ? 'w-1/2 max-w-[200px]'
                                  : 'w-1/3 max-w-[180px]'
                            }`}
                          >
                            {/* Cover floating above pedestal */}
                            <div className="relative mb-2">
                              {isCenter && (
                                <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-amber-500 drop-shadow-sm">
                                  <Trophy size={15} />
                                </span>
                              )}
                              {ex.coverUrl ? (
                                <img
                                  src={getCoverProxyUrl(ex.coverUrl)}
                                  alt={rec.title}
                                  className={`${
                                    isCenter ? 'w-16 h-22 sm:w-20 sm:h-28' : 'w-14 h-20 sm:w-16 sm:h-22'
                                  } rounded-xl object-cover border-2 border-white shadow-md`}
                                />
                              ) : (
                                <div
                                  className={`${
                                    isCenter ? 'w-16 h-22 sm:w-20 sm:h-28' : 'w-14 h-20 sm:w-16 sm:h-22'
                                  } rounded-xl bg-white border-2 border-amber-100 shadow-sm flex items-center justify-center p-1.5 text-[11px] font-black text-slate-600`}
                                >
                                  {rec.title}
                                </div>
                              )}
                            </div>

                            {/* Pedestal block */}
                            <div
                              className={`w-full ${pedestalH} rounded-t-2xl border-x border-t px-2 py-2.5 flex flex-col items-center justify-start gap-1 shadow-inner`}
                              style={{
                                background: isCenter
                                  ? 'linear-gradient(180deg, #fef3c7 0%, #fffbeb 100%)'
                                  : 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
                                borderColor: isCenter ? '#fcd34d' : '#e2e8f0',
                              }}
                            >
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold max-w-full truncate"
                                style={{ backgroundColor: tone.badgeBg, color: tone.badgeText }}
                              >
                                {award.title}
                              </span>
                              <div className="text-[11.5px] font-black text-slate-800 line-clamp-1 w-full">
                                {rec.title}
                              </div>
                              {award.blurb && (
                                <p className="text-[10px] text-slate-500 line-clamp-2 leading-snug">
                                  “{award.blurb}”
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Additional awards (4th+) in clean 2-column honor cards */}
                  {restItems.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {restItems.map((award) => {
                        const rec = award.recordId ? recordMap.get(award.recordId) : undefined;
                        if (!rec) return null;
                        const ex = (rec.extra_data || {}) as MediaMetadata;
                        const creators = normalizeCreatorList(ex.creators)
                          .map((c) => c.name)
                          .join(' / ');
                        const tone = TONE_STYLE[award.tone] || TONE_STYLE.gold;
                        return (
                          <div
                            key={award.id}
                            className="rounded-2xl border p-3.5 flex gap-3 items-start"
                            style={{ background: tone.bg, borderColor: tone.border }}
                          >
                            {ex.coverUrl ? (
                              <img
                                src={getCoverProxyUrl(ex.coverUrl)}
                                alt={rec.title}
                                className="w-12 h-16 rounded-lg object-cover shrink-0 border border-white shadow-sm"
                              />
                            ) : (
                              <div className="w-12 h-16 rounded-lg bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
                                <Trophy size={18} />
                              </div>
                            )}
                            <div className="min-w-0 flex-1 space-y-1">
                              <span
                                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
                                style={{ backgroundColor: tone.badgeBg, color: tone.badgeText }}
                              >
                                {award.title}
                              </span>
                              <div className="text-sm font-black text-slate-800 truncate">
                                {rec.title}
                              </div>
                              {(creators || ex.year) && (
                                <div className="text-[11px] text-slate-400 truncate">
                                  {[creators, ex.year].filter(Boolean).join(' · ')}
                                </div>
                              )}
                              {award.blurb && (
                                <p className="text-xs text-slate-600 leading-relaxed pt-0.5">
                                  “{award.blurb}”
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {modalOpen && (
        <MediaAwardsModal
          records={records}
          awards={awards}
          onChange={updateAwards}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}

function MediaAwardsModal({
  records,
  awards,
  onChange,
  onClose,
}: {
  records: EventRecord[];
  awards: MediaAwardEntry[];
  onChange: (updater: (prev: MediaAwardEntry[]) => MediaAwardEntry[]) => void;
  onClose: () => void;
}) {
  const availableCategories = useMemo(() => {
    const present = new Set<MediaCategory>();
    for (const r of records) {
      const cat = ((r.extra_data as MediaMetadata | undefined)?.category || 'book') as MediaCategory;
      present.add(cat);
    }
    return MEDIA_CATEGORIES.filter((c) => present.has(c.id));
  }, [records]);

  const [activeCat, setActiveCat] = useState<MediaCategory>(
    () => availableCategories[0]?.id || 'book',
  );
  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const [dragRecordId, setDragRecordId] = useState<string | null>(null);
  const [dragOverSlotId, setDragOverSlotId] = useState<string | null>(null);
  const [burstSlotId, setBurstSlotId] = useState<string | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [customTitle, setCustomTitle] = useState('');

  const catRecords = useMemo(
    () =>
      records.filter(
        (r) => (((r.extra_data as MediaMetadata | undefined)?.category || 'book') as MediaCategory) === activeCat,
      ),
    [records, activeCat],
  );

  const catAwards = useMemo(
    () => awards.filter((a) => a.category === activeCat),
    [awards, activeCat],
  );

  const recordMap = useMemo(() => {
    const m = new Map<string, EventRecord>();
    for (const r of records) m.set(r.id, r);
    return m;
  }, [records]);

  // Auto-seed 2 fun starter slots if this category has 0 awards yet
  useEffect(() => {
    if (catAwards.length === 0) {
      const presets = MEDIA_AWARD_PRESETS[activeCat] || [];
      if (presets.length >= 2) {
        onChange((prev) => {
          if (prev.some((a) => a.category === activeCat)) return prev;
          return [
            ...prev,
            {
              id: `${activeCat}-${Date.now()}-0`,
              category: activeCat,
              title: presets[0].title,
              tone: presets[0].tone,
            },
            {
              id: `${activeCat}-${Date.now()}-1`,
              category: activeCat,
              title: presets[presets.length - 1].title,
              tone: presets[presets.length - 1].tone,
            },
          ];
        });
      }
    }
  }, [activeCat, catAwards.length, onChange]);

  const assignRecordToSlot = (slotId: string, recordId: string) => {
    onChange((prev) =>
      prev.map((a) => (a.id === slotId ? { ...a, recordId } : a)),
    );
    setBurstSlotId(slotId);
    setActiveSlotId(null);
    setTimeout(() => {
      setBurstSlotId((cur) => (cur === slotId ? null : cur));
    }, 900);
  };

  const addPreset = (preset: AwardPreset) => {
    const id = `${activeCat}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChange((prev) => [
      ...prev,
      { id, category: activeCat, title: preset.title, tone: preset.tone },
    ]);
    setActiveSlotId(id);
  };

  const addCustom = () => {
    const t = customTitle.trim();
    if (!t) return;
    const id = `${activeCat}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChange((prev) => [
      ...prev,
      { id, category: activeCat, title: t, tone: 'gold' },
    ]);
    setCustomTitle('');
    setActiveSlotId(id);
  };

  const removeAward = (id: string) => {
    onChange((prev) => prev.filter((a) => a.id !== id));
    if (activeSlotId === id) setActiveSlotId(null);
  };

  const updateBlurb = (id: string, blurb: string) => {
    onChange((prev) => prev.map((a) => (a.id === id ? { ...a, blurb } : a)));
  };

  const presets = MEDIA_AWARD_PRESETS[activeCat] || [];

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <style>{`
        @keyframes awardPop {
          0% { transform: scale(0.75) rotate(-4deg); opacity: 0.4; }
          60% { transform: scale(1.06) rotate(1.5deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes sparkleBurst {
          0% { transform: translate(-50%, -50%) scale(0.4); opacity: 1; }
          100% { transform: translate(var(--tx), var(--ty)) scale(1.1); opacity: 0; }
        }
        .award-pop { animation: awardPop 0.42s cubic-bezier(0.22, 1.4, 0.36, 1) both; }
        .sparkle-particle {
          position: absolute;
          left: 50%;
          top: 50%;
          pointer-events: none;
          font-size: 14px;
          animation: sparkleBurst 0.78s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      <div
        className="w-full max-w-3xl bg-white rounded-[28px] shadow-2xl border border-slate-200/80 flex flex-col max-h-[88dvh] overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-amber-50/80 via-rose-50/40 to-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-rose-400 text-white flex items-center justify-center shadow-sm">
              <Trophy size={18} />
            </div>
            <div>
              <h3 className="text-[16px] font-black text-slate-800 leading-tight">私人颁奖台</h3>
              <p className="text-[11px] font-medium text-slate-400">
                <span className="hidden sm:inline">把下方作品封面拖进奖项槽，或点选槽位后点击作品颁奖</span>
                <span className="sm:hidden">点选奖项槽，再点下方作品封面即可颁奖</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Category Pills */}
        <div className="px-5 pt-3 pb-2.5 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {availableCategories.map((c) => {
              const active = c.id === activeCat;
              const count = awards.filter((a) => a.category === c.id && a.recordId).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setActiveCat(c.id);
                    setActiveSlotId(null);
                    setShowAddMenu(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                    active
                      ? 'bg-rose-500 text-white border-rose-500 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-rose-200'
                  }`}
                >
                  <span>{c.label}</span>
                  {count > 0 && (
                    <span
                      className={`text-[10px] px-1.5 rounded-full ${
                        active ? 'bg-white/25 text-white' : 'bg-rose-50 text-rose-500'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowAddMenu((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold border transition-colors ${
              showAddMenu
                ? 'bg-amber-500 text-white border-amber-500'
                : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100/80'
            }`}
          >
            <Plus
              size={13}
              className={`transition-transform duration-200 ${showAddMenu ? 'rotate-45' : ''}`}
            />
            添加奖项
          </button>
        </div>

        {/* Scrollable Stage + Candidate Pool */}
        <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-5">
          {/* Add Preset / Custom Drawer */}
          {showAddMenu && (
            <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/70 space-y-3 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="text-xs font-extrabold text-amber-800">
                点选灵感奖项（{getMediaCategoryMeta(activeCat).label}专属 · 可连续多选）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {presets.map((p) => {
                  const exists = catAwards.some((a) => a.title === p.title);
                  return (
                    <button
                      key={p.title}
                      type="button"
                      disabled={exists}
                      onClick={() => addPreset(p)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                        exists
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-default'
                          : 'bg-white text-slate-700 border-amber-200/80 hover:border-amber-400 hover:bg-amber-50'
                      }`}
                    >
                      <span>{p.title}</span>
                      {exists && <Check size={11} />}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-amber-200/60 flex items-center gap-2">
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addCustom()}
                  placeholder="或自定义脑洞奖项名（如：年度电子布洛芬）"
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={addCustom}
                  disabled={!customTitle.trim()}
                  className="shrink-0 px-3.5 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-extrabold disabled:opacity-40 hover:bg-amber-600 transition-colors"
                >
                  添加
                </button>
              </div>
            </div>
          )}

          {/* Stage Slots */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {catAwards.map((slot) => {
              const rec = slot.recordId ? recordMap.get(slot.recordId) : undefined;
              const ex = (rec?.extra_data || {}) as MediaMetadata;
              const tone = TONE_STYLE[slot.tone] || TONE_STYLE.gold;
              const isOver = dragOverSlotId === slot.id;
              const isSelected = activeSlotId === slot.id;
              const isBursting = burstSlotId === slot.id;
              const defaultThought = (rec?.reflection || '').trim();

              return (
                <div
                  key={slot.id}
                  onClick={() => setActiveSlotId(isSelected ? null : slot.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverSlotId(slot.id);
                  }}
                  onDragLeave={() => setDragOverSlotId((cur) => (cur === slot.id ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const rid = e.dataTransfer.getData('text/plain') || dragRecordId;
                    setDragOverSlotId(null);
                    setDragRecordId(null);
                    if (rid) assignRecordToSlot(slot.id, rid);
                  }}
                  className={`relative rounded-2xl border-2 p-3.5 transition-all cursor-pointer ${
                    isOver || isSelected ? 'scale-[1.01] shadow-md' : ''
                  }`}
                  style={{
                    background: tone.bg,
                    borderColor: isOver || isSelected ? tone.ring : tone.border,
                    borderStyle: rec ? 'solid' : 'dashed',
                  }}
                >
                  {/* Confetti Burst Animation */}
                  {isBursting && (
                    <div className="absolute inset-0 pointer-events-none overflow-visible z-30">
                      {[
                        { char: '✨', tx: '-46px', ty: '-38px' },
                        { char: '🎉', tx: '48px', ty: '-42px' },
                        { char: '⭐', tx: '-54px', ty: '18px' },
                        { char: '✨', tx: '52px', ty: '22px' },
                        { char: '🏆', tx: '0px', ty: '-52px' },
                        { char: '🎊', tx: '24px', ty: '40px' },
                      ].map((p, i) => (
                        <span
                          key={i}
                          className="sparkle-particle"
                          style={{ ['--tx' as string]: p.tx, ['--ty' as string]: p.ty }}
                        >
                          {p.char}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold"
                      style={{ backgroundColor: tone.badgeBg, color: tone.badgeText }}
                    >
                      {slot.title}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeAward(slot.id);
                      }}
                      className="p-1 text-slate-300 hover:text-rose-500 rounded-lg transition-colors"
                      title="删除奖项"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  {rec ? (
                    <div
                      key={rec.id}
                      className={`space-y-2.5 ${isBursting ? 'award-pop' : ''}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-2.5">
                        {ex.coverUrl ? (
                          <img
                            src={getCoverProxyUrl(ex.coverUrl)}
                            alt={rec.title}
                            className="w-11 h-14 rounded-lg object-cover shrink-0 border border-white shadow-sm"
                          />
                        ) : (
                          <div className="w-11 h-14 rounded-lg bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
                            <Trophy size={16} />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-black text-slate-800 truncate">{rec.title}</div>
                          <div className="text-[11px] text-slate-400">
                            {ex.score ? `★ ${ex.score.toFixed(1)}` : rec.dateStr}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onChange((prev) =>
                              prev.map((a) => (a.id === slot.id ? { ...a, recordId: undefined } : a)),
                            )
                          }
                          className="p-1.5 text-slate-300 hover:text-rose-500 rounded-lg hover:bg-white/80 transition-colors shrink-0"
                          title="移出获奖作品（保留奖项）"
                        >
                          <X size={14} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={slot.blurb || ''}
                          onChange={(e) => updateBlurb(slot.id, e.target.value)}
                          placeholder="写一句颁奖词或锐评（选填）"
                          className="flex-1 px-2.5 py-1.5 rounded-xl bg-white/90 border border-slate-200/80 text-xs text-slate-700 focus:outline-none focus:border-amber-400"
                        />
                        {defaultThought && !slot.blurb && (
                          <button
                            type="button"
                            onClick={() => updateBlurb(slot.id, defaultThought.slice(0, 60))}
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-[10.5px] font-bold text-slate-500 hover:text-amber-600"
                            title="引用原记录感想"
                          >
                            <Quote size={11} />
                            引感想
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 text-center text-xs font-semibold text-slate-400">
                      {isSelected
                        ? '👇 现在点击下方任意作品即可颁给它'
                        : '将下方作品封面拖到这里，或点此槽位选择'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Candidate Works Pool */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-500">
              <span>
                候选作品池（{catRecords.length} 部 ·{' '}
                <span className="hidden sm:inline">拖拽或点击颁奖</span>
                <span className="sm:hidden">点击作品直接颁奖</span>）
              </span>
              {activeSlotId && (
                <span className="text-amber-600 animate-pulse">点选任意作品直接颁奖 →</span>
              )}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {catRecords.map((r) => {
                const ex = (r.extra_data || {}) as MediaMetadata;
                const awarded = catAwards.some((a) => a.recordId === r.id);
                return (
                  <div
                    key={r.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', r.id);
                      setDragRecordId(r.id);
                    }}
                    onDragEnd={() => {
                      setDragRecordId(null);
                      setDragOverSlotId(null);
                    }}
                    onClick={() => {
                      if (activeSlotId) {
                        assignRecordToSlot(activeSlotId, r.id);
                      } else {
                        const firstEmpty = catAwards.find((a) => !a.recordId);
                        if (firstEmpty) assignRecordToSlot(firstEmpty.id, r.id);
                      }
                    }}
                    className={`group relative rounded-xl border p-2 bg-white transition-all cursor-grab active:cursor-grabbing select-none flex flex-col gap-1.5 ${
                      activeSlotId
                        ? 'border-amber-300 hover:border-amber-500 hover:shadow-md hover:-translate-y-0.5 cursor-pointer'
                        : 'border-slate-200/80 hover:border-rose-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full rounded-lg overflow-hidden bg-slate-100">
                      {ex.coverUrl ? (
                        <img
                          src={getCoverProxyUrl(ex.coverUrl)}
                          alt={r.title}
                          draggable={false}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs font-bold text-slate-400 p-1 text-center">
                          {r.title}
                        </div>
                      )}
                      {awarded && (
                        <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-amber-400 text-white text-[10px] flex items-center justify-center shadow">
                          🏆
                        </span>
                      )}
                      <span className="absolute bottom-1 left-1 opacity-0 group-hover:opacity-90 transition-opacity bg-black/50 text-white rounded p-0.5">
                        <GripVertical size={11} />
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-slate-700 truncate">{r.title}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between shrink-0">
          <span className="text-[11px] font-semibold text-slate-400">
            已颁出 {awards.filter((a) => a.recordId).length} 个奖项 · 自动保存并同步至导出海报
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-white text-xs font-extrabold shadow-sm hover:brightness-105 transition-all"
          >
            完成颁奖
          </button>
        </div>
      </div>
    </div>
  );
}
