import { useEffect, useRef, useState, type ReactNode } from 'react'
import {CalendarDays} from 'lucide-react'
import {MemoryDate} from './MemoryDate'
import {stepDay} from './memoryModel'

export const summaryPresets = [
  ['month', '本月'],
  ['30d', '近30天'],
  ['year', '本年'],
  ['custom', '自定义'],
] as const

export const summaryPresetsWithAll = [
  ...summaryPresets,
  ['all', '全部'],
] as const

export function PastYearSelect({
  years,
  thisYear,
  range,
  onChange,
}: {
  years: number[]
  thisYear: number
  range: string
  onChange: (year: string) => void
}) {
  const pastYears = years.filter((y) => y < thisYear)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (pastYears.length === 0) return null
  const isPastActive = /^\d{4}$/.test(range) && Number(range) < thisYear

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        type="button"
        aria-label="往年"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
          isPastActive
            ? 'text-white border-transparent shadow-sm'
            : 'bg-gray-50 text-gray-500 border-gray-100 hover:bg-gray-100'
        }`}
        style={isPastActive ? { backgroundColor: 'var(--space, #2563eb)' } : undefined}
      >
        {isPastActive ? `${range} 年` : '往年'}
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-50 min-w-[96px] rounded-xl bg-white border border-slate-200/90 shadow-lg p-1.5 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-150">
          {pastYears.map((y) => {
            const active = range === String(y)
            return (
              <button
                key={y}
                type="button"
                onClick={() => {
                  onChange(String(y))
                  setOpen(false)
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold text-left transition-colors ${
                  active ? 'text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
                style={active ? { backgroundColor: 'var(--space, #2563eb)' } : undefined}
              >
                {y} 年
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function resolveSummaryDateBounds({
  range,
  customStart,
  customEnd,
  earliest,
  today,
}: {
  range: string
  customStart: string
  customEnd: string
  earliest: string
  latest?: string
  today: string
}) {
  const thisYear = today.slice(0, 4)
  if (range === 'custom') {
    return { start: customStart, end: customEnd > today ? today : customEnd }
  }
  if (range === 'month') {
    const [y, m] = today.slice(0, 7).split('-').map(Number)
    const lastDay = new Date(y, m, 0).getDate()
    const monthEnd = `${today.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`
    return { start: `${today.slice(0, 7)}-01`, end: monthEnd > today ? today : monthEnd }
  }
  if (range === '30d') {
    return { start: stepDay(today, -29), end: today }
  }
  if (range === 'year') {
    const yearEnd = `${thisYear}-12-31`
    return { start: `${thisYear}-01-01`, end: yearEnd > today ? today : yearEnd }
  }
  if (/^\d{4}$/.test(range)) {
    const yearEnd = `${range}-12-31`
    return { start: `${range}-01-01`, end: yearEnd > today ? today : yearEnd }
  }
  return { start: earliest <= today ? earliest : today, end: today }
}

export function SummaryFilterPanel({range,children}:{range:ReactNode;children?:ReactNode}){
  return <div id="summary-options" className="summary-options bg-white rounded-2xl border border-gray-100 p-6 shadow-sm space-y-6 animate-in fade-in zoom-in duration-300 export-hide">
    <div className={children?'grid grid-cols-1 md:grid-cols-2 gap-8':undefined}>
      {range}
      {children}
    </div>
  </div>
}

interface SummaryDateRangeProps<T extends string> {
  presets: ReadonlyArray<readonly [T,string]>
  preset: T
  onPreset: (preset:T)=>void
  start: string
  end: string
  maxStart: string
  maxEnd: string
  onStart: (date:string)=>void
  onEnd: (date:string)=>void
  label: string
  extra?: ReactNode
}

export function SummaryDateRange<T extends string>({presets,preset,onPreset,start,end,maxStart,maxEnd,onStart,onEnd,label,extra}:SummaryDateRangeProps<T>){
  return <div className="space-y-4 min-w-0">
    <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
      <CalendarDays size={14} style={{ color: 'var(--space, #2563eb)' }} /> 时间范围
    </h4>
    <div className="flex flex-wrap gap-2">
      {presets.map(([key,name])=><button key={key} type="button" aria-pressed={preset===key} onClick={()=>onPreset(key)}
        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${preset===key?'text-white border-transparent shadow-sm':'bg-gray-50 text-gray-500 border-gray-100 hover:bg-gray-100'}`}
        style={preset===key?{backgroundColor:'var(--space, #2563eb)'}:undefined}>
        {name}
      </button>)}
      {extra}
    </div>
    {preset==='custom'&&<div className="flex flex-wrap gap-3 pt-1 [&_.memory-date-field]:flex [&_.memory-date-field]:items-center [&_.memory-date-field]:gap-2 [&_.memory-date-field>span]:text-xs [&_.memory-date-field>span]:font-bold [&_.memory-date-field>span]:text-slate-500 [&_.anniversary]:flex [&_.anniversary]:items-center [&_.anniversary]:gap-1.5 [&_.anniversary_label]:relative [&_.anniversary_label]:inline-flex [&_.anniversary_label]:items-center [&_.anniversary_select]:appearance-none [&_.anniversary_select]:bg-slate-50 [&_.anniversary_select]:border [&_.anniversary_select]:border-slate-200 [&_.anniversary_select]:rounded-lg [&_.anniversary_select]:pl-2.5 [&_.anniversary_select]:pr-6 [&_.anniversary_select]:py-1.5 [&_.anniversary_select]:text-xs [&_.anniversary_select]:font-bold [&_.anniversary_select]:text-slate-700 [&_.anniversary_svg]:pointer-events-none [&_.anniversary_svg]:absolute [&_.anniversary_svg]:right-1.5 [&_.anniversary_svg]:text-slate-400 summary-range-dates">
      <MemoryDate label="开始" value={start} max={maxStart} onChange={onStart}/>
      <MemoryDate label="结束" value={end} max={maxEnd} onChange={onEnd}/>
    </div>}
    <p className="text-xs text-slate-400 font-medium">当前统计范围：{label}</p>
  </div>
}
