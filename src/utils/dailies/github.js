// GitHub daily contribution counts via GraphQL (one request covers the
// trailing-year window; no SDK dependency — plain fetch POST).
import siteData from "../../config/site-data.yml"

const { GITHUB_TOKEN } = import.meta.env

const githubLink =
  siteData.socialMediaLinks.find(({ id }) => id === "github")?.link ?? ""
const githubUsername = githubLink.replace(/\/+$/, "").split("/").pop()

const LEVELS = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
}

const QUERY = `
  query ($username: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $username) {
      contributionsCollection(from: $from, to: $to) {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
    }
  }
`

async function fetchContributionCalendar(username, from, to) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)

  try {
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: QUERY,
        variables: { username, from, to },
      }),
      signal: controller.signal,
    })

    if (!res.ok) {
      throw new Error(`GitHub API error: ${res.status} ${res.statusText}`)
    }

    const json = await res.json()
    if (json.errors?.length) {
      throw new Error(json.errors.map((error) => error.message).join("; "))
    }

    const calendar =
      json.data?.user?.contributionsCollection?.contributionCalendar
    if (!calendar) {
      throw new Error(`No contribution calendar for GitHub user ${username}`)
    }
    return calendar
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchGitHubContributions(window) {
  if (!GITHUB_TOKEN) throw new Error("GITHUB_TOKEN is not set")
  if (!githubUsername) throw new Error("GitHub username is not configured")

  const calendar = await fetchContributionCalendar(
    githubUsername,
    `${window.from}T00:00:00Z`,
    `${window.to}T23:59:59Z`
  )

  const days = new Map()
  for (const week of calendar.weeks) {
    for (const day of week.contributionDays) {
      // GitHub's levels are already a 0-4 scale calibrated on its own data,
      // so this dataset uses the engine's "direct" calibration.
      days.set(day.date, {
        score: day.contributionCount,
        level: LEVELS[day.contributionLevel] ?? 0,
        meta: { count: day.contributionCount },
      })
    }
  }
  return days
}

export default {
  id: "github",
  label: "GitHub Contributions",
  unit: "contributions",
  href: githubLink || `https://github.com/${githubUsername}`,
  calibrate: "direct",
  fetch: fetchGitHubContributions,
  describeDay(day) {
    if (day.score === 0) return "No contributions"
    return `${day.score.toLocaleString("en-US")} contribution${day.score === 1 ? "" : "s"}`
  },
}
