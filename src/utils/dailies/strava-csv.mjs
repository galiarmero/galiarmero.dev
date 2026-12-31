// Strava bulk-export CSV parsing + pseudo training-load calculation for the
// pre-COROS era (dates before ACTIVITY_SWITCH_DATE).

import { STRAVA_PSEUDO_LOAD } from "./config.mjs"

const MONTHS = {
  Jan: "01",
  Feb: "02",
  Mar: "03",
  Apr: "04",
  May: "05",
  Jun: "06",
  Jul: "07",
  Aug: "08",
  Sep: "09",
  Oct: "10",
  Nov: "11",
  Dec: "12",
}

export function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ""
  let inQuotes = false
  const input = text.replace(/^\uFEFF/, "")

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ",") {
      row.push(cell)
      cell = ""
    } else if (ch === "\n") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else if (ch !== "\r") {
      cell += ch
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

const parseStravaDate = (value) => {
  // Format: "MMM D, YYYY, h:mm:ss AM/PM"
  const match = value.match(/^(\w{3}) (\d{1,2}), (\d{4}),/)
  if (!match) return null
  const month = MONTHS[match[1]]
  if (!month) return null
  return `${match[3]}-${month}-${match[2].padStart(2, "0")}`
}

export const normalizeActivityType = (type = "") => {
  if (/run/i.test(type)) return "Run"
  if (/hike|trail/i.test(type)) return "Hike"
  if (/walk/i.test(type)) return "Walk"
  if (/ride|bike|cycl/i.test(type)) return "Ride"
  return type || "Other"
}

export function parseStravaActivities(csvText) {
  const rows = parseCsv(csvText)
  if (rows.length === 0) return []
  const headers = rows[0].map((header) => header.trim())

  const firstIndex = (name) => headers.indexOf(name)
  const distanceIndices = headers
    .map((header, index) => (header === "Distance" ? index : -1))
    .filter((index) => index >= 0)

  const dateIdx = firstIndex("Activity Date")
  const typeIdx = firstIndex("Activity Type")
  const movingIdx = firstIndex("Moving Time")
  const elevationIdx = firstIndex("Elevation Gain")
  const rpeIdx = firstIndex("Perceived Exertion")

  const activities = []
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex]
    if (!row || row.length <= Math.max(dateIdx, typeIdx, movingIdx)) continue
    const date = parseStravaDate(row[dateIdx] || "")
    if (!date) continue

    // The export has two Distance columns: first km, second metres.
    let distanceKm = Number(row[distanceIndices[0]]) || 0
    if (distanceIndices.length > 1) {
      const first = Number(row[distanceIndices[0]]) || 0
      const second = Number(row[distanceIndices[1]]) || 0
      if (
        second > 0 &&
        Math.abs(second - first * 1000) < Math.max(10, second * 0.05)
      ) {
        distanceKm = first
      } else if (
        first > 0 &&
        Math.abs(first - second * 1000) < Math.max(10, first * 0.05)
      ) {
        distanceKm = second
      }
    }

    const movingMin = (Number(row[movingIdx]) || 0) / 60
    const elevationGain = Number(row[elevationIdx]) || 0
    const rpe = rpeIdx >= 0 ? Number(row[rpeIdx]) || 0 : 0

    activities.push({
      date,
      type: normalizeActivityType((row[typeIdx] || "").trim()),
      movingMin,
      distanceKm,
      elevationGain,
      rpe,
    })
  }
  return activities
}

export function pseudoTrainingLoad(activity, config = STRAVA_PSEUDO_LOAD) {
  const { movingMin, distanceKm, elevationGain, type } = activity
  if (!movingMin || movingMin <= 0) return 0
  const speedKmh = distanceKm / (movingMin / 60)

  if (type === "Run") {
    return Math.max(
      0,
      (config.run.slope * speedKmh - config.run.intercept) * movingMin
    )
  }
  if (type === "Walk") {
    return config.walkPerMin * movingMin
  }
  if (type === "Hike") {
    return (
      config.hikePerMin * movingMin +
      config.hikeElevationPerMeter * elevationGain
    )
  }
  if (type === "Ride") {
    return config.rideSpeedFactor * speedKmh * movingMin
  }
  return 0.2 * movingMin
}

export function aggregateStravaPreCutoff(
  activities,
  cutoff,
  config = STRAVA_PSEUDO_LOAD
) {
  const days = new Map()
  for (const activity of activities) {
    if (activity.date >= cutoff) continue
    const load = pseudoTrainingLoad(activity, config)
    const entry = days.get(activity.date) ?? {
      score: 0,
      meta: { activities: 0, km: 0, types: [] },
    }
    entry.score += load
    entry.meta.activities += 1
    entry.meta.km = Math.round((entry.meta.km + activity.distanceKm) * 10) / 10
    if (activity.type && !entry.meta.types.includes(activity.type)) {
      entry.meta.types.push(activity.type)
    }
    days.set(activity.date, entry)
  }
  return days
}
