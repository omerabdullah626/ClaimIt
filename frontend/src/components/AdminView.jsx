import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, formatError } from '../api'
import { SearchIcon, ShieldIcon } from './Icons'
import PropertyTag from './PropertyTag'

export default function AdminView({ onMutated, onUnauthorized }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [confirmId, setConfirmId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const res = await api('/admin/items')
    if (res.status === 401) {
      onUnauthorized()
      return
    }
    if (!res.ok) {
      setError(formatError(res, 'Could not load admin item list.'))
    } else {
      setItems(Array.isArray(res.data) ? res.data : [])
    }
    setLoading(false)
  }, [onUnauthorized])

  useEffect(() => {
    let active = true
    ;(async () => {
      const res = await api('/admin/items')
      if (!active) return
      if (res.status === 401) {
        onUnauthorized()
        return
      }
      if (!res.ok) {
        setError(formatError(res, 'Could not load admin item list.'))
      } else {
        setItems(Array.isArray(res.data) ? res.data : [])
      }
      setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [onUnauthorized])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.location.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q)
    )
  }, [items, query])

  async function removeItem(item) {
    setDeletingId(item.id)
    setError('')
    setNotice('')
    try {
      const res = await api(`/admin/items/${item.id}`, 'DELETE')
      if (res.status === 401) {
        onUnauthorized()
        return
      }
      if (!res.ok) {
        setError(formatError(res, 'Could not remove item.'))
        return
      }
      setConfirmId(null)
      setItems((prev) => prev.filter((it) => it.id !== item.id))
      setNotice(`Removed "${item.title}" (#${String(item.id).padStart(3, '0')}).`)
      onMutated()
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section aria-labelledby="admin-heading">
      <div className="view-header">
        <div>
          <h1 id="admin-heading" className="view-title">Admin moderation</h1>
          <p className="view-subtitle">
            Review all campus postings and remove spam or resolved tags.
          </p>
        </div>
        <div className="privacy-pill">
          <ShieldIcon size={15} />
          <span>Public fields only — secrets and phones stay hidden</span>
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-wrap">
          <span className="search-icon">
            <SearchIcon size={16} />
          </span>
          <label htmlFor="admin-search" className="sr-only">
            Filter all items
          </label>
          <input
            id="admin-search"
            type="search"
            className="search-input"
            placeholder="Filter by title, location, or category…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <span className="count-label">{filtered.length} {filtered.length === 1 ? 'item' : 'items'}</span>
      </div>

      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={load}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="tag-grid" aria-busy="true" aria-label="Loading admin items">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="tag-card tag-skeleton">
              <div className="skel-line skel-sm" />
              <div className="skel-line skel-lg" />
              <div className="skel-line skel-md" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-box">
          <h2>{items.length === 0 ? 'No items in the system' : 'No items match this filter'}</h2>
          <p>{items.length === 0 ? 'There are currently no posted tags to moderate.' : 'Clear the search box to inspect all items.'}</p>
        </div>
      ) : (
        <div className="tag-grid">
          {filtered.map((item) => {
            const isConfirming = confirmId === item.id
            const isDeleting = deletingId === item.id
            return (
              <PropertyTag
                key={item.id}
                item={item}
                footerSlot={
                  isConfirming ? (
                    <div className="confirm-bar" role="alert">
                      <span className="confirm-text">Remove this item?</span>
                      <div className="stub-actions">
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={isDeleting}
                          onClick={() => removeItem(item)}
                        >
                          {isDeleting ? 'Removing…' : 'Confirm remove'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={isDeleting}
                          onClick={() => setConfirmId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="stub-hint">Admin action</span>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => setConfirmId(item.id)}
                      >
                        Delete item
                      </button>
                    </>
                  )
                }
              />
            )
          })}
        </div>
      )}
    </section>
  )
}
