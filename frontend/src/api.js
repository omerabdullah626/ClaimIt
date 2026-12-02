export const CATEGORIES = [
  'Electronics',
  'ID Cards',
  'Keys',
  'Bags',
  'Books',
  'Clothing',
  'Other',
]

export async function api(path, method = 'GET', body) {
  try {
    const res = await fetch('/api/v1' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    })
    const raw = await res.text()
    let json = {}
    if (raw) {
      try {
        json = JSON.parse(raw)
      } catch {
        json = {}
      }
    }
    return {
      status: res.status,
      ok: res.ok,
      data: json.data ?? null,
      error: json.error || (!res.ok ? `Request failed (${res.status})` : ''),
      details: Array.isArray(json.details) ? json.details : [],
    }
  } catch {
    return {
      status: 0,
      ok: false,
      data: null,
      error: 'Could not reach the server. Check your connection and try again.',
      details: [],
    }
  }
}

export function formatError(res, fallback = 'Request could not be completed.') {
  if (!res) return fallback
  if (res.details && res.details.length > 0) {
    return res.details.map((d) => `${d.field}: ${d.message}`).join('; ')
  }
  return res.error || fallback
}

export function mapFieldErrors(details) {
  const out = {}
  if (!Array.isArray(details)) return out
  for (const d of details) {
    if (d && d.field && !out[d.field]) {
      out[d.field] = d.message
    }
  }
  return out
}

export function formatTagId(id) {
  return '#' + String(id).padStart(3, '0')
}
