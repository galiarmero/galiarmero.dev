#!/usr/bin/env node
// Local maintenance script: sync COROS activities + Training Load into
// Netlify Blobs (dailies/coros/state.json). Use --full for the initial
// backfill from ACTIVITY_SWITCH_DATE, otherwise it syncs the last ~14 days.
//
// Usage: node scripts/coros-sync.mjs [--full]

import {
  getDailiesStore,
  syncCorosActivities,
} from "../src/utils/dailies/coros-core.mjs"

try {
  process.loadEnvFile?.()
} catch {
  // ignore missing .env; env vars may come from the shell
}

const full = process.argv.includes("--full")

const store = getDailiesStore({
  siteID: process.env.NETLIFY_SITE_ID,
  token: process.env.NETLIFY_ACCESS_TOKEN,
})

const result = await syncCorosActivities({
  store,
  full,
  log: (message) => console.log(message),
})

console.log(
  JSON.stringify(
    {
      lastSyncDate: result.lastSyncDate,
      queriedRecords: result.queriedRecords,
      newActivities: result.newActivities,
      totalActivities: Object.keys(result.state.activities).length,
      daysWithLoad: Object.keys(result.daily).length,
    },
    null,
    2
  )
)
