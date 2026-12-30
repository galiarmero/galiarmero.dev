// Shared calibration: turns a dataset's raw daily scores into 0-4 shade levels.
// The engine fills dates with score 0 / level 0 before/after calibrating, so
// here only active days (score > 0) need levels assigned. See DAILIES_PLAN.md.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

const quantile = (sorted, p) => {
  const position = (sorted.length - 1) * p
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  if (lower === upper) return sorted[lower]
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

const relativeLevels = (scores, max) =>
  scores.map((score) =>
    score > 0 ? clamp(Math.ceil((4 * score) / max), 1, 4) : 0
  )

// Returns an array of levels (0-4) aligned with `days`.
// `days` items: { score: number, level?: number }.
export function calibrateDays(days, strategy = "quartile", options = {}) {
  if (strategy === "direct") {
    return days.map((day) =>
      day.score > 0 ? clamp(Math.round(day.level ?? 0), 0, 4) : 0
    )
  }

  const scores = days.map((day) => day.score)
  const max = Math.max(...scores, 0)

  if (max === 0) return days.map(() => 0)

  if (strategy === "thresholds") {
    const thresholds = options.thresholds ?? []
    return scores.map((score) => {
      if (score <= 0) return 0
      const level = thresholds.filter((threshold) => score >= threshold).length
      return clamp(level, 1, 4)
    })
  }

  if (strategy === "relative") {
    return relativeLevels(scores, max)
  }

  // quartile (default)
  const activeScores = scores.filter((score) => score > 0).sort((a, b) => a - b)

  // Too few active days to make meaningful quartiles: fall back to
  // max-anchored scaling so the max still hits the darkest shade.
  if (activeScores.length < 4) {
    return relativeLevels(scores, max)
  }

  // Every active day has the same score: no differentiation to make.
  if (activeScores[0] === activeScores[activeScores.length - 1]) {
    return scores.map((score) => (score > 0 ? 2 : 0))
  }

  let p25 = quantile(activeScores, 0.25)
  let p50 = quantile(activeScores, 0.5)
  let p75 = quantile(activeScores, 0.75)

  // Discrete/low-variety scores can make quartile thresholds tie (e.g. over
  // half the days have exactly 1 puzzle). Nudge ties up to the next distinct
  // score so intermediate shades are not left unused.
  const distinct = [...new Set(activeScores)].sort((a, b) => a - b)
  const nextDistinct = (value) =>
    distinct.find((candidate) => candidate > value)
  if (p50 <= p25) p50 = nextDistinct(p25) ?? p25
  if (p75 <= p50) p75 = nextDistinct(p50) ?? p50

  let levels = scores.map((score) => {
    if (score <= 0) return 0
    if (score <= p25) return 1
    if (score <= p50) return 2
    if (score <= p75) return 3
    return 4
  })

  // Guarantee the year's max day is always level 4 (e.g. when p75 === max).
  if (!levels.some((level) => level === 4)) {
    levels = scores.map((score, index) => (score === max ? 4 : levels[index]))
  }

  return levels
}
