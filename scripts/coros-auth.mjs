#!/usr/bin/env node
// One-time COROS OAuth bootstrap for the Dailies section.
// Registers a public OAuth client via dynamic client registration, runs the
// authorization-code + PKCE flow in the browser, and stores the resulting
// access/refresh tokens in Netlify Blobs (`dailies` store, key
// `coros/tokens.json`). The build refreshes the rotating refresh token on its
// own from then on.
//
// Usage: node scripts/coros-auth.mjs

import { createHash, randomBytes } from "node:crypto"
import { createServer } from "node:http"
import { spawn } from "node:child_process"
import { getStore } from "@netlify/blobs"

try {
  process.loadEnvFile?.()
} catch {
  // .env may be absent in CI; env vars can be supplied externally instead.
}

const SITE_ID = process.env.NETLIFY_SITE_ID
const ACCESS_TOKEN = process.env.NETLIFY_ACCESS_TOKEN
const PORT = Number(process.env.COROS_REDIRECT_PORT || 8765)
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`
const DISCOVERY_URL =
  "https://mcp.coros.com/.well-known/oauth-protected-resource/mcp"
const SCOPES = "openid mcp.tools offline_access"

if (!SITE_ID || !ACCESS_TOKEN) {
  console.error(
    "Missing NETLIFY_SITE_ID or NETLIFY_ACCESS_TOKEN in the environment/.env"
  )
  process.exit(1)
}

const base64url = (buffer) => buffer.toString("base64url")

async function fetchJson(url, options = {}) {
  const res = await fetch(url, options)
  const text = await res.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = text
  }
  if (!res.ok) {
    throw new Error(
      `${options.method || "GET"} ${url} failed: ${res.status} ${text.slice(0, 500)}`
    )
  }
  return body
}

async function registerClient(registrationEndpoint) {
  const payload = {
    client_name: "galiarmero.dev dailies",
    redirect_uris: [REDIRECT_URI],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    scope: SCOPES,
  }
  try {
    return await fetchJson(registrationEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  } catch (err) {
    // Some registries reject a scope field in client metadata; retry without.
    console.warn("Registration with scope failed, retrying without scope...")
    delete payload.scope
    return fetchJson(registrationEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  }
}

function waitForCallback(expectedState) {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
      if (url.pathname !== "/callback") {
        res.writeHead(404).end("Not found")
        return
      }
      const error = url.searchParams.get("error")
      const code = url.searchParams.get("code")
      const state = url.searchParams.get("state")
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
      if (error || !code || state !== expectedState) {
        res.end(
          "<h2>COROS authorization failed.</h2><p>You can close this window and check the terminal.</p>"
        )
        server.close()
        reject(new Error(error || "Invalid callback (state/code mismatch)"))
        return
      }
      res.end(
        "<h2>COROS connected.</h2><p>You can close this window and return to the terminal.</p>"
      )
      server.close()
      resolve(code)
    })
    server.on("error", reject)
    server.listen(PORT, "127.0.0.1")
  })
}

async function main() {
  console.log("Discovering COROS OAuth configuration...")
  const resourceMeta = await fetchJson(DISCOVERY_URL, {
    headers: { Accept: "application/json" },
  })
  const authServer = resourceMeta.authorization_servers?.[0]
  if (!authServer) throw new Error("No authorization_servers in metadata")
  const asMeta = await fetchJson(
    `${authServer}/.well-known/oauth-authorization-server`,
    { headers: { Accept: "application/json" } }
  )
  console.log("Issuer:", asMeta.issuer, "| Resource:", resourceMeta.resource)

  console.log("Registering OAuth client (DCR)...")
  const client = await registerClient(asMeta.registration_endpoint)
  console.log("client_id:", client.client_id)

  const codeVerifier = base64url(randomBytes(48))
  const codeChallenge = base64url(
    createHash("sha256").update(codeVerifier).digest()
  )
  const state = base64url(randomBytes(24))

  const authUrl = new URL(asMeta.authorization_endpoint)
  authUrl.searchParams.set("response_type", "code")
  authUrl.searchParams.set("client_id", client.client_id)
  authUrl.searchParams.set("redirect_uri", REDIRECT_URI)
  authUrl.searchParams.set("scope", SCOPES)
  authUrl.searchParams.set("state", state)
  authUrl.searchParams.set("code_challenge", codeChallenge)
  authUrl.searchParams.set("code_challenge_method", "S256")
  if (resourceMeta.resource) {
    authUrl.searchParams.set("resource", resourceMeta.resource)
  }

  console.log("\nOpen this URL in your browser and authorize COROS access:\n")
  console.log(authUrl.toString())
  console.log("\nWaiting for callback on", REDIRECT_URI, "...\n")

  if (process.platform === "darwin") {
    spawn("open", [authUrl.toString()], {
      stdio: "ignore",
      detached: true,
    }).unref()
  }

  const code = await waitForCallback(state)

  console.log("Exchanging authorization code for tokens...")
  const tokenBody = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT_URI,
    client_id: client.client_id,
    code_verifier: codeVerifier,
  })
  if (resourceMeta.resource) {
    tokenBody.set("resource", resourceMeta.resource)
  }
  const tokens = await fetchJson(asMeta.token_endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: tokenBody.toString(),
  })

  if (!tokens.access_token || !tokens.refresh_token) {
    throw new Error(
      `Token response did not include access_token/refresh_token: ${JSON.stringify(tokens).slice(0, 400)}`
    )
  }

  const expiresIn = Number(tokens.expires_in) || 30 * 24 * 60 * 60
  const stored = {
    clientId: client.client_id,
    tokenEndpoint: asMeta.token_endpoint,
    authorizationServer: authServer,
    resource: resourceMeta.resource,
    scope: tokens.scope,
    tokenType: tokens.token_type,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + expiresIn * 1000,
    updatedAt: new Date().toISOString(),
  }

  const store = getStore({
    name: "dailies",
    siteID: SITE_ID,
    token: ACCESS_TOKEN,
    consistency: "strong",
  })
  await store.set("coros/tokens.json", JSON.stringify(stored, null, 2))

  console.log(
    "\nSaved COROS tokens to Netlify Blobs (dailies/coros/tokens.json)."
  )
  console.log(
    `Access token expires: ${new Date(stored.expiresAt).toISOString()}`
  )
  console.log(
    `Add to Netlify env: COROS_CLIENT_ID=${client.client_id} (also stored in the token blob).`
  )
}

main().catch((err) => {
  console.error("\nCOROS auth failed:", err.message)
  process.exit(1)
})
