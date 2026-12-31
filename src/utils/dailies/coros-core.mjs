// COROS official MCP client + OAuth token refresh + incremental activity cache.
// Used both by the Astro build (via src/utils/dailies/coros.js) and by local
// maintenance scripts (scripts/coros-auth.mjs, scripts/coros-sync.mjs).

import { getStore } from "@netlify/blobs"
import { ACTIVITY_SWITCH_DATE } from "./config.mjs"

const STORE_NAME = "dailies"
const TOKENS_KEY = "coros/tokens.json"
const STATE_KEY = "coros/state.json"
const REFRESH_MARGIN_MS = 7 * 24 * 60 * 60 * 1000
const REQUEST_TIMEOUT_MS = 30_000

export function getDailiesStore({ siteID, token }) {
  if (!siteID || !token) {
    throw new Error("Missing NETLIFY_SITE_ID or NETLIFY_ACCESS_TOKEN")
  }
  return getStore({ name: STORE_NAME, siteID, token, consistency: "strong" })
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

export async function refreshCorosTokens(store, tokens) {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: tokens.clientId,
    refresh_token: tokens.refreshToken,
  })
  if (tokens.resource) body.set("resource", tokens.resource)

  const res = await fetchWithTimeout(tokens.tokenEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
  })
  const text = await res.text()
  let payload
  try {
    payload = JSON.parse(text)
  } catch {
    payload = null
  }
  if (!res.ok || !payload?.access_token || !payload?.refresh_token) {
    throw new Error(
      `COROS token refresh failed: ${res.status} ${text.slice(0, 300)}`
    )
  }

  const expiresIn = Number(payload.expires_in) || 30 * 24 * 60 * 60
  const updated = {
    ...tokens,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    refreshTokenExpiresAt: payload.refresh_expires_in
      ? Date.now() + Number(payload.refresh_expires_in) * 1000
      : tokens.refreshTokenExpiresAt,
    expiresAt: Date.now() + expiresIn * 1000,
    updatedAt: new Date().toISOString(),
  }
  // Persist immediately: a successful refresh issues a NEW refresh token and
  // the old one may stop working.
  await store.set(TOKENS_KEY, JSON.stringify(updated, null, 2))
  return updated
}

export async function ensureFreshCorosTokens(
  store,
  { forceRefresh = false } = {}
) {
  const tokens = await store.get(TOKENS_KEY, { type: "json" })
  if (!tokens?.accessToken || !tokens?.refreshToken) {
    throw new Error(
      "COROS tokens not found in Netlify Blobs. Run `node scripts/coros-auth.mjs`."
    )
  }
  if (forceRefresh || Date.now() + REFRESH_MARGIN_MS >= tokens.expiresAt) {
    return refreshCorosTokens(store, tokens)
  }
  return tokens
}

const decodeToolText = (result) => {
  const raw = result?.content?.find((item) => item.type === "text")?.text ?? ""
  try {
    const parsed = JSON.parse(raw)
    if (typeof parsed === "string") return parsed
  } catch {
    // not JSON-encoded — use as-is
  }
  return raw
}

const parseRpcBody = (contentType, bodyText) => {
  if (contentType?.includes("text/event-stream")) {
    const events = bodyText
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .filter(Boolean)
    const last = events.at(-1)
    return last ? JSON.parse(last) : null
  }
  return JSON.parse(bodyText)
}

export async function createCorosMcpSession(tokens) {
  const endpoint = tokens.resource || "https://mcp.coros.com/mcp"
  let nextId = 1
  let initialized = false

  const post = async (payload) => {
    const res = await fetchWithTimeout(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify(payload),
    })
    const bodyText = await res.text()
    if (!res.ok) {
      throw new Error(
        `COROS MCP ${payload.method} failed: ${res.status} ${bodyText.slice(0, 300)}`
      )
    }
    if (!bodyText.trim()) return null
    return parseRpcBody(res.headers.get("content-type"), bodyText)
  }

  const initialize = async () => {
    if (initialized) return
    const init = await post({
      jsonrpc: "2.0",
      id: nextId++,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "galiarmero.dev-dailies", version: "1.0.0" },
      },
    })
    if (init?.error) {
      throw new Error(`COROS MCP initialize error: ${init.error.message}`)
    }
    await post({ jsonrpc: "2.0", method: "notifications/initialized" })
    initialized = true
  }

  const callTool = async (name, args) => {
    await initialize()
    const response = await post({
      jsonrpc: "2.0",
      id: nextId++,
      method: "tools/call",
      params: { name, arguments: args },
    })
    if (response?.error) {
      throw new Error(
        `COROS MCP ${name} error: ${response.error.message ?? JSON.stringify(response.error)}`
      )
    }
    const result = response?.result
    if (result?.isError) {
      throw new Error(
        `COROS MCP ${name} returned error: ${decodeToolText(result)}`
      )
    }
    return decodeToolText(result)
  }

  return { callTool }
}

export function parseSportRecordsText(text) {
  const records = []
  const headerPattern =
    /(?:^|\n)(\d+)\.\s+([^\n]+?)\s+—\s+(\d{4}-\d{2}-\d{2})\n/g
  const matches = [...text.matchAll(headerPattern)]
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]
    const start = match.index + match[0].length
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length
    const body = text.slice(start, end)

    const labelMatch = body.match(/LabelId:\s*(\d+)\s*\|\s*SportType:\s*(\d+)/)
    if (!labelMatch) continue

    const durationMatch = body.match(/Duration:\s*(\d+):(\d+)(?::(\d+))?/)
    let durationSec = 0
    if (durationMatch) {
      const [, a, b, c] = durationMatch
      durationSec = c
        ? Number(a) * 3600 + Number(b) * 60 + Number(c)
        : Number(a) * 60 + Number(b)
    }

    const distanceMatch = body.match(/Distance:\s*([\d.]+)\s*(km|m)\b/)
    const distanceKm = distanceMatch
      ? Number(distanceMatch[1]) / (distanceMatch[2] === "m" ? 1000 : 1)
      : 0

    records.push({
      labelId: labelMatch[1],
      sportType: Number(labelMatch[2]),
      date: match[3],
      type: match[2].trim(),
      durationSec,
      distanceKm,
    })
  }
  return records
}

export function parseActivitySummaryText(text) {
  const match = text.match(/Training Load:\s*(-?[\d.]+)/)
  return match ? Number(match[1]) : 0
}

const DAY_MS = 24 * 60 * 60 * 1000
const isoToUtcDate = (iso) => new Date(`${iso}T00:00:00Z`)
const utcDateToIso = (date) => date.toISOString().slice(0, 10)
const addDays = (iso, days) =>
  utcDateToIso(new Date(isoToUtcDate(iso).getTime() + days * DAY_MS))

export function todayInTimezone(timeZone = "Europe/Berlin", now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

const toCorosDate = (iso) => iso.replaceAll("-", "")

function* dateWindows(fromIso, toIso, chunkDays = 30) {
  let start = fromIso
  while (start <= toIso) {
    let end = addDays(start, chunkDays - 1)
    if (end > toIso) end = toIso
    yield [start, end]
    start = addDays(end, 1)
  }
}

export async function syncCorosActivities({
  store,
  full = false,
  now = new Date(),
  summaryDelayMs = 120,
  log = () => {},
}) {
  const tokens = await ensureFreshCorosTokens(store)
  const session = await createCorosMcpSession(tokens)

  const state = (await store.get(STATE_KEY, { type: "json" })) || {
    activities: {},
    daily: {},
    lastSyncDate: null,
  }
  state.activities ??= {}
  state.daily ??= {}

  const today = todayInTimezone("Europe/Berlin", now)
  const cutoff = ACTIVITY_SWITCH_DATE
  let from
  if (full || !state.lastSyncDate) {
    from = cutoff
  } else {
    from = addDays(state.lastSyncDate, -14)
    if (from < cutoff) from = cutoff
  }
  if (from > today) from = today

  const records = new Map()
  for (const [startIso, endIso] of dateWindows(from, today)) {
    log(`Querying COROS sport records ${startIso} → ${endIso}`)
    const text = await session.callTool("querySportRecords", {
      startDate: toCorosDate(startIso),
      endDate: toCorosDate(endIso),
      limit: 100,
    })
    for (const record of parseSportRecordsText(text)) {
      if (record.date >= cutoff) records.set(record.labelId, record)
    }
  }

  let newActivities = 0
  for (const record of records.values()) {
    if (state.activities[record.labelId]) continue
    try {
      const summaryText = await session.callTool("queryActivitySummary", {
        labelId: record.labelId,
        sportType: record.sportType,
      })
      state.activities[record.labelId] = {
        ...record,
        trainingLoad: parseActivitySummaryText(summaryText),
      }
      newActivities++
    } catch (err) {
      log(
        `Skipping activity ${record.labelId} (${record.date}): ${err.message}`
      )
    }
    if (summaryDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, summaryDelayMs))
    }
  }

  const daily = {}
  for (const activity of Object.values(state.activities)) {
    if (activity.date < cutoff) continue
    const entry = daily[activity.date] ?? {
      score: 0,
      meta: { activities: 0, km: 0, types: [] },
    }
    entry.score += Number(activity.trainingLoad) || 0
    entry.meta.activities += 1
    entry.meta.km = Math.round((entry.meta.km + activity.distanceKm) * 10) / 10
    if (activity.type && !entry.meta.types.includes(activity.type)) {
      entry.meta.types.push(activity.type)
    }
    daily[activity.date] = entry
  }

  state.daily = daily
  state.lastSyncDate = today
  state.updatedAt = new Date().toISOString()
  await store.set(STATE_KEY, JSON.stringify(state))

  return {
    daily,
    state,
    queriedRecords: records.size,
    newActivities,
    lastSyncDate: today,
  }
}
