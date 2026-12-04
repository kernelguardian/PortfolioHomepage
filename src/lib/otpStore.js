import { createClient } from '@vercel/edge-config'

const EDGE_CONFIG_KEY = 'otp_messages'
const EDGE_CONFIG_ID = 'ecfg_zwz4hjqj3njpihol6fsquctuzcyh'

const edgeConfig = createClient(process.env.EDGE_CONFIG)

export async function addMessage(payload) {
  const messages = await getRecentMessages()

  messages.unshift({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    payload,
    timestamp: Date.now(),
  })

  // Keep only messages from last 2 minutes
  const twoMinutesAgo = Date.now() - 2 * 60 * 1000
  const filtered = messages.filter((m) => m.timestamp >= twoMinutesAgo)

  if (!process.env.VERCEL_API_TOKEN) {
    throw new Error(
      'VERCEL_API_TOKEN env variable not set for this deployment environment',
    )
  }

  let res = await writeItem('upsert', filtered)

  // Vercel rejects upsert on a key that doesn't exist yet; create it instead
  if (res.status === 404) {
    res = await writeItem('create', filtered)
  }

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Edge Config write failed: ${err}`)
  }
}

// Write via Vercel REST API (Edge Config SDK is read-only)
function writeItem(operation, value) {
  // Team-owned Edge Configs need the team id on the REST call
  const teamQuery = process.env.VERCEL_TEAM_ID
    ? `?teamId=${encodeURIComponent(process.env.VERCEL_TEAM_ID)}`
    : ''

  return fetch(
    `https://api.vercel.com/v1/edge-config/${EDGE_CONFIG_ID}/items${teamQuery}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${process.env.VERCEL_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        items: [{ operation, key: EDGE_CONFIG_KEY, value }],
      }),
    },
  )
}

export async function getRecentMessages() {
  try {
    const messages = await edgeConfig.get(EDGE_CONFIG_KEY)
    if (!Array.isArray(messages)) return []

    const twoMinutesAgo = Date.now() - 2 * 60 * 1000
    return messages.filter((m) => m.timestamp >= twoMinutesAgo)
  } catch {
    return []
  }
}
