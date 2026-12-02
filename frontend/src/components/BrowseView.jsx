import { useMemo, useState } from 'react'
import { CATEGORIES } from '../api'
import { PlusIcon, SearchIcon } from './Icons'
import PropertyTag from './PropertyTag'

export default function BrowseView({ items, loading, error, onRetry, onClaim, onGoPost }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [openOnly, setOpenOnly] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      if (openOnly && item.status !== 'open') return false
      if (category !== 'All' && item.category !== category) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      )
    })
  }, [items, query, category, openOnly])

  const hasFilters = query.trim() !== '' || category !== 'All' || openOnly

  return (
    <section aria-labelledby="browse-heading">
      <div className="view-header">
        <div>
          <h1 id="browse-heading" className="view-title">Found on campus</h1>
          <p className="view-subtitle">
            Spot your item, tap <strong>This is mine</strong>, and enter the one-word secret detail to unseal the finder&apos;s phone number.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onGoPost}>
          <PlusIcon size={16} />
          <span>Post found item</span>
        </button>
      </div>

      <div className="filter-bar">
        <div className="search-wrap">
          <span className="search-icon">
            <SearchIcon size={16} />
          </span>
          <label htmlFor="browse-search" className="sr-only">
            Search found items
          </label>
          <input
            id="browse-search"
            type="search"
            className="search-input"
            placeholder="Search by item, place, or description…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <label className="toggle-check">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => setOpenOnly(e.target.checked)}
          />
          <span>Open only</span>
        </label>
      </div>

      <div className="chip-rail" role="group" aria-label="Filter by category">
        {['All', ...CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            className={`chip ${category === cat ? 'chip-active' : ''}`}
            aria-pressed={category === cat}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="tag-grid" aria-busy="true" aria-label="Loading items">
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
          {items.length === 0 ? (
            <>
              <h2>No found items posted yet</h2>
              <p>If you picked something up on campus, post a tag so the owner can claim it.</p>
              <button type="button" className="btn btn-primary" onClick={onGoPost}>
                Post found item
              </button>
            </>
          ) : (
            <>
              <h2>No items match your filter</h2>
              <p>Try clearing your search or switching back to all categories.</p>
              {hasFilters && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setQuery('')
                    setCategory('All')
                    setOpenOnly(false)
                  }}
                >
                  Clear filters
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="tag-grid">
          {filtered.map((item) => (
            <PropertyTag key={item.id} item={item} onClaim={onClaim} />
          ))}
        </div>
      )}
    </section>
  )
}
