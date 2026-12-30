// Daily puzzles solved, from the Nenoy API integration already used by the
// puzzle-scores pages (module-cached there, so sharing the build pass costs
// no extra requests).
import { getAllPuzzleScores, getAllPuzzles } from "../nenoy-api-fetch.js"

export async function fetchPuzzleScores(window) {
  const [scores, puzzles] = await Promise.all([
    getAllPuzzleScores(),
    getAllPuzzles(),
  ])

  const puzzleOrder = new Map(
    puzzles.map((puzzle, index) => [puzzle.name, index])
  )
  const displayNames = new Map(
    puzzles.map((puzzle) => [puzzle.name, puzzle.displayName])
  )

  const days = new Map()
  for (const score of scores) {
    const date = score.datePlayed
    if (date < window.from || date > window.to) continue

    const entry = days.get(date) ?? {
      score: 0,
      meta: { puzzles: [] },
    }
    entry.score += 1
    entry.meta.puzzles.push({
      name: displayNames.get(score.puzzle) ?? score.puzzle,
      order: puzzleOrder.get(score.puzzle) ?? Number.MAX_SAFE_INTEGER,
    })
    days.set(date, entry)
  }

  for (const entry of days.values()) {
    entry.meta.puzzles = entry.meta.puzzles
      .sort((a, b) => a.order - b.order)
      .map((puzzle) => puzzle.name)
  }

  return days
}

export default {
  id: "puzzles",
  label: "Daily Puzzles",
  unit: "puzzles solved",
  href: "/puzzle-scores",
  calibrate: "quartile",
  fetch: fetchPuzzleScores,
  describeDay(day) {
    if (day.score === 0) return "No puzzles solved"
    const names = day.meta?.puzzles ?? []
    const list = names.length ? ` · ${names.join(", ")}` : ""
    return `${day.score} puzzle${day.score === 1 ? "" : "s"} solved${list}`
  },
}
