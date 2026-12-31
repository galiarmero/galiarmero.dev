// Hybrid activities dataset:
// - before ACTIVITY_SWITCH_DATE: Strava bulk-export CSV (Netlify Blobs or local
//   git-ignored copy) → pseudo training load
// - from ACTIVITY_SWITCH_DATE onward: COROS official MCP OAuth API → sum of
//   Training Load per day (cached incrementally in Netlify Blobs)
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { ACTIVITY_SWITCH_DATE, STRAVA_PSEUDO_LOAD } from "./config.mjs"
import {
  aggregateStravaPreCutoff,
  parseStravaActivities,
} from "./strava-csv.mjs"
import { getDailiesStore, syncCorosActivities } from "./coros-core.mjs"

const LOCAL_CSV_PATH = resolve(process.cwd(), "data/strava/activities.csv")

function getStoreFromEnv() {
  const env = import.meta.env
  const siteID = env.NETLIFY_SITE_ID || env.SITE_ID
  const token = env.NETLIFY_ACCESS_TOKEN
  return getDailiesStore({ siteID, token })
}

async function getStravaCsvText(store) {
  if (existsSync(LOCAL_CSV_PATH)) {
    return readFileSync(LOCAL_CSV_PATH, "utf8")
  }
  const csv = await store.get("strava/activities.csv", { type: "text" })
  if (!csv) {
    throw new Error(
      "Strava CSV not found in Netlify Blobs (dailies/strava/activities.csv)"
    )
  }
  return csv
}

let cachedKey = null
let cachedPromise = null

export function fetchActivities(window) {
  const key = `${window.from}:${window.to}`
  if (cachedKey === key && cachedPromise) return cachedPromise
  cachedKey = key
  cachedPromise = loadActivities(window).catch((err) => {
    if (cachedKey === key) {
      cachedKey = null
      cachedPromise = null
    }
    throw err
  })
  return cachedPromise
}

async function loadActivities(window) {
  const store = getStoreFromEnv()

  const csvText = await getStravaCsvText(store)
  const activities = parseStravaActivities(csvText)
  const days = aggregateStravaPreCutoff(
    activities,
    ACTIVITY_SWITCH_DATE,
    STRAVA_PSEUDO_LOAD
  )

  // COROS era: sync recent activities + Training Load, then merge daily sums.
  let corosDaily = null
  try {
    const result = await syncCorosActivities({
      store,
      now: new Date(),
      log: (message) => console.log(`[dailies] ${message}`),
    })
    corosDaily = result.daily
  } catch (err) {
    console.warn(`[dailies] COROS sync failed: ${err.message}`)
    try {
      const state = await store.get("coros/state.json", { type: "json" })
      corosDaily = state?.daily ?? null
    } catch {
      corosDaily = null
    }
  }

  for (const [date, entry] of Object.entries(corosDaily ?? {})) {
    if (date < ACTIVITY_SWITCH_DATE) continue
    if (date < window.from || date > window.to) continue
    days.set(date, entry)
  }

  return days
}

export default {
  id: "strava",
  label: "Strava Activities",
  unit: "activities",
  href: "https://www.strava.com/athletes/34457655",
  calibrate: "quartile",
  fetch: fetchActivities,
  summarize(days) {
    return {
      total: days.reduce((sum, day) => sum + (day.meta?.activities ?? 0), 0),
      unit: "activities",
    }
  },
  describeDay(day) {
    const meta = day.meta ?? {}
    if (!meta.activities) return "No activities"
    const km = Number(meta.km ?? 0).toFixed(1)
    const load = Math.round(day.score)
    return `${meta.activities} activit${meta.activities === 1 ? "y" : "ies"} · ${km} km · load ${load}`
  },
}
