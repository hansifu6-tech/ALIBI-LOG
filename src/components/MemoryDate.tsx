import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export function MemoryDate({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: string;
  max: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [year, month, day] = (value || max).split('-').map(Number);
  const [viewYear, setViewYear] = useState(year || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(month || new Date().getMonth() + 1);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setViewYear(year || new Date().getFullYear());
      setViewMonth(month || new Date().getMonth() + 1);
    }
  }, [open, year, month]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const maxYear = Number(max.slice(0, 4));
  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
  const firstDow = new Date(viewYear, viewMonth - 1, 1).getDay();

  const shiftMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    if (y > maxYear) return;
    setViewYear(y);
    setViewMonth(m);
  };

  const selectDay = (d: number) => {
    const next = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (next > max) return;
    onChange(next);
    setOpen(false);
  };

  const displayStr = `${year}年${String(month).padStart(2, '0')}月${String(day).padStart(2, '0')}日`;

  return (
    <div ref={wrapRef} className="memory-date-field relative inline-flex items-center gap-2">
      <span className="text-xs font-bold text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 border text-xs font-bold text-slate-700 transition-colors"
        style={{
          borderColor: open ? 'var(--space, #2563eb)' : '#e2e8f0',
        }}
      >
        <CalendarDays size={13} style={{ color: 'var(--space, #2563eb)' }} />
        <span>{displayStr}</span>
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2 z-[60] w-[300px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-slate-200/90 shadow-xl p-3.5 animate-in fade-in zoom-in-95 duration-150 ${
            label === '结束' ? 'right-0 sm:right-auto sm:left-0' : 'left-0'
          }`}
        >
          {/* Month / Year nav */}
          <div className="flex items-center justify-between gap-1 mb-3">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              aria-label="上个月"
            >
              <ChevronLeft size={17} />
            </button>
            <div className="flex items-center gap-2 text-sm font-black text-slate-800">
              <button
                type="button"
                onClick={() => setViewYear((y) => Math.max(1970, y - 1))}
                className="px-2 py-1 rounded-lg hover:bg-slate-100 text-slate-400 text-base leading-none"
                title="上一年"
              >
                «
              </button>
              <span>
                {viewYear} 年 {viewMonth} 月
              </span>
              <button
                type="button"
                onClick={() => setViewYear((y) => Math.min(maxYear, y + 1))}
                disabled={viewYear >= maxYear}
                className="px-2 py-1 rounded-lg hover:bg-slate-100 text-slate-400 text-base leading-none disabled:opacity-30"
                title="下一年"
              >
                »
              </button>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              aria-label="下个月"
            >
              <ChevronRight size={17} />
            </button>
          </div>

          {/* Weekday header */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
            {WEEKDAYS.map((w) => (
              <span key={w} className="text-xs font-bold text-slate-400 py-1">
                {w}
              </span>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {Array.from({ length: firstDow }, (_, i) => (
              <span key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const d = i + 1;
              const iso = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
              const disabled = iso > max;
              const selected = iso === value;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={disabled}
                  onClick={() => selectDay(d)}
                  className={`h-9 rounded-xl text-sm font-bold transition-all ${
                    selected
                      ? 'text-white shadow-sm'
                      : disabled
                        ? 'text-slate-200 cursor-not-allowed'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                  style={selected ? { backgroundColor: 'var(--space, #2563eb)' } : undefined}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
