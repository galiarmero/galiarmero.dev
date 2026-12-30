// Builds a GitHub-style calendar grid (Sunday-first week columns, 7 weekdays)
// from a dataset's daily entries plus its window. Rendering-only helper shared
// by every Dailies chart.
import { toISODate } from "./index.js"

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

export function buildCalendar(days, window) {
  const byDate = new Map(days.map((day) => [day.date, day]))
  const from = new Date(`${window.from}T00:00:00Z`)
  const to = new Date(`${window.to}T00:00:00Z`)

  const gridStart = new Date(from)
  gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay())

  const gridEnd = new Date(to)
  gridEnd.setUTCDate(gridEnd.getUTCDate() + (6 - gridEnd.getUTCDay()))

  const weeks = []
  const monthLabels = []
  let lastLabeledMonth = -1
  let lastLabeledWeek = -10
  const cursor = new Date(gridStart)

  while (cursor <= gridEnd) {
    const weekIndex = weeks.length
    const weekDays = []
    let firstInRange = null
    let firstOfMonth = null

    for (let weekday = 0; weekday < 7; weekday++) {
      if (cursor < from) {
        // Complete the oldest week (GitHub-style): leading days before the
        // trailing-year window render as empty (level 0) cells.
        weekDays.push({
          date: toISODate(cursor),
          score: 0,
          level: 0,
          meta: {},
          outside: true,
        })
      } else if (cursor > to) {
        weekDays.push(null)
      } else {
        const date = toISODate(cursor)
        const day = byDate.get(date) ?? { date, score: 0, level: 0, meta: {} }
        weekDays.push(day)
        if (!firstInRange) firstInRange = cursor
        if (cursor.getUTCDate() === 1) firstOfMonth = cursor
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }

    weeks.push(weekDays)

    // Label the week where a month starts (or the month of the first partial
    // week), keeping labels sparsely spaced so they never collide.
    const labelDate = firstOfMonth ?? (weekIndex === 0 ? firstInRange : null)
    if (labelDate) {
      const month = labelDate.getUTCMonth()
      if (month !== lastLabeledMonth && weekIndex - lastLabeledWeek >= 3) {
        monthLabels.push({ index: weekIndex, label: MONTHS[month] })
        lastLabeledMonth = month
        lastLabeledWeek = weekIndex
      }
    }
  }

  return { weeks, monthLabels }
}
