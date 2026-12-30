// PLACEHOLDER Strava dataset — deterministic random data so the chart can be
// previewed before the Strava API integration lands. Replace the body of
// fetchStravaActivities() with the real API fetch later; the metadata,
// weights and quartile calibration stay the same. See DAILIES_PLAN.md.

// Weighted-distance scoring from the plan: effort points = weight x km.
const ACTIVITY_TYPES = [
  { type: "Walk", weight: 0.35, share: 0.35, minKm: 1.5, maxKm: 7 },
  { type: "Ride", weight: 0.25, share: 0.3, minKm: 10, maxKm: 42 },
  { type: "Run", weight: 1.0, share: 0.2, minKm: 4, maxKm: 12 },
  { type: "Hike", weight: 0.6, share: 0.15, minKm: 6, maxKm: 18 },
]

const hashString = (value) => {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const pickActivityType = (rng) => {
  let roll = rng()
  for (const activity of ACTIVITY_TYPES) {
    if (roll < activity.share) return activity
    roll -= activity.share
  }
  return ACTIVITY_TYPES[0]
}

const eachDate = ({ from, to }, callback) => {
  const cursor = new Date(`${from}T00:00:00Z`)
  const end = new Date(`${to}T00:00:00Z`)
  while (cursor <= end) {
    callback(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
}

export async function fetchStravaActivities(window) {
  const days = new Map()

  eachDate(window, (date) => {
    const rng = mulberry32(hashString(`strava-mock:${date}`))

    // ~50% of days have at least one activity.
    if (rng() > 0.5) return

    const activityCount = rng() < 0.2 ? 2 : 1
    let score = 0
    let km = 0

    for (let i = 0; i < activityCount; i++) {
      const activity = pickActivityType(rng)
      const distance =
        activity.minKm + rng() * (activity.maxKm - activity.minKm)
      score += activity.weight * distance
      km += distance
    }

    days.set(date, {
      score,
      meta: { activities: activityCount, km: Math.round(km * 10) / 10 },
    })
  })

  return days
}

export default {
  id: "strava",
  label: "Strava Activities",
  unit: "activities",
  href: "https://www.strava.com/athletes/34457655",
  calibrate: "quartile",
  fetch: fetchStravaActivities,
  summarize(days) {
    return {
      total: days.reduce((sum, day) => sum + (day.meta?.activities ?? 0), 0),
      unit: "activities",
    }
  },
  describeDay(day) {
    if (day.score === 0) return "No activities"
    const { activities = 0, km = 0 } = day.meta ?? {}
    return `${activities} activit${activities === 1 ? "y" : "ies"} · ${km} km`
  },
}
