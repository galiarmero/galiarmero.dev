// Dailies engine: shared date window, plugin registry, fail-soft fetching,
// gap filling and level calibration. A dataset plugin exports
// { id, label, unit, calibrate, options?, fetch(window) } where fetch returns a
// Map<"YYYY-MM-DD", { score, level?, meta? }>. See DAILIES_PLAN.md.
import github from "./github.js"
import strava from "./strava.js"
import puzzles from "./puzzles.js"
import { calibrateDays } from "./calibrate.js"

const PLUGINS = [github, strava, puzzles]

export const toISODate = (date) => date.toISOString().slice(0, 10)

// Trailing 12 months, UTC dates, inclusive: 365 days ending today.
export function getTrailingYearWindow(now = new Date()) {
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  )
  const start = new Date(end)
  start.setUTCDate(start.getUTCDate() - 364)
  return { from: toISODate(start), to: toISODate(end) }
}

export function listDates({ from, to }) {
  const dates = []
  const cursor = new Date(`${from}T00:00:00Z`)
  const end = new Date(`${to}T00:00:00Z`)
  while (cursor <= end) {
    dates.push(toISODate(cursor))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return dates
}

export async function getDailies(now = new Date()) {
  const window = getTrailingYearWindow(now)
  const dates = listDates(window)

  const results = await Promise.allSettled(
    PLUGINS.map((plugin) => plugin.fetch(window))
  )

  return PLUGINS.map((plugin, index) => {
    const result = results[index]
    const base = {
      id: plugin.id,
      label: plugin.label,
      unit: plugin.unit,
      href: plugin.href,
    }

    if (result.status === "rejected" || !result.value) {
      const reason = result.status === "rejected" ? result.reason : null
      console.warn(
        `[dailies] ${plugin.id} unavailable: ${reason?.message ?? "no data"}`
      )
      return { ...base, available: false, days: [], total: 0, window }
    }

    const rawByDate =
      result.value instanceof Map
        ? result.value
        : new Map(Object.entries(result.value))

    const entries = dates.map((date) => {
      const raw = rawByDate.get(date)
      return {
        date,
        score: Number(raw?.score) || 0,
        level: raw?.level,
        meta: raw?.meta ?? {},
      }
    })

    const levels = calibrateDays(entries, plugin.calibrate, plugin.options)
    const days = entries.map((entry, i) => ({
      date: entry.date,
      score: entry.score,
      level: entry.score > 0 ? (levels[i] ?? 0) : 0,
      meta: entry.meta,
    }))

    const summary = plugin.summarize
      ? plugin.summarize(days)
      : {
          total: days.reduce((sum, day) => sum + day.score, 0),
          unit: plugin.unit,
        }

    return {
      ...base,
      ...summary,
      available: true,
      days,
      window,
      describeDay: plugin.describeDay,
    }
  })
}
