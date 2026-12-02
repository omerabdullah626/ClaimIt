import { useEffect, useState } from 'react'

const POLL_INTERVAL_MS = 10000
const TIMEOUT_MS = 4000

export default function Heartbeat() {
  const [status, setStatus] = useState({
    state: 'checking',
    hostname: '',
    ms: null,
    httpStatus: null,
  })

  useEffect(() => {
    let active = true
    let timerId = null
    let currentController = null

    async function check() {
      if (!active) return
      const controller = new AbortController()
      currentController = controller
      const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS)
      const started = performance.now()

      try {
        const res = await fetch('/api/v1/health', {
          method: 'GET',
          credentials: 'same-origin',
          signal: controller.signal,
        })
        const elapsed = Math.max(1, Math.round(performance.now() - started))
        const raw = await res.text()
        let json = null
        try {
          json = raw ? JSON.parse(raw) : null
        } catch {
          json = null
        }

        if (!active) return

        if (res.ok && json && json.success && json.data) {
          if (json.data.db_reachable === true) {
            setStatus({
              state: 'up',
              hostname: json.data.hostname || 'api',
              ms: elapsed,
              httpStatus: res.status,
            })
          } else {
            setStatus({
              state: 'degraded',
              hostname: json.data.hostname || 'api',
              ms: elapsed,
              httpStatus: res.status,
            })
          }
        } else {
          setStatus({
            state: 'down',
            hostname: '',
            ms: null,
            httpStatus: res.status || null,
          })
        }
      } catch {
        if (!active) return
        setStatus({
          state: 'down',
          hostname: '',
          ms: null,
          httpStatus: null,
        })
      } finally {
        clearTimeout(timeoutId)
        if (active) {
          timerId = setTimeout(check, POLL_INTERVAL_MS)
        }
      }
    }

    check()

    return () => {
      active = false
      if (timerId) clearTimeout(timerId)
      if (currentController) currentController.abort()
    }
  }, [])

  let hostPart = ''
  let tailPart = 'Checking…'
  let title = 'Checking API health'

  if (status.state === 'up') {
    hostPart = status.hostname || 'api'
    tailPart = `${status.ms} ms`
    title = `Service up on ${hostPart} (${status.ms} ms round-trip, database reachable)`
  } else if (status.state === 'degraded') {
    hostPart = status.hostname || ''
    tailPart = 'DB degraded'
    title = 'API responded, but database is not reachable'
  } else if (status.state === 'down') {
    tailPart = status.httpStatus ? `Down (${status.httpStatus})` : 'Offline'
    title = status.httpStatus
      ? `Health check returned HTTP ${status.httpStatus}`
      : 'Health check timed out or failed to connect'
  }

  return (
    <div
      className={`heartbeat heartbeat-${status.state}`}
      role="status"
      aria-live="polite"
      title={title}
      data-heartbeat-state={status.state}
    >
      <span className="heartbeat-dot" aria-hidden="true" />
      {hostPart && (
        <>
          <span className="heartbeat-host">{hostPart}</span>
          <span className="heartbeat-sep" aria-hidden="true">·</span>
        </>
      )}
      <span className="heartbeat-tail">{tailPart}</span>
    </div>
  )
}
