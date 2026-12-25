import type { DailyRecord } from '../types'
import { dayKey, stepDay, validDay, weekday } from './memoryModel'

export interface HabitProgressItem {
  id: string
  name: string
  color?: string
  planned: number
  scheduledChecks: number
  total: number
  longest: number
}

function daysBetween(start: string, end: string) {
  return Math.floor((Date.parse(end) - Date.parse(start)) / 86400000) + 1
}

export function getHabitStart(h: DailyRecord) {
  if (validDay(h.startDate)) return h.startDate
  return [dayKey(new Date(h.createdAt)), ...(h.completedDates || []).filter(validDay)].sort()[0]
}

export function computeHabitProgress(
  habits: DailyRecord[],
  start: string,
  end: string,
  today: string
) {
  const effectiveEnd = end > today ? today : end
  const checkDates = new Map<string, string[]>()

  if (!validDay(start) || !validDay(effectiveEnd) || start > effectiveEnd) {
    return { progress: [] as HabitProgressItem[], checkDates }
  }

  const progress: HabitProgressItem[] = habits
    .map((h) => {
      const hStart = getHabitStart(h)
      const first = [hStart, start].sort()[1]
      const last = [validDay(h.endDate) ? h.endDate : effectiveEnd, effectiveEnd].sort()[0]
      const days = first <= last ? daysBetween(first, last) : 0
      const repeat = h.repeatDays ?? [0, 1, 2, 3, 4, 5, 6]

      let planned = Math.floor(days / 7) * repeat.length
      for (let i = 0; i < days % 7; i++) {
        if (repeat.includes((weekday(first) + i) % 7)) planned++
      }

      let scheduledChecks = 0
      let total = 0
      const done: string[] = []
      for (const d of new Set(h.completedDates || [])) {
        if (!validDay(d) || d < start || d > effectiveEnd) continue
        total++
        done.push(d)
        checkDates.set(d, [...(checkDates.get(d) || []), h.content])
        if (d >= first && d <= last && repeat.includes(weekday(d))) {
          scheduledChecks++
        }
      }

      let streak = 0
      let longest = 0
      let previous = ''
      for (const d of done.sort()) {
        streak = previous && stepDay(previous, 1) === d ? streak + 1 : 1
        longest = Math.max(longest, streak)
        previous = d
      }

      return {
        id: h.id,
        name: h.content || '未命名习惯',
        color: h.color?.bg,
        planned,
        scheduledChecks,
        total,
        longest,
      }
    })
    .filter((h) => h.planned > 0 || h.total > 0)

  return { progress, checkDates }
}
