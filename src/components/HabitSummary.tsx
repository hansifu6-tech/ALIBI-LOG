import React, { useState, useMemo, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarCheck,
  CalendarDays,
  CheckSquare,
  Square,
  Filter,
  Share2,
  Loader2,
  X,
  ChevronRight,
  Trophy,
  Sparkles,
} from 'lucide-react'
import type { DailyRecord } from '../types'
import { getPosterSafeColor } from '../utils/colors'
import { EXPORT_WIDTH, collectDocumentStyles, rasterizeElementToPng } from '../utils/longImageExport'
import { MemoryDate } from './MemoryDate'
import { showNotice } from './Feedback'
import './MemoryExport.css'

interface HabitSummaryProps {
  records: DailyRecord[]
}

type RangePreset = 'month' | '30d' | 'year' | 'custom'

const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const parseLocalDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0)
}

export const HabitSummary: React.FC<HabitSummaryProps> = ({ records }) => {
  const navigate = useNavigate()
  const today = useMemo(() => new Date(), [])
  const todayStr = useMemo(() => fmtDate(today), [today])

  const [preset, setPreset] = useState<RangePreset>('month')
  const [customStart, setCustomStart] = useState(() =>
    fmtDate(new Date(today.getFullYear(), today.getMonth(), 1))
  )
  const [customEnd, setCustomEnd] = useState(() =>
    fmtDate(new Date(today.getFullYear(), today.getMonth() + 1, 0))
  )

  const [selectedHabitIds, setSelectedHabitIds] = useState<string[]>([])
  const [showFilterPanel, setShowFilterPanel] = useState(false)
  const [calendarCollapsed, setCalendarCollapsed] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [exportResult, setExportResult] = useState<{ url: string; note: string }>()

  const summaryAreaRef = useRef<HTMLDivElement>(null)
  const exportDialogRef = useRef<HTMLDialogElement>(null)

  // Auto-select all habits on initial load
  useEffect(() => {
    if (records.length > 0 && selectedHabitIds.length === 0) {
      setSelectedHabitIds(records.map((r) => r.id))
    }
  }, [records])

  useEffect(() => {
    if (!exportResult) return
    exportDialogRef.current?.showModal()
    return () => {
      if (exportResult.url) URL.revokeObjectURL(exportResult.url)
    }
  }, [exportResult])

  const { startDate, endDate } = useMemo(() => {
    const now = new Date()
    if (preset === 'month') {
      return {
        startDate: fmtDate(new Date(now.getFullYear(), now.getMonth(), 1)),
        endDate: fmtDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
      }
    }
    if (preset === '30d') {
      const s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)
      return { startDate: fmtDate(s), endDate: fmtDate(now) }
    }
    if (preset === 'year') {
      return {
        startDate: `${now.getFullYear()}-01-01`,
        endDate: `${now.getFullYear()}-12-31`,
      }
    }
    return { startDate: customStart, endDate: customEnd }
  }, [preset, customStart, customEnd])

  const handleCustomStartChange = (next: string) => {
    if (next > customEnd) {
      setCustomStart(next)
      setCustomEnd(next)
      return
    }
    const diffDays =
      (parseLocalDay(customEnd).getTime() - parseLocalDay(next).getTime()) / 86400000
    if (diffDays > 366) {
      showNotice('日期跨度不能超过一年')
      return
    }
    setCustomStart(next)
  }

  const handleCustomEndChange = (next: string) => {
    if (next < customStart) {
      setCustomStart(next)
      setCustomEnd(next)
      return
    }
    const diffDays =
      (parseLocalDay(next).getTime() - parseLocalDay(customStart).getTime()) / 86400000
    if (diffDays > 366) {
      showNotice('日期跨度不能超过一年')
      return
    }
    setCustomEnd(next)
  }

  const selectedHabits = useMemo(
    () =>
      records
        .filter((r) => selectedHabitIds.includes(r.id))
        .map((h) => ({
          ...h,
          safeColor: {
            bg: getPosterSafeColor(h.color?.bg || ''),
            text: getPosterSafeColor(h.color?.text || ''),
          },
        })),
    [records, selectedHabitIds]
  )

  const summary = useMemo(() => {
    if (!startDate || !endDate || startDate > endDate) {
      return null
    }
    const start = parseLocalDay(startDate)
    const end = parseLocalDay(endDate)
    const [sY, sM] = startDate.split('-').map(Number)
    const [eY, eM] = endDate.split('-').map(Number)

    const monthsData: Array<{
      year: number
      month: number
      firstDay: number
      days: Array<{ day: number; dateStr: string; isWithinRange: boolean }>
    }> = []

    let currYear = sY
    let currMonth = sM
    let totalChecks = 0
    let perfectRainbowDays = 0
    const checkInRangeDates = new Set<string>()
    const habitStats = new Map<string, number>()
    const hourStats = new Map<number, number>()

    while (currYear < eY || (currYear === eY && currMonth <= eM)) {
      const year = currYear
      const month = currMonth
      const firstDay = new Date(year, month - 1, 1, 12, 0, 0).getDay()
      const daysInMonth = new Date(year, month, 0).getDate()

      const days = Array.from({ length: daysInMonth }, (_, j) => {
        const day = j + 1
        const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
        const isWithinRange = dateStr >= startDate && dateStr <= endDate

        const dayHabits = isWithinRange
          ? selectedHabits.filter((r) => {
              const dayOfWeek = new Date(year, month - 1, day, 12, 0, 0).getDay()
              const isScheduled = !r.repeatDays || r.repeatDays.includes(dayOfWeek)
              const isDone = (r.completedDates || []).includes(dateStr)
              return isScheduled || isDone
            })
          : []

        const doneCount = dayHabits.filter((h) => {
          const isCompleted = h.completedDates?.includes(dateStr)
          if (isCompleted && isWithinRange) {
            checkInRangeDates.add(dateStr)
            habitStats.set(h.id, (habitStats.get(h.id) || 0) + 1)

            if (h.checkinTimestamps && h.checkinTimestamps.length > 0) {
              const dateIndex = h.completedDates?.indexOf(dateStr)
              if (
                dateIndex !== undefined &&
                dateIndex >= 0 &&
                dateIndex < h.checkinTimestamps.length
              ) {
                const hour = new Date(h.checkinTimestamps[dateIndex]).getHours()
                hourStats.set(hour, (hourStats.get(hour) || 0) + 1)
              }
            }
          }
          return isCompleted
        }).length

        if (isWithinRange) {
          totalChecks += doneCount
          if (dayHabits.length > 0 && doneCount === dayHabits.length) {
            perfectRainbowDays += 1
          }
        }

        return { day, dateStr, isWithinRange }
      })

      monthsData.push({ year, month, firstDay, days })
      currMonth++
      if (currMonth > 12) {
        currMonth = 1
        currYear++
      }
    }

    // Longest Streak
    let longestStreak = 0
    let currentStreak = 0
    const d = new Date(start)
    while (d <= end) {
      const ds = fmtDate(d)
      if (checkInRangeDates.has(ds)) {
        currentStreak++
        longestStreak = Math.max(longestStreak, currentStreak)
      } else {
        currentStreak = 0
      }
      d.setDate(d.getDate() + 1)
    }

    // Habit King
    let habitKingId = ''
    let maxHabitCount = 0
    habitStats.forEach((count, id) => {
      if (count > maxHabitCount) {
        maxHabitCount = count
        habitKingId = id
      }
    })
    const habitKingName =
      selectedHabits.find((r) => r.id === habitKingId)?.content || '暂无记录'

    // Energy Period
    let peakHour = 9
    let maxHourCount = 0
    hourStats.forEach((count, hour) => {
      if (count > maxHourCount) {
        maxHourCount = count
        peakHour = hour
      }
    })
    const energyLabel =
      peakHour < 6
        ? '深夜静思'
        : peakHour < 11
          ? '晨间达人'
          : peakHour < 14
            ? '高效午间'
            : peakHour < 18
              ? '午后暖阳'
              : '夜伴星光'

    const dopamineScore = totalChecks * 10 + perfectRainbowDays * 50

    const effectiveEndStr = endDate > todayStr && startDate <= todayStr ? todayStr : endDate
    const effectiveEnd = parseLocalDay(effectiveEndStr)
    const totalDaysInRange = Math.max(
      1,
      Math.ceil((effectiveEnd.getTime() - start.getTime()) / 86400000) + 1
    )
    const fullRangeDays = Math.max(
      1,
      Math.ceil((end.getTime() - start.getTime()) / 86400000) + 1
    )
    const perfectRatio = perfectRainbowDays / totalDaysInRange
    const funTitle =
      perfectRatio > 0.8
        ? '极致自律派'
        : perfectRatio > 0.5
          ? '时间管理者'
          : perfectRatio > 0.2
            ? '习惯探险家'
            : '能量潜伏者'

    const habitRanking = selectedHabits
      .map((h) => {
        const count = habitStats.get(h.id) || 0
        const pct = Math.min(100, Math.round((count / totalDaysInRange) * 100))
        return {
          id: h.id,
          name: h.content || '未命名习惯',
          color: h.safeColor.bg,
          count,
          pct,
        }
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))

    const maxRankCount = habitRanking[0]?.count || 1

    return {
      monthsData,
      totalChecks,
      perfectRainbowDays,
      longestStreak,
      habitKingName,
      maxHabitCount,
      energyLabel,
      peakHour: `${String(peakHour).padStart(2, '0')}:00`,
      dopamineScore,
      funTitle,
      habitRanking: habitRanking.map((item) => ({
        ...item,
        widthPct: item.count > 0 ? (item.count / maxRankCount) * 100 : 0,
      })),
      fullRangeDays,
    }
  }, [startDate, endDate, selectedHabits, todayStr])

  const rangeLabel = `${startDate.replaceAll('-', '.')} - ${endDate.replaceAll('-', '.')}`

  const handleExport = async () => {
    if (isExporting || !summaryAreaRef.current) return
    setIsExporting(true)
    try {
      const clone = summaryAreaRef.current.cloneNode(true) as HTMLElement
      clone.querySelectorAll('.export-hide').forEach((el) => el.remove())

      const headerBlock = clone.querySelector<HTMLElement>('[data-export-header="true"]')
      if (headerBlock) {
        const caption = document.createElement('p')
        caption.textContent = `${rangeLabel} · ${selectedHabits.length} 项习惯`
        caption.style.cssText =
          'margin-top:6px;font-size:12px;font-weight:700;color:#2563eb;'
        headerBlock.appendChild(caption)
      }

      const footer = document.createElement('footer')
      footer.className = 'habit-export-footer'
      footer.textContent = 'ALIBI LOG  ·  打卡总结'
      clone.appendChild(footer)

      const docStyles = collectDocumentStyles()
      const extraStyles = `
        body { margin: 0; background: #FDFCF9; color: #0f172a; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; }
        .habit-export-page {
          --bg-color: #FDFCF9;
          --text-color: #0f172a;
          width: ${EXPORT_WIDTH}px;
          padding: 20px;
          background: #FDFCF9;
          color: #0f172a;
          box-sizing: border-box;
        }
        .habit-export-page [data-export-stats="true"] > div {
          grid-column: span 1 / span 1 !important;
        }
        .habit-export-footer {
          text-align: center;
          color: #2563eb;
          font-size: 12px;
          letter-spacing: 3px;
          font-weight: 700;
          padding: 18px 10px 6px;
        }
      `

      const blob = await rasterizeElementToPng({
        width: EXPORT_WIDTH,
        createPage: (doc) => {
          const page = doc.createElement('div')
          page.className = 'habit-export-page'
          const style = doc.createElement('style')
          style.textContent = docStyles + '\n' + extraStyles
          page.append(style, clone)
          return page
        },
      })

      setExportResult({
        url: URL.createObjectURL(blob),
        note: '仅包含当前筛选条件下的打卡统计，手机可长按图片保存。',
      })
    } catch {
      showNotice('长图生成失败，请尝试折叠打卡日历或缩短日期范围')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-color)] text-[var(--text-color)] transition-colors duration-300 pb-20">
      <div ref={summaryAreaRef} className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/')}
              className="p-2.5 bg-white hover:bg-gray-50 rounded-xl transition-all border border-gray-100 shadow-sm text-slate-900 export-hide"
            >
              <ArrowLeft size={20} />
            </button>
            <div data-export-header="true">
              <h1 className="text-2xl font-black tracking-tight flex items-center gap-2 text-[var(--text-color)]">
                <CalendarCheck className="text-blue-500" />
                打卡总结
              </h1>
              <p className="text-xs text-slate-400 font-medium tracking-widest uppercase">
                Habit Analytics
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 export-hide">
            <button
              onClick={() => setShowFilterPanel(!showFilterPanel)}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg text-base font-bold transition-all shadow-sm hover:shadow-md ${
                showFilterPanel ? 'bg-blue-600 text-white' : 'bg-white text-blue-600'
              }`}
            >
              <Filter size={20} />
              筛选记录
            </button>
            <button
              onClick={handleExport}
              disabled={isExporting || !summary}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl shadow-lg shadow-blue-500/20 transition-all active:scale-95 disabled:opacity-50"
            >
              {isExporting ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Share2 size={18} />
              )}
              <span className="text-sm font-bold">{isExporting ? '生成中...' : '导出海报'}</span>
            </button>
          </div>
        </div>

        {/* Filter Panel */}
        {showFilterPanel && (
          <div className="bg-white rounded-xl border border-gray-100 p-6 shadow-sm space-y-6 animate-in fade-in zoom-in duration-300 export-hide">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Time Range */}
              <div className="space-y-4">
                <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                  <CalendarDays size={14} className="text-blue-500" /> 时间范围
                </h4>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['month', '本月'],
                      ['30d', '近30天'],
                      ['year', '本年'],
                      ['custom', '自定义'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setPreset(key)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        preset === key
                          ? 'bg-blue-600 text-white border-transparent shadow-sm'
                          : 'bg-gray-50 text-gray-500 border-gray-100 hover:border-blue-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {preset === 'custom' && (
                  <div className="flex flex-wrap gap-3 pt-1 [&_.memory-date-field]:flex [&_.memory-date-field]:items-center [&_.memory-date-field]:gap-2 [&_.memory-date-field>span]:text-xs [&_.memory-date-field>span]:font-bold [&_.memory-date-field>span]:text-slate-500 [&_.anniversary]:flex [&_.anniversary]:items-center [&_.anniversary]:gap-1.5 [&_.anniversary_label]:relative [&_.anniversary_label]:inline-flex [&_.anniversary_label]:items-center [&_.anniversary_select]:appearance-none [&_.anniversary_select]:bg-slate-50 [&_.anniversary_select]:border [&_.anniversary_select]:border-slate-200 [&_.anniversary_select]:rounded-lg [&_.anniversary_select]:pl-2.5 [&_.anniversary_select]:pr-6 [&_.anniversary_select]:py-1.5 [&_.anniversary_select]:text-xs [&_.anniversary_select]:font-bold [&_.anniversary_select]:text-slate-700 [&_.anniversary_svg]:pointer-events-none [&_.anniversary_svg]:absolute [&_.anniversary_svg]:right-1.5 [&_.anniversary_svg]:text-slate-400">
                    <MemoryDate
                      label="开始"
                      value={customStart}
                      max={todayStr}
                      onChange={handleCustomStartChange}
                    />
                    <MemoryDate
                      label="结束"
                      value={customEnd}
                      max="2099-12-31"
                      onChange={handleCustomEndChange}
                    />
                  </div>
                )}
                <p className="text-xs text-slate-400 font-medium">
                  当前统计范围：{rangeLabel}（跨度限 1 年内）
                </p>
              </div>

              {/* Habit Selection */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                    <CheckSquare size={14} className="text-blue-500" /> 选择习惯
                  </h4>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedHabitIds(records.map((r) => r.id))}
                      className="text-xs font-bold text-blue-600 hover:underline"
                    >
                      全选
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedHabitIds([])}
                      className="text-xs font-bold text-slate-400 hover:underline"
                    >
                      清空
                    </button>
                  </div>
                </div>
                {records.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {records.map((habit) => {
                      const active = selectedHabitIds.includes(habit.id)
                      const dotColor = getPosterSafeColor(habit.color?.bg || '')
                      return (
                        <button
                          key={habit.id}
                          onClick={() =>
                            setSelectedHabitIds((prev) =>
                              prev.includes(habit.id)
                                ? prev.filter((id) => id !== habit.id)
                                : [...prev, habit.id]
                            )
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-all ${
                            active
                              ? 'bg-blue-50 text-blue-700 border-blue-500 shadow-sm'
                              : 'bg-gray-50 text-gray-400 border-gray-100 hover:border-blue-200'
                          }`}
                        >
                          {active ? <CheckSquare size={12} /> : <Square size={12} />}
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                          {habit.content || '未命名习惯'}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">暂无日常习惯记录</p>
                )}
              </div>
            </div>
          </div>
        )}

        {summary && (
          <>
            {/* Achievement Title Banner */}
            <div className="bg-gradient-to-br from-blue-50 via-white to-indigo-50 rounded-2xl p-6 sm:p-8 border border-blue-100/80 shadow-sm text-center relative overflow-hidden">
              <div className="relative z-10 space-y-2">
                <div className="text-2xl">🌟</div>
                <div className="text-[11px] font-black tracking-[0.35em] text-blue-500 uppercase">
                  ARCHIVE TITLE
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {summary.funTitle}
                </h2>
                <p className="text-xs font-bold text-slate-400">
                  {rangeLabel} · 共 {summary.fullRangeDays} 天 · 已选 {selectedHabits.length} 项习惯
                </p>
              </div>
            </div>

            {/* 4 Core Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" data-export-stats="true">
              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
                <div className="flex items-center gap-2.5 mb-2">
                  <span className="text-lg">✅</span>
                  <span className="text-xs font-black text-slate-400 uppercase tracking-wider">
                    累计打卡次数
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black text-slate-900 tabular-nums">
                    {summary.totalChecks}
                  </span>
                  <span className="text-xs font-bold text-slate-400">次</span>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
                <div className="flex items-center gap-2.5 mb-2">
                  <span className="text-lg">🌈</span>
                  <span className="text-xs font-black text-slate-400 uppercase tracking-wider">
                    完美打卡天数
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black text-slate-900 tabular-nums">
                    {summary.perfectRainbowDays}
                  </span>
                  <span className="text-xs font-bold text-slate-400">天</span>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
                <div className="flex items-center gap-2.5 mb-2">
                  <span className="text-lg">⚡</span>
                  <span className="text-xs font-black text-slate-400 uppercase tracking-wider">
                    最长连续坚持
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black text-slate-900 tabular-nums">
                    {summary.longestStreak}
                  </span>
                  <span className="text-xs font-bold text-slate-400">天</span>
                </div>
              </div>

              <div className="bg-blue-600 rounded-2xl p-5 shadow-lg shadow-blue-500/20 text-white">
                <div className="flex items-center gap-2.5 mb-2">
                  <span className="text-lg">🧠</span>
                  <span className="text-xs font-black text-blue-100 uppercase tracking-wider">
                    多巴胺释放量
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black tabular-nums">{summary.dopamineScore}</span>
                </div>
              </div>
            </div>

            {/* 2 Insight Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-2xl shrink-0">
                  👑
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-slate-400 uppercase tracking-wider">
                    习惯之王
                  </div>
                  <div className="text-lg font-black text-slate-800 truncate mt-0.5">
                    最强坚持 · {summary.habitKingName}
                  </div>
                </div>
                {summary.maxHabitCount > 0 && (
                  <span className="text-sm font-black text-emerald-600 shrink-0 tabular-nums">
                    {summary.maxHabitCount} 次
                  </span>
                )}
              </div>

              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 flex items-center justify-center text-2xl shrink-0">
                  ⏰
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-slate-400 uppercase tracking-wider">
                    能量时段
                  </div>
                  <div className="text-lg font-black text-slate-800 mt-0.5">
                    {summary.energyLabel} · {summary.peakHour}
                  </div>
                </div>
                <Sparkles size={18} className="text-amber-400 shrink-0" />
              </div>
            </div>

            {/* Habit Leaderboard */}
            <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
              <h3 className="text-base font-black text-slate-800 mb-5 flex items-center gap-2">
                <Trophy size={18} className="text-blue-500" />
                各习惯打卡排行
              </h3>
              {summary.habitRanking.length > 0 ? (
                <div className="space-y-4">
                  {summary.habitRanking.map((item, idx) => (
                    <div key={item.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 text-xs font-black text-blue-500 tabular-nums shrink-0">
                            {idx + 1}.
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-bold text-slate-700 truncate">{item.name}</span>
                        </div>
                        <span className="text-xs font-bold text-slate-500 tabular-nums shrink-0">
                          <span className="text-blue-600 font-black">{item.count}</span> 次 ·{' '}
                          {item.pct}%
                        </span>
                      </div>
                      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${item.count > 0 ? Math.max(item.widthPct, 4) : 0}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-slate-400 text-sm font-medium italic">
                  请在「筛选记录」中至少选择一项习惯
                </div>
              )}
            </div>

            {/* Collapsible Calendar Grid + Legend */}
            {selectedHabits.length > 0 && (
              <div className={`space-y-4 ${calendarCollapsed ? 'export-hide' : ''}`}>
                <h3 className="text-lg font-black text-[var(--text-color)] flex items-center gap-2">
                  <CalendarDays size={20} className="text-blue-500" />
                  <span>打卡日历</span>
                  <button
                    type="button"
                    className="ml-auto w-[30px] h-[30px] rounded-full bg-blue-50 text-blue-600 inline-flex items-center justify-center hover:bg-blue-100 transition-colors export-hide"
                    aria-expanded={!calendarCollapsed}
                    aria-label={calendarCollapsed ? '展开打卡日历' : '收起打卡日历'}
                    onClick={() => setCalendarCollapsed((v) => !v)}
                  >
                    <ChevronRight
                      size={17}
                      style={{
                        transform: calendarCollapsed ? undefined : 'rotate(90deg)',
                        transition: 'transform 0.15s ease',
                      }}
                    />
                  </button>
                </h3>

                {!calendarCollapsed && (
                  <div className="space-y-4">
                    <div
                      className="grid grid-cols-1 md:grid-cols-2 gap-4"
                      data-export-calendar="true"
                    >
                      {summary.monthsData.map((m) => (
                        <div
                          key={`${m.year}-${m.month}`}
                          className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm"
                        >
                          <div className="flex items-center justify-between mb-4">
                            <h4 className="text-sm font-black text-slate-800 tracking-wider">
                              {m.year}.{String(m.month).padStart(2, '0')}
                            </h4>
                          </div>
                          <div className="grid grid-cols-7 gap-1">
                            {['日', '一', '二', '三', '四', '五', '六'].map((d) => (
                              <div
                                key={d}
                                className="text-center text-[10px] font-bold text-slate-400 pb-1.5"
                              >
                                {d}
                              </div>
                            ))}
                            {Array.from({ length: m.firstDay }).map((_, idx) => (
                              <div key={`empty-${idx}`} className="aspect-square" />
                            ))}
                            {m.days.map((d) => (
                              <div
                                key={d.day}
                                className={`aspect-square p-1 rounded-lg flex flex-col justify-between ${
                                  d.isWithinRange ? 'bg-slate-50/50' : 'opacity-30'
                                }`}
                              >
                                <span className="text-[11px] font-bold text-slate-700 leading-none">
                                  {d.day}
                                </span>
                                <div className="flex flex-wrap gap-0.5 justify-center items-end">
                                  {d.isWithinRange &&
                                    selectedHabits.map((h) => {
                                      const done = (h.completedDates || []).includes(d.dateStr)
                                      if (!done) return null
                                      return (
                                        <span
                                          key={h.id}
                                          className="w-1.5 h-1.5 rounded-full"
                                          style={{ backgroundColor: h.safeColor.bg }}
                                        />
                                      )
                                    })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Habit Legend */}
                    <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                      <div className="text-[10px] font-black text-slate-400 tracking-[0.25em] text-center mb-3 uppercase">
                        HABIT LEGEND
                      </div>
                      <div className="flex flex-wrap justify-center gap-x-5 gap-y-2">
                        {selectedHabits.map((h) => (
                          <div key={h.id} className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: h.safeColor.bg }}
                            />
                            <span className="text-xs font-bold text-slate-600">
                              {h.content || '未命名习惯'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Footer Disclaimer */}
        <div className="mt-8 pb-6 text-center export-hide">
          <p className="text-[12px] text-[#bbb] leading-relaxed">
            本站为非营利性技术实验项目。用户记录数据存储于受保护的私有数据库。
          </p>
        </div>
      </div>

      {/* Long-Image Preview Modal */}
      {exportResult && (
        <dialog
          ref={exportDialogRef}
          className="memory-output"
          style={{ ['--memory-ink' as string]: '#2563eb' }}
          onClose={() => setExportResult(undefined)}
          aria-label="长图预览"
        >
          <div>
            <strong>长图预览</strong>
            {exportResult.url && (
              <a href={exportResult.url} download="打卡总结.png">
                保存长图
              </a>
            )}
            <button aria-label="关闭" onClick={() => exportDialogRef.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <p>{exportResult.note}</p>
          {exportResult.url && (
            <section>
              <img
                src={exportResult.url}
                alt="打卡总结长图"
                onClick={(e) => e.currentTarget.classList.toggle('zoom')}
              />
            </section>
          )}
        </dialog>
      )}
    </div>
  )
}
