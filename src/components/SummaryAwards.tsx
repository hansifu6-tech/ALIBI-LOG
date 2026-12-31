import { useEffect, useMemo, useState } from 'react';
import { Trophy, Plus, Sparkles, X, Trash2, Quote, GripVertical, Check, Award } from 'lucide-react';
import type { EventRecord } from '../types';
import { loadLocalAwards, fetchCloudAwards, pushCloudAwards } from '../utils/awardsSync';

export type SummaryAwardScope = 'theater' | 'food' | 'travel';
export type AwardTone = 'gold' | 'rose' | 'slate';

export interface SummaryAwardPreset {
  title: string;
  tone: AwardTone;
}

export interface SummaryAwardEntry {
  id: string;
  title: string;
  tone: AwardTone;
  recordId?: string;
  blurb?: string;
}

const SCOPE_META: Record<
  SummaryAwardScope,
  {
    label: string;
    accent: string;
    tint: string;
    border: string;
    presets: SummaryAwardPreset[];
  }
> = {
  theater: {
    label: '观演',
    accent: '#9333ea',
    tint: '#f3e8ff',
    border: '#e9d5ff',
    presets: [
      { title: '最喜欢', tone: 'gold' },
      { title: '最惊喜', tone: 'gold' },
      { title: '剧情最佳', tone: 'gold' },
      { title: '舞美最佳', tone: 'gold' },
      { title: '最好听', tone: 'gold' },
      { title: '最感动', tone: 'rose' },
      { title: '最温暖', tone: 'rose' },
      { title: '最失望', tone: 'slate' },
    ],
  },
  food: {
    label: '美食',
    accent: '#ea580c',
    tint: '#ffedd5',
    border: '#fed7aa',
    presets: [
      { title: '最喜欢', tone: 'gold' },
      { title: '最惊艳', tone: 'gold' },
      { title: '最想再去', tone: 'gold' },
      { title: '性价比最高', tone: 'gold' },
      { title: '最治愈', tone: 'rose' },
      { title: '氛围最佳', tone: 'rose' },
      { title: '最踩雷', tone: 'slate' },
    ],
  },
  travel: {
    label: '旅行',
    accent: '#059669',
    tint: '#d1fae5',
    border: '#a7f3d0',
    presets: [
      { title: '最喜欢', tone: 'gold' },
      { title: '最难忘', tone: 'gold' },
      { title: '风景最佳', tone: 'gold' },
      { title: '美食最佳', tone: 'gold' },
      { title: '最治愈', tone: 'rose' },
      { title: '最想重游', tone: 'rose' },
      { title: '最遗憾', tone: 'slate' },
    ],
  },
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

function getRecordPhoto(r: EventRecord): string | undefined {
  const urls = r.imageUrls;
  if (Array.isArray(urls) && urls.length > 0 && typeof urls[0] === 'string' && urls[0]) {
    return urls[0];
  }
  return undefined;
}

function getRecordSubtitle(r: EventRecord, scope: SummaryAwardScope): string {
  const ex = (r.extra_data || {}) as Record<string, unknown>;
  if (scope === 'theater') {
    return String(ex.theater || ex.poiName || r.dateStr || '');
  }
  if (scope === 'food') {
    return String(ex.restaurant || ex.address || r.dateStr || '');
  }
  if (Array.isArray(ex.destinations) && ex.destinations.length > 0) {
    return ex.destinations.slice(0, 2).join(' · ');
  }
  return r.dateStr || '';
}

function getRecordThought(r: EventRecord): string {
  const ex = (r.extra_data || {}) as Record<string, unknown>;
  return String(r.reflection || ex.thought || ex.comment || '').trim();
}

interface SummaryAwardsSectionProps {
  scope: SummaryAwardScope;
  records: EventRecord[];
  periodKey: string;
}

export function SummaryAwardsSection({ scope, records, periodKey }: SummaryAwardsSectionProps) {
  const meta = SCOPE_META[scope];
  const [awards, setAwards] = useState<SummaryAwardEntry[]>(() =>
    loadLocalAwards<SummaryAwardEntry>(scope, periodKey),
  );
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setAwards(loadLocalAwards<SummaryAwardEntry>(scope, periodKey));
    fetchCloudAwards<SummaryAwardEntry>(scope, periodKey).then((cloud) => {
      if (active && cloud) setAwards(cloud);
    });
    return () => {
      active = false;
    };
  }, [scope, periodKey]);

  const updateAwards = (updater: (prev: SummaryAwardEntry[]) => SummaryAwardEntry[]) => {
    setAwards((prev) => {
      const next = updater(prev);
      void pushCloudAwards(scope, periodKey, next);
      return next;
    });
  };

  const recordMap = useMemo(() => {
    const m = new Map<string, EventRecord>();
    for (const r of records) m.set(r.id, r);
    return m;
  }, [records]);

  const filledAwards = useMemo(
    () => awards.filter((a) => a.recordId && recordMap.has(a.recordId)),
    [awards, recordMap],
  );

  if (records.length === 0) return null;

  return (
    <>
      {filledAwards.length === 0 ? (
        <div
          className="export-hide p-5 rounded-3xl bg-white border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ borderColor: meta.border }}
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-11 h-11 rounded-2xl text-white shadow-sm flex items-center justify-center shrink-0"
              style={{ backgroundColor: meta.accent }}
            >
              <Trophy size={21} />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-800 flex items-center gap-1.5">
                私人颁奖台
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: meta.tint, color: meta.accent }}
                >
                  可入海报
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                为本期{meta.label}记录评选最喜欢、最惊喜或自定义奖项
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs font-extrabold shadow-sm hover:brightness-105 active:scale-[0.98] transition-all"
            style={{ backgroundColor: meta.accent }}
          >
            <Sparkles size={14} />
            进入颁奖台
          </button>
        </div>
      ) : (
        <div
          className="p-5 rounded-3xl bg-white border shadow-sm space-y-4"
          style={{ borderColor: meta.border }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
              <Trophy size={16} style={{ color: meta.accent }} />
              私人颁奖台
            </h2>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="export-hide inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors"
              style={{ backgroundColor: meta.tint, color: meta.accent, borderColor: meta.border }}
            >
              <Sparkles size={12} />
              编辑 / 继续颁奖
            </button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-x-3.5 gap-y-5 pt-2">
            {filledAwards.map((award) => {
              const rec = award.recordId ? recordMap.get(award.recordId) : undefined;
              if (!rec) return null;
              const photo = getRecordPhoto(rec);
              const sub = getRecordSubtitle(rec, scope);
              const tone = TONE_STYLE[award.tone] || TONE_STYLE.gold;
              return (
                <div key={award.id} className="flex flex-col items-center text-center gap-1.5">
                  <div className="relative inline-flex items-center justify-center max-w-full">
                    <span
                      className="absolute -top-2 -left-2 z-10 w-6 h-6 rounded-full text-white flex items-center justify-center shadow-md ring-2 ring-white"
                      style={{ backgroundColor: tone.ring }}
                      aria-hidden="true"
                    >
                      <Award size={13} />
                    </span>
                    {photo ? (
                      <img
                        src={photo}
                        alt={rec.title}
                        className="h-[132px] sm:h-[168px] w-auto max-w-full rounded-xl border border-slate-200/70 shadow-sm block"
                      />
                    ) : (
                      <div
                        className="h-[132px] sm:h-[168px] w-[98px] sm:w-[126px] rounded-xl border shadow-sm p-2.5 flex flex-col items-center justify-center text-center gap-1.5"
                        style={{
                          background: `linear-gradient(160deg, ${meta.tint}99 0%, #ffffff 70%)`,
                          borderColor: meta.border,
                        }}
                      >
                        <div className="text-xs font-black text-slate-800 leading-snug break-words line-clamp-3">
                          {rec.title}
                        </div>
                        {sub && (
                          <div className="text-[10px] font-semibold text-slate-400 line-clamp-2 break-words">
                            {sub}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <span
                    className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-extrabold leading-tight break-words max-w-full mt-0.5"
                    style={{ backgroundColor: tone.badgeBg, color: tone.badgeText }}
                  >
                    {award.title}
                  </span>
                  <div className="text-[13px] font-black text-slate-800 leading-snug break-words w-full">
                    {rec.title}
                  </div>
                  {award.blurb && (
                    <p className="text-xs text-slate-500 leading-snug break-words w-full">
                      “{award.blurb}”
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {modalOpen && (
        <SummaryAwardsModal
          scope={scope}
          records={records}
          awards={awards}
          onChange={updateAwards}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}

function SummaryAwardsModal({
  scope,
  records,
  awards,
  onChange,
  onClose,
}: {
  scope: SummaryAwardScope;
  records: EventRecord[];
  awards: SummaryAwardEntry[];
  onChange: (updater: (prev: SummaryAwardEntry[]) => SummaryAwardEntry[]) => void;
  onClose: () => void;
}) {
  const meta = SCOPE_META[scope];
  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const [dragRecordId, setDragRecordId] = useState<string | null>(null);
  const [dragOverSlotId, setDragOverSlotId] = useState<string | null>(null);
  const [burstSlotId, setBurstSlotId] = useState<string | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customTone, setCustomTone] = useState<AwardTone>('gold');

  const recordMap = useMemo(() => {
    const m = new Map<string, EventRecord>();
    for (const r of records) m.set(r.id, r);
    return m;
  }, [records]);

  useEffect(() => {
    if (awards.length === 0 && meta.presets.length >= 2) {
      onChange((prev) => {
        if (prev.length > 0) return prev;
        return [
          { id: `${scope}-${Date.now()}-0`, title: meta.presets[0].title, tone: meta.presets[0].tone },
          {
            id: `${scope}-${Date.now()}-1`,
            title: meta.presets[meta.presets.length - 1].title,
            tone: meta.presets[meta.presets.length - 1].tone,
          },
        ];
      });
    }
  }, [awards.length, meta.presets, onChange, scope]);

  const assignRecordToSlot = (slotId: string, recordId: string) => {
    onChange((prev) => prev.map((a) => (a.id === slotId ? { ...a, recordId } : a)));
    setBurstSlotId(slotId);
    setActiveSlotId(null);
    setTimeout(() => setBurstSlotId((cur) => (cur === slotId ? null : cur)), 900);
  };

  const addPreset = (preset: SummaryAwardPreset) => {
    const id = `${scope}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChange((prev) => [...prev, { id, title: preset.title, tone: preset.tone }]);
    setActiveSlotId(id);
  };

  const addCustom = () => {
    const t = customTitle.trim();
    if (!t) return;
    const id = `${scope}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChange((prev) => [...prev, { id, title: t, tone: customTone }]);
    setCustomTitle('');
    setActiveSlotId(id);
  };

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
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-sm"
              style={{ backgroundColor: meta.accent }}
            >
              <Trophy size={18} />
            </div>
            <div>
              <h3 className="text-[16px] font-black text-slate-800 leading-tight">
                {meta.label} · 私人颁奖台
              </h3>
              <p className="text-[11px] font-medium text-slate-400">
                <span className="hidden sm:inline">把下方记录拖进奖项槽，或点选槽位后点击记录颁奖</span>
                <span className="sm:hidden">点选奖项槽，再点下方记录即可颁奖</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddMenu((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold border transition-colors"
              style={
                showAddMenu
                  ? { backgroundColor: meta.accent, color: '#fff', borderColor: meta.accent }
                  : { backgroundColor: meta.tint, color: meta.accent, borderColor: meta.border }
              }
            >
              <Plus
                size={13}
                className={`transition-transform duration-200 ${showAddMenu ? 'rotate-45' : ''}`}
              />
              添加奖项
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-5">
          {showAddMenu && (
            <div
              className="p-4 rounded-2xl border space-y-3 animate-in fade-in slide-in-from-top-1 duration-150"
              style={{ backgroundColor: `${meta.tint}55`, borderColor: meta.border }}
            >
              <div className="text-xs font-extrabold text-slate-700">
                点选灵感奖项（{meta.label}专属 · 可连续多选）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {meta.presets.map((p) => {
                  const exists = awards.some((a) => a.title === p.title);
                  return (
                    <button
                      key={p.title}
                      type="button"
                      disabled={exists}
                      onClick={() => addPreset(p)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                        exists
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-default'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <span>{p.title}</span>
                      {exists && <Check size={11} />}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addCustom()}
                  placeholder="或自定义奖项名"
                  className="flex-1 min-w-[140px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-slate-400"
                />
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5">
                  {([
                    ['gold', '#f59e0b'],
                    ['rose', '#f43f5e'],
                    ['slate', '#64748b'],
                  ] as const).map(([t, hex]) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCustomTone(t)}
                      aria-label={t}
                      className={`w-4 h-4 rounded-full transition-all ${
                        customTone === t ? 'ring-2 ring-offset-2 ring-slate-400 scale-110' : 'opacity-65 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={addCustom}
                  disabled={!customTitle.trim()}
                  className="shrink-0 px-3.5 py-1.5 rounded-xl text-white text-xs font-extrabold disabled:opacity-40 transition-colors"
                  style={{ backgroundColor: meta.accent }}
                >
                  添加
                </button>
              </div>
            </div>
          )}

          {/* Award Slots */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {awards.map((slot) => {
              const rec = slot.recordId ? recordMap.get(slot.recordId) : undefined;
              const photo = rec ? getRecordPhoto(rec) : undefined;
              const tone = TONE_STYLE[slot.tone] || TONE_STYLE.gold;
              const isOver = dragOverSlotId === slot.id;
              const isSelected = activeSlotId === slot.id;
              const isBursting = burstSlotId === slot.id;
              const defaultThought = rec ? getRecordThought(rec) : '';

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
                  className={`relative rounded-2xl border-2 p-3.5 transition-all cursor-pointer bg-white ${
                    isOver || isSelected ? 'scale-[1.01] shadow-md' : ''
                  }`}
                  style={{
                    borderColor: isOver || isSelected ? tone.ring : tone.border,
                    borderStyle: rec ? 'solid' : 'dashed',
                  }}
                >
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
                        onChange((prev) => prev.filter((a) => a.id !== slot.id));
                        if (activeSlotId === slot.id) setActiveSlotId(null);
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
                        {photo ? (
                          <img
                            src={photo}
                            alt={rec.title}
                            className="w-11 h-14 rounded-lg object-cover shrink-0 border border-slate-100 shadow-sm"
                          />
                        ) : (
                          <div
                            className="w-11 h-14 rounded-lg flex items-center justify-center shrink-0"
                            style={{ backgroundColor: meta.tint, color: meta.accent }}
                          >
                            <Trophy size={16} />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-black text-slate-800 truncate">{rec.title}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {getRecordSubtitle(rec, scope)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onChange((prev) =>
                              prev.map((a) => (a.id === slot.id ? { ...a, recordId: undefined } : a)),
                            )
                          }
                          className="p-1.5 text-slate-300 hover:text-rose-500 rounded-lg hover:bg-slate-50 transition-colors shrink-0"
                          title="移出获奖作品（保留奖项）"
                        >
                          <X size={14} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={slot.blurb || ''}
                          onChange={(e) =>
                            onChange((prev) =>
                              prev.map((a) => (a.id === slot.id ? { ...a, blurb: e.target.value } : a)),
                            )
                          }
                          placeholder="写一句颁奖词（选填）"
                          className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-50/70 border border-slate-200/80 text-xs text-slate-700 focus:outline-none focus:border-slate-400"
                        />
                        {defaultThought && !slot.blurb && (
                          <button
                            type="button"
                            onClick={() =>
                              onChange((prev) =>
                                prev.map((a) =>
                                  a.id === slot.id ? { ...a, blurb: defaultThought.slice(0, 60) } : a,
                                ),
                              )
                            }
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-[10.5px] font-bold text-slate-500 hover:text-slate-700"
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
                      <span className="hidden sm:inline">拖入下方记录卡片，或点击此处选中后点击记录颁奖</span>
                      <span className="sm:hidden">点击此处选中，再点击下方记录颁奖</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Candidate Pool */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-500">
              <span>
                候选记录池（{records.length} 条 ·{' '}
                <span className="hidden sm:inline">拖拽或点击颁奖</span>
                <span className="sm:hidden">点击记录直接颁奖</span>）
              </span>
              {activeSlotId && (
                <span className="animate-pulse" style={{ color: meta.accent }}>
                  点选任意记录直接颁奖 →
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {records.map((r) => {
                const photo = getRecordPhoto(r);
                const awarded = awards.some((a) => a.recordId === r.id);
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
                        const firstEmpty = awards.find((a) => !a.recordId);
                        if (firstEmpty) assignRecordToSlot(firstEmpty.id, r.id);
                      }
                    }}
                    className={`group relative rounded-xl border p-2 bg-white transition-all cursor-grab active:cursor-grabbing select-none flex flex-col gap-1.5 ${
                      activeSlotId
                        ? 'border-amber-300 hover:border-amber-500 hover:shadow-md hover:-translate-y-0.5 cursor-pointer'
                        : 'border-slate-200/80 hover:border-slate-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full rounded-lg overflow-hidden bg-slate-100">
                      {photo ? (
                        <img
                          src={photo}
                          alt={r.title}
                          draggable={false}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center text-[11px] font-bold text-slate-600 p-1.5 text-center break-words"
                          style={{ backgroundColor: `${meta.tint}88` }}
                        >
                          {r.title}
                        </div>
                      )}
                      {awarded && (
                        <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-amber-400 text-white text-[10px] flex items-center justify-center shadow">
                          <Trophy size={11} />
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

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between shrink-0">
          <span className="text-[11px] font-semibold text-slate-400">
            已颁出 {awards.filter((a) => a.recordId).length} 个奖项 · 自动云端同步并印入导出海报
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-white text-xs font-extrabold shadow-sm hover:brightness-105 transition-all"
            style={{ backgroundColor: meta.accent }}
          >
            完成颁奖
          </button>
        </div>
      </div>
    </div>
  );
}
