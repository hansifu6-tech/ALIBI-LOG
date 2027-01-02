import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Users, Utensils, Sticker, Theater, Palmtree, Stamp, Glasses } from 'lucide-react';
import { CalendarDayStamp, DayStampModal } from './RecordDecor';
import { useCalendarData } from '../hooks/useCalendarData';
import { supabase } from '../supabase';
import type { CalendarRecord, RecordTag, EventRecord, DailyRecord, TravelMetadata } from '../types';

interface CalendarProps {
  spaceId?: string;
  onOpenModal: (date: Date | null, recordToEdit?: {record: CalendarRecord, dateStr: string}) => void;
  records: CalendarRecord[];
  tags: RecordTag[];
  onUpdateRecord: (record: CalendarRecord) => void;
  hideAllSpecialEvents: boolean;
  showRainbowBorder: boolean;
  isHabitMode: boolean;
  fortuneIcons?: Record<string, string>;
  onOpenFortune?: (dateStr: string) => void;
}

// --- Sub-components (Memoized) ---

interface HabitSquareProps {
  record: DailyRecord;
  dateStr: string;
  onUpdate: (record: CalendarRecord) => void;
}

const HabitSquare = memo(({ record, dateStr, onUpdate }: HabitSquareProps) => {
  const isCompleted = (record.completedDates || []).includes(dateStr);
  const firstChar = record.content?.charAt(0) || '?';

  return (
    <div
      title={record.content}
      onClick={(e) => {
        e.stopPropagation();
        onUpdate({
          ...record,
          completedDates: isCompleted
            ? (record.completedDates || []).filter(d => d !== dateStr)
            : [...(record.completedDates || []), dateStr]
        });
      }}
      className={`w-5 h-5 md:aspect-square md:w-full md:h-auto rounded-sm md:rounded-md transition-all duration-200 shrink-0 flex items-center justify-center text-[11px] md:text-sm font-bold select-none active:scale-90 hover:scale-110
        ${isCompleted
          ? 'border-[1.5px] border-transparent'
          : 'bg-[var(--habit-unchecked-bg)] border-[1.5px] border-dashed border-gray-300 text-[var(--habit-unchecked-text)] '}
      `}
      style={isCompleted ? { 
        backgroundColor: record.color?.bg, 
        color: record.color?.text,
        boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.1)' 
      } : {}}
    >
      {firstChar}
    </div>
  );
});

const MobileHabitSquare = memo(({ record, dateStr, onUpdate }: HabitSquareProps) => {
  const isCompleted = (record.completedDates || []).includes(dateStr);
  const firstChar = record.content?.charAt(0) || '?';

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onUpdate({
          ...record,
          completedDates: isCompleted
            ? (record.completedDates || []).filter(d => d !== dateStr)
            : [...(record.completedDates || []), dateStr]
        });
      }}
      className={`w-[38px] h-[38px] rounded-lg flex items-center justify-center text-xs font-bold transition-all
        ${isCompleted
          ? 'border border-transparent'
          : 'bg-[var(--habit-unchecked-bg)] text-[var(--habit-unchecked-text)] border border-dashed border-gray-200 '}`}
      style={isCompleted ? { 
        backgroundColor: record.color?.bg, 
        color: record.color?.text,
        boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.05)'
      } : {}}
    >
      {firstChar}
    </div>
  );
});

interface TravelCoverageInfo {
  recordId: string;
  color: string;
  isStart: boolean;
  isEnd: boolean;
  isRowStart: boolean;
  isRowEnd: boolean;
}

interface DayCellProps {
  date: Date;
  dateStr: string;
  isToday: boolean;
  dailyRecords: DailyRecord[];
  dayEvents: EventRecord[];
  showRainbowBorder: boolean;
  isHabitMode: boolean;
  travelColor?: string;
  travelIsFirst?: boolean;
  travelIsLast?: boolean;
  dayStamp?: string;
  fortuneIcon?: string;
  onOpenFortune?: (dateStr: string) => void;
  onOpenStamp: (dateStr: string) => void;
  onOpenModal: (date: Date | null, recordToEdit?: { record: CalendarRecord, dateStr: string }) => void;
  onUpdateRecord: (record: CalendarRecord) => void;
  getRecordTagsString: (record: EventRecord) => string;
  getCategoryIcon: (parentTag: string, customColor?: string) => React.ReactNode;
}

const DesktopDayCell = memo(({ 
  date, 
  dateStr, 
  isToday, 
  dailyRecords, 
  dayEvents, 
  showRainbowBorder, 
  isHabitMode,
  dayStamp,
  fortuneIcon,
  onOpenFortune,
  onOpenStamp,
  onOpenModal, 
  onUpdateRecord,
  getRecordTagsString,
  getCategoryIcon
}: DayCellProps) => {
  const totalHabits = dailyRecords.length;
  const completedHabits = dailyRecords.filter(r => (r.completedDates || []).includes(dateStr)).length;
  const progress = (totalHabits > 0 && isHabitMode) ? Math.round((completedHabits / totalHabits) * 100) : 0;
  const isCompletedAll = isHabitMode && totalHabits > 0 && progress === 100;

  return (
    <div
      onClick={() => onOpenModal(date)}
      style={{ 
        '--rainbow-progress': `${progress}%`,
        backdropFilter: 'blur(8px)',
        boxShadow: isToday ? 'inset 0 0 0 var(--today-border-width) var(--today-border)' : (progress > 0 ? 'var(--cell-glow)' : 'none'),
        height: 'auto !important',
        minHeight: '0 !important',
        aspectRatio: '1/1',
        overflow: 'visible !important'
      } as React.CSSProperties}
      className={`group relative rounded-xl flex flex-col transition-all duration-200 ease-out cursor-pointer
        pb-3
        ${progress > 0 && showRainbowBorder
          ? 'rainbow-card border-transparent p-1' 
          : 'border border-[var(--cell-border)]'}
        ${isCompletedAll && showRainbowBorder ? 'rainbow-card-complete' : ''}
        ${isToday ? 'bg-indigo-50/40' : (progress === 0 || !isHabitMode ? 'bg-[var(--cell-bg)] hover:bg-white/10' : 'bg-[var(--cell-bg)]')}
        hover:scale-105 hover:z-20 hover:shadow-lg active:scale-95 hover:ring-2 ring-blue-400 ring-offset-2 `}
    >
      <CalendarDayStamp stampId={dayStamp} size={68} />
      <div className="flex justify-between items-start w-full px-1 md:px-1.5 pt-1.5 md:pt-2 mb-0.5 md:mb-1 shrink-0 z-10">
        <div className="flex items-center gap-1">
          <span className="text-[11px] md:text-lg font-bold leading-none"
                style={{ color: isToday ? 'var(--today-weekday-text)' : 'var(--cell-text)' }}>
            {date.getDate()}
          </span>
          {fortuneIcon && onOpenFortune && (
            <button
              type="button"
              title="查看当日运势签"
              aria-label="查看当日运势签"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFortune(dateStr);
              }}
              className="w-4 h-4 md:w-[18px] md:h-[18px] rounded-full overflow-hidden shrink-0 transition-transform hover:scale-115 active:scale-95 focus:outline-none"
            >
              <img src={fortuneIcon} alt="" className="w-full h-full object-contain" />
            </button>
          )}
        </div>
        <button
          type="button"
          title={dayStamp ? '更换或清除今日印章' : '给这一天盖个章'}
          aria-label="每日印章"
          onClick={(e) => {
            e.stopPropagation();
            onOpenStamp(dateStr);
          }}
          className={`p-1 rounded-md opacity-0 group-hover:opacity-100 transition-all ${
            dayStamp
              ? 'text-indigo-500 hover:bg-indigo-50'
              : 'text-slate-300 hover:text-indigo-500 hover:bg-indigo-50'
          }`}
        >
          <Stamp size={13} />
        </button>
      </div>

      <div className="habit-container relative z-10 flex flex-wrap md:grid md:grid-cols-4 gap-0.5 md:gap-1 p-0.5 md:p-1 w-full shrink-0 content-start">
        {isHabitMode && dailyRecords.map(record => (
          <HabitSquare
            key={`habit-${record.id}`}
            record={record}
            dateStr={dateStr}
            onUpdate={onUpdateRecord}
          />
        ))}
      </div>

      {dailyRecords.length > 0 && dayEvents.length > 0 && (
        <div className="w-[85%] mx-auto border-t border-gray-100  my-2" />
      )}

      <div className="event-container relative z-10 flex flex-col gap-2 p-0.5 md:p-1">
        {dayEvents.map(record => (
          <div
            key={`special-${record.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onOpenModal(date, { record, dateStr });
            }}
            className="text-[9px] md:text-xs px-1.5 py-1 rounded shadow-sm text-left font-medium w-full hover:brightness-95 transition-all break-words flex items-center gap-1.5"
            style={{ backgroundColor: record.color?.bg, color: record.color?.text }}
          >
            {getCategoryIcon(record.parent_tag || "", record.color?.text || record.color?.bg)}
            {(record.isJoint??record.id.startsWith("shared:")) && <Users size={13} className="shrink-0" aria-label="共同记录"/>}
            <span className="truncate">{record.title || getRecordTagsString(record)}</span>
          </div>
        ))}
      </div>
    </div>
  );
});

const MobileDayCell = memo(({ 
  date, 
  dateStr, 
  isToday, 
  dailyRecords, 
  dayEvents, 
  showRainbowBorder, 
  isHabitMode,
  travelColor,
  travelIsFirst = true,
  travelIsLast = true,
  dayStamp,
  fortuneIcon,
  onOpenFortune,
  onOpenStamp,
  onOpenModal, 
  onUpdateRecord,
  getRecordTagsString,
  getCategoryIcon
}: DayCellProps) => {
  const totalHabits = dailyRecords.length;
  const completedHabits = dailyRecords.filter(r => (r.completedDates || []).includes(dateStr)).length;
  const progress = (totalHabits > 0 && isHabitMode) ? Math.round((completedHabits / totalHabits) * 100) : 0;
  const isCompletedAll = isHabitMode && totalHabits > 0 && progress === 100;
  const shortWeekday = date.toLocaleDateString('en-US', { weekday: 'short' });

  return (
    <div className="relative">
      {/* Travel left-side color indicator — extends into gap for continuity */}
      {travelColor && (
        <div
          className="absolute left-0 w-[4px] z-10 travel-dashed-frame"
          style={{
            backgroundColor: travelColor,
            top: travelIsFirst ? '4px' : '-10px',
            bottom: travelIsLast ? '4px' : '-10px',
            borderRadius: `${travelIsFirst ? '4px' : '0'} ${travelIsFirst ? '4px' : '0'} ${travelIsLast ? '4px' : '0'} ${travelIsLast ? '4px' : '0'}`,
          }}
        />
      )}
      <div 
        onClick={() => onOpenModal(date)}
        style={{ 
          '--rainbow-progress': `${progress}%`,
          backdropFilter: 'blur(8px)',
          boxShadow: isToday ? 'inset 0 0 0 var(--today-border-width) var(--today-border)' : (progress > 0 ? 'var(--cell-glow)' : 'none')
        } as React.CSSProperties}
        className={`relative flex w-full min-h-[112px] rounded-xl shadow-sm bg-[var(--cell-bg)] active:scale-[0.98] transition-all duration-200 
          ${progress > 0 && showRainbowBorder 
            ? 'rainbow-card border-transparent p-1' 
            : 'border border-[var(--cell-border)]'} 
          ${isCompletedAll && showRainbowBorder ? 'rainbow-card-complete' : ''}
        `}
      >
      <div
        role="button"
        tabIndex={0}
        title={dayStamp ? '点击更换或清除今日印章' : '点击给这一天盖个章'}
        onClick={(e) => {
          e.stopPropagation();
          onOpenStamp(dateStr);
        }}
        className={`w-16 shrink-0 flex flex-col items-center justify-center border-r border-[var(--cell-border)] cursor-pointer active:bg-indigo-50/70 transition-colors ${isToday ? 'bg-indigo-50/60' : 'bg-[var(--cell-bg)]'}`}
      >
        <span className="text-2xl font-black leading-none tracking-tight"
              style={{ color: isToday ? 'var(--today-weekday-text)' : 'var(--cell-text)' }}>
          {date.getDate()}
        </span>
        <span className={`text-[10px] font-bold mt-1 uppercase tracking-widest`}
              style={isToday ? { color: 'var(--today-weekday-text)' } : { color: 'var(--weekday-text)' }}>
          {shortWeekday}
        </span>
        {fortuneIcon && onOpenFortune && (
          <button
            type="button"
            title="查看当日运势签"
            aria-label="查看当日运势签"
            onClick={(e) => {
              e.stopPropagation();
              onOpenFortune(dateStr);
            }}
            className="mt-1.5 w-[18px] h-[18px] rounded-full overflow-hidden shrink-0 transition-transform active:scale-90 focus:outline-none"
          >
            <img src={fortuneIcon} alt="" className="w-full h-full object-contain" />
          </button>
        )}
      </div>

      <div className="relative flex-1 flex flex-col min-w-0 bg-[var(--cell-bg)] overflow-hidden rounded-r-xl">
        <CalendarDayStamp stampId={dayStamp} size={72} />
        <div className={`relative z-10 px-2.5 py-1.5 flex-1 flex flex-wrap gap-1 items-center content-center
          ${(isHabitMode && dailyRecords.length > 0 && dayEvents.length > 0) ? 'border-b border-[var(--cell-border)]' : ''}`}>
          {isHabitMode && dailyRecords.map(record => (
            <MobileHabitSquare
              key={`mobile-habit-${record.id}`}
              record={record}
              dateStr={dateStr}
              onUpdate={onUpdateRecord}
            />
          ))}

        </div>

        {dayEvents.length > 0 && (
          <div className="relative z-10 px-2.5 py-1.5 flex flex-col gap-2 justify-center">
            {dayEvents.map(record => (
              <div
                key={`mobile-special-${record.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenModal(date, { record, dateStr });
                }}
                className="min-h-[38px] flex items-center px-3 py-2 rounded-lg shadow-sm font-bold text-left tracking-tight text-[10px] break-words gap-2"
                style={{ backgroundColor: record.color?.bg, color: record.color?.text }}
              >
                {getCategoryIcon(record.parent_tag || "", record.color?.text || record.color?.bg)}
                {(record.isJoint??record.id.startsWith("shared:")) && <Users size={13} className="shrink-0" aria-label="共同记录"/>}
            <span className="flex-1">{record.title || getRecordTagsString(record)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  );
});

function CalendarInner({ 
  onOpenModal, 
  records, 
  tags: _tags, 
  onUpdateRecord,
  hideAllSpecialEvents,
  showRainbowBorder,
  isHabitMode,
  spaceId = 'personal',
  fortuneIcons,
  onOpenFortune,
}: CalendarProps) {
  const { currentMonth, weeks, setCurrentMonth, prevMonth, nextMonth } = useCalendarData();

  const stampStorageKey = `alibi.calendarDayStamps.${spaceId}`;
  const stampMigratedKey = `alibi.calendarDayStamps.migrated.${spaceId}`;
  const loadDayStamps = useCallback((key: string, sid: string): Record<string, string> => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
      if (sid === 'personal') {
        const legacy = localStorage.getItem('alibi.calendarDayStamps');
        if (legacy) return JSON.parse(legacy);
      }
      return {};
    } catch {
      return {};
    }
  }, []);

  const [dayStamps, setDayStamps] = useState<Record<string, string>>(() =>
    loadDayStamps(stampStorageKey, spaceId),
  );
  const [stampDate, setStampDate] = useState<string | null>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => currentMonth.getFullYear());
  const monthPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!monthPickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(e.target as Node)) {
        setMonthPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMonthPickerOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [monthPickerOpen]);

  const openMonthPicker = () => {
    setPickerYear(currentMonth.getFullYear());
    setMonthPickerOpen((v) => !v);
  };

  useEffect(() => {
    const localStamps = loadDayStamps(stampStorageKey, spaceId);
    setDayStamps(localStamps);
    setStampDate(null);

    let cancelled = false;
    const rpcSpace = spaceId === 'personal' ? null : spaceId;

    (async () => {
      try {
        const alreadyMigrated = localStorage.getItem(stampMigratedKey) === '1';
        const hasLocal = Object.keys(localStamps).length > 0;
        const { data, error } = !alreadyMigrated && hasLocal
          ? await supabase.rpc('alibi_calendar_stamps', {
              action: 'merge',
              payload: { space: rpcSpace, stamps: localStamps },
            })
          : await supabase.rpc('alibi_calendar_stamps', {
              action: 'list',
              payload: { space: rpcSpace },
            });

        if (cancelled || error || !data?.stamps) return;
        const cloudStamps = data.stamps as Record<string, string>;
        setDayStamps(cloudStamps);
        try {
          localStorage.setItem(stampStorageKey, JSON.stringify(cloudStamps));
          localStorage.setItem(stampMigratedKey, '1');
        } catch {}
      } catch {
        // Fallback silently to localStorage cache if offline or SQL not yet applied
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [stampStorageKey, stampMigratedKey, spaceId, loadDayStamps]);

  const handleSelectDayStamp = useCallback((dateStr: string, stampId?: string) => {
    setDayStamps((prev) => {
      const next = { ...prev };
      if (stampId) next[dateStr] = stampId;
      else delete next[dateStr];
      try {
        localStorage.setItem(stampStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });

    const rpcSpace = spaceId === 'personal' ? null : spaceId;
    supabase
      .rpc('alibi_calendar_stamps', {
        action: 'set',
        payload: { space: rpcSpace, date: dateStr, stamp: stampId ?? null },
      })
      .then(({ data, error }) => {
        if (error) {
          console.warn('[Calendar] Failed to sync day stamp:', error.message);
          return;
        }
        if (data?.stamps) {
          try {
            localStorage.setItem(stampStorageKey, JSON.stringify(data.stamps));
            localStorage.setItem(stampMigratedKey, '1');
          } catch {}
        }
      });
  }, [stampStorageKey, stampMigratedKey, spaceId]);

  if (!weeks || weeks.length === 0) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50  font-sans">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }
  // ── Pre-built indexes: O(N) once instead of O(42×N) per month ──
  const recordIndexes = useMemo(() => {
    const allRecords = records || [];
    // Index special (non-travel) records by dateStr
    const specialByDate = new Map<string, EventRecord[]>();
    // Collect daily records separately (typically few)
    const dailyRecords: DailyRecord[] = [];
    // Collect travel records separately
    const travelRecords: EventRecord[] = [];

    for (const r of allRecords) {
      if (!r) continue;
      if (r.type === 'daily') {
        dailyRecords.push(r as DailyRecord);
      } else if (r.type === 'special') {
        const ev = r as EventRecord;
        if (ev.parent_tag === '旅行模式') {
          travelRecords.push(ev);
        } else {
          const ds = ev.dateStr;
          if (ds) {
            const arr = specialByDate.get(ds);
            if (arr) arr.push(ev);
            else specialByDate.set(ds, [ev]);
          }
        }
      }
    }
    // Sort daily records once
    dailyRecords.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    return { specialByDate, dailyRecords, travelRecords };
  }, [records]);

  // --- Travel coverage: compute which dates are covered by travel records ---
  const travelCoverageMap = useMemo(() => {
    const map = new Map<string, TravelCoverageInfo>();
    // Collect all visible dates in current month grid
    const gridDatesList: string[] = [];
    (weeks || []).flat().forEach(cell => {
      if (!cell || !cell.date) return;
      const ds = `${cell.date.getFullYear()}-${String(cell.date.getMonth() + 1).padStart(2, '0')}-${String(cell.date.getDate()).padStart(2, '0')}`;
      gridDatesList.push(ds);
    });
    if (gridDatesList.length === 0) return map;

    const gridFirst = gridDatesList[0];
    const gridLast = gridDatesList[gridDatesList.length - 1];

    // Filter travel records that overlap with grid (already pre-separated)
    const travelEvents = recordIndexes.travelRecords.filter(ev => {
      const extra = ev.extra_data as TravelMetadata | undefined;
      if (!extra?.startDate || !extra?.endDate) return false;
      return extra.startDate <= gridLast && extra.endDate >= gridFirst;
    });

    for (const ev of travelEvents) {
      const extra = ev.extra_data as TravelMetadata;
      const color = ev.color?.bg || '#10b981';
      for (let i = 0; i < gridDatesList.length; i++) {
        const ds = gridDatesList[i];
        if (ds >= extra.startDate && ds <= extra.endDate) {
          const dayOfWeek = new Date(ds + 'T12:00:00').getDay();
          map.set(ds, {
            recordId: ev.id,
            color,
            isStart: ds === extra.startDate,
            isEnd: ds === extra.endDate,
            isRowStart: dayOfWeek === 0,
            isRowEnd: dayOfWeek === 6,
          });
        }
      }
    }
    return map;
  }, [recordIndexes, weeks]);

  const processedDays = useMemo(() => {
    const map = new Map<string, { daily: DailyRecord[], special: EventRecord[] }>();
    const { specialByDate, dailyRecords } = recordIndexes;

    (weeks || []).flat().forEach(cell => {
      if (!cell || !cell.date) return;
      const dateStr = `${cell.date.getFullYear()}-${String(cell.date.getMonth() + 1).padStart(2, '0')}-${String(cell.date.getDate()).padStart(2, '0')}`;
      const dayOfWeek = cell.date.getDay();

      // O(D) where D = number of daily/habit records (typically <20)
      const daily = dailyRecords.filter(r => {
        const isWithinRange = (!r.startDate || dateStr >= r.startDate) && (!r.endDate || dateStr <= r.endDate);
        if (!isWithinRange) return false;
        return (!r.repeatDays || r.repeatDays.includes(dayOfWeek)) || (r.completedDates || []).includes(dateStr);
      });

      // O(1) hash lookup instead of O(N) filter
      const special = hideAllSpecialEvents ? [] : (specialByDate.get(dateStr) || []);

      map.set(dateStr, { daily, special });
    });
    return map;
  }, [recordIndexes, weeks, hideAllSpecialEvents]);

  const getCategoryIcon = (parentTag: string, customColor?: string) => {
    switch (parentTag) {
      case '演出模式':
        return <Theater size={14} strokeWidth={2} className="shrink-0 opacity-80" style={{ color: customColor }} />;
      case '普通模式':
        return <Sticker size={14} strokeWidth={2} className="shrink-0 opacity-80" style={{ color: customColor }} />;
      case '美食模式':
        return <Utensils size={14} strokeWidth={2} className="shrink-0 opacity-80" style={{ color: customColor || '#ffa500' }} />;
      case '旅行模式':
        return <Palmtree size={14} strokeWidth={2} className="shrink-0 opacity-80" style={{ color: customColor || '#10b981' }} />;
      case '书影音模式':
        return <Glasses size={14} strokeWidth={2} className="shrink-0 opacity-80" style={{ color: customColor || '#f43f5e' }} />;
      default:
        return <Sticker size={14} strokeWidth={2} className="shrink-0 opacity-80" style={{ color: customColor }} />;
    }
  };

  const stableGetTagsString = useCallback((record: EventRecord) => {
    if (!record || !record.tag_names || record.tag_names.length === 0) return '未命名事件';
    // Phase 163: Filter out parent tag from string
    const filtered = record.tag_names.filter(n => n !== record.parent_tag);
    if (filtered.length === 0) return '记录';
    return filtered.join(', ');
  }, []);

  return (
    <div className="relative w-full min-h-screen flex flex-col bg-[var(--bg-color)] text-[var(--text-color)] font-sans transition-colors duration-300">
      

      <div className="fixed md:relative top-[58px] md:top-0 left-0 right-0 z-40 shrink-0 flex items-center justify-center gap-3 sm:gap-6 bg-[var(--bg-color)] md:bg-[var(--bg-color)]/80 backdrop-blur-xl border-b border-gray-200/50  px-4 sm:px-6 py-1.5 sm:py-3 shadow-sm min-h-[46px] sm:min-h-[60px] transition-colors duration-300">
        <button 
          onClick={prevMonth}
          className="p-1 sm:p-2 rounded-full hover:bg-gray-100  transition-colors text-gray-600 "
        >
          <ChevronLeft size={18} className="sm:w-6 sm:h-6" />
        </button>
        
        <div ref={monthPickerRef} className="relative">
          <button
            type="button"
            onClick={openMonthPicker}
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-xl hover:bg-gray-100 text-base sm:text-2xl font-bold tracking-wider text-gray-800 cursor-pointer outline-none transition-all"
          >
            <span>{currentMonth.getFullYear()}年</span>
            <span>{currentMonth.getMonth() + 1}月</span>
          </button>

          {monthPickerOpen && (
            <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-50 w-[280px] rounded-2xl bg-white border border-slate-200/80 shadow-xl shadow-slate-900/10 p-3.5 animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPickerYear((y) => y - 1)}
                      className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
                      aria-label="上一年"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="min-w-[64px] text-center text-sm font-black text-slate-800 tabular-nums">
                      {pickerYear}年
                    </span>
                    <button
                      type="button"
                      onClick={() => setPickerYear((y) => y + 1)}
                      className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
                      aria-label="下一年"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                      setMonthPickerOpen(false);
                    }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-colors"
                  >
                    回到本月
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {Array.from({ length: 12 }, (_, m) => {
                    const isSelected =
                      pickerYear === currentMonth.getFullYear() && m === currentMonth.getMonth();
                    const now = new Date();
                    const isCurrentRealMonth =
                      pickerYear === now.getFullYear() && m === now.getMonth();
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setCurrentMonth(new Date(pickerYear, m, 1));
                          setMonthPickerOpen(false);
                        }}
                        className={`py-2 rounded-xl text-xs font-bold transition-all ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/30'
                            : isCurrentRealMonth
                              ? 'bg-indigo-50/70 text-indigo-600 ring-1 ring-indigo-200 hover:bg-indigo-100/70'
                              : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {m + 1}月
                      </button>
                    );
                  })}
                </div>
              </div>
          )}
        </div>

        <button 
          onClick={nextMonth}
          className="p-1 sm:p-2 rounded-full hover:bg-gray-100  transition-colors text-gray-600 "
        >
          <ChevronRight size={18} className="sm:w-6 sm:h-6" />
        </button>
      </div>

      {/* Grid Scroll Area */}
      <div className="flex flex-col w-full md:max-w-5xl mx-auto items-center px-1 sm:px-6">
        
        {/* Mobile Sticky Spacer */}
        <div className="h-[48px] md:hidden shrink-0" />

        {/* Weekdays Header */}
        <div className="hidden md:flex shrink-0 w-full py-3 z-30">
          <div className="grid grid-cols-7 gap-0.5 md:gap-2 w-full">
            {['周日', '周一', '周二', '周三', '周四', '周五', '周六'].map(d => (
              <div key={d} className="text-center text-xs md:text-base font-bold tracking-widest" style={{ color: 'var(--grid-weekday-text)' }}>
                {d}
              </div>
            ))}
          </div>
        </div>

        {/* Desktop Grid Area */}
        <div className="hidden md:flex w-full pb-10 flex-col gap-0.5 md:gap-2">
          {(weeks || []).map((week, wIdx) => {
            // Compute travel strips for this row
            type Strip = { colStart: number; colEnd: number; color: string; recordId: string; isStart: boolean; isEnd: boolean };
            const strips: Strip[] = [];
            let cur: Strip | null = null;

            (week || []).forEach((cell, colIdx) => {
              const ds = (cell && cell.date)
                ? `${cell.date.getFullYear()}-${String(cell.date.getMonth() + 1).padStart(2, '0')}-${String(cell.date.getDate()).padStart(2, '0')}`
                : null;
              const cov = ds ? travelCoverageMap.get(ds) : undefined;
              if (cov) {
                if (!cur || cur.recordId !== cov.recordId) {
                  // Different record = always start a new strip
                  if (cur) strips.push(cur);
                  cur = { colStart: colIdx, colEnd: colIdx, color: cov.color, recordId: cov.recordId, isStart: cov.isStart, isEnd: cov.isEnd };
                } else {
                  cur.colEnd = colIdx;
                  if (cov.isEnd) cur.isEnd = true;
                }
              } else {
                if (cur) { strips.push(cur); cur = null; }
              }
            });
            if (cur) strips.push(cur);

            return (
              <div key={wIdx} className="relative grid grid-cols-7 gap-0.5 md:gap-2 justify-items-stretch items-stretch">
                {/* Travel dashed border outlines — wraps around covered cells */}
                {strips.map((strip, sIdx) => {
                  const leftPct = (strip.colStart / 7) * 100;
                  const widthPct = ((strip.colEnd - strip.colStart + 1) / 7) * 100;
                  const borderRadius = `${strip.isStart ? '14px' : '4px'} ${strip.isEnd ? '14px' : '4px'} ${strip.isEnd ? '14px' : '4px'} ${strip.isStart ? '14px' : '4px'}`;
                  return (
                    <div
                      key={`strip-${sIdx}`}
                      className="absolute pointer-events-none travel-dashed-frame"
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        top: '-1px',
                        bottom: '-1px',
                        border: `2px dashed ${strip.color}`,
                        borderRadius,
                        zIndex: 10,
                      }}
                    />
                  );
                })}
                {(week || []).map((cell, cIdx) => {
                  if (!cell || !cell.date) {
                    return <div key={cIdx} className="bg-transparent rounded-xl" />;
                  }
                  const dateStr = `${cell.date.getFullYear()}-${String(cell.date.getMonth() + 1).padStart(2, '0')}-${String(cell.date.getDate()).padStart(2, '0')}`;
                  const dayData = processedDays.get(dateStr) || { daily: [], special: [] };
                  return (
                    <DesktopDayCell
                      key={cIdx}
                      date={cell.date}
                      dateStr={dateStr}
                      isToday={cell.isToday}
                      dailyRecords={dayData.daily}
                      dayEvents={dayData.special}
                      showRainbowBorder={showRainbowBorder}
                      isHabitMode={isHabitMode}
                      dayStamp={dayStamps[dateStr]}
                      fortuneIcon={fortuneIcons?.[dateStr]}
                      onOpenFortune={onOpenFortune}
                      onOpenStamp={setStampDate}
                      onOpenModal={onOpenModal}
                      onUpdateRecord={onUpdateRecord}
                      getRecordTagsString={stableGetTagsString}
                      getCategoryIcon={getCategoryIcon}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Mobile View 鈥?Vertical Flow Cards */}
        <div className="md:hidden flex flex-col w-full pb-20 gap-2 pt-2">
          {(() => {
            const mobileCells = (weeks || []).flat().filter(c => c && c.date);
            return mobileCells.map((cell, cIdx) => {
              if (!cell || !cell.date) return null;
              const dateStr = `${cell.date.getFullYear()}-${String(cell.date.getMonth() + 1).padStart(2, '0')}-${String(cell.date.getDate()).padStart(2, '0')}`;
              const dayData = processedDays.get(dateStr) || { daily: [], special: [] };
              const travelCov = travelCoverageMap.get(dateStr);

              // Determine if prev/next cells share the same travel record
              let travelIsFirst = true;
              let travelIsLast = true;
              if (travelCov) {
                if (cIdx > 0) {
                  const prevCell = mobileCells[cIdx - 1];
                  if (prevCell?.date) {
                    const prevDs = `${prevCell.date.getFullYear()}-${String(prevCell.date.getMonth() + 1).padStart(2, '0')}-${String(prevCell.date.getDate()).padStart(2, '0')}`;
                    const prevCov = travelCoverageMap.get(prevDs);
                    if (prevCov && prevCov.recordId === travelCov.recordId) travelIsFirst = false;
                  }
                }
                if (cIdx < mobileCells.length - 1) {
                  const nextCell = mobileCells[cIdx + 1];
                  if (nextCell?.date) {
                    const nextDs = `${nextCell.date.getFullYear()}-${String(nextCell.date.getMonth() + 1).padStart(2, '0')}-${String(nextCell.date.getDate()).padStart(2, '0')}`;
                    const nextCov = travelCoverageMap.get(nextDs);
                    if (nextCov && nextCov.recordId === travelCov.recordId) travelIsLast = false;
                  }
                }
              }

              return (
                <MobileDayCell
                  key={`mobile-${cIdx}`}
                  date={cell.date}
                  dateStr={dateStr}
                  isToday={cell.isToday}
                  dailyRecords={dayData.daily}
                  dayEvents={dayData.special}
                  showRainbowBorder={showRainbowBorder}
                  isHabitMode={isHabitMode}
                  travelColor={travelCov?.color}
                  travelIsFirst={travelIsFirst}
                  travelIsLast={travelIsLast}
                  dayStamp={dayStamps[dateStr]}
                  fortuneIcon={fortuneIcons?.[dateStr]}
                  onOpenFortune={onOpenFortune}
                  onOpenStamp={setStampDate}
                  onOpenModal={onOpenModal}
                  onUpdateRecord={onUpdateRecord}
                  getRecordTagsString={stableGetTagsString}
                  getCategoryIcon={getCategoryIcon}
                />
              );
            });
          })()}
        </div>
      </div>
      {stampDate && (
        <DayStampModal
          dateStr={stampDate}
          value={dayStamps[stampDate]}
          onSelect={(id) => handleSelectDayStamp(stampDate, id)}
          onClose={() => setStampDate(null)}
        />
      )}
    </div>
  );
}

export const Calendar = memo(CalendarInner);
