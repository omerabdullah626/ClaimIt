import { formatTagId } from '../api'
import { CalendarIcon, GrommetIcon, LockIcon, PinIcon } from './Icons'

export default function PropertyTag({ item, onClaim, footerSlot }) {
  const isOpen = item.status === 'open'
  const canClaim = Boolean(onClaim) && !item.is_mine && isOpen

  return (
    <article className={`tag-card ${!isOpen ? 'tag-card-claimed' : ''}`}>
      <div className="tag-top">
        <div className="tag-head">
          <span className="tag-serial">
            <GrommetIcon size={14} />
            <span>{formatTagId(item.id)}</span>
            <span className="tag-sep" aria-hidden="true">·</span>
            <span className="tag-cat">{item.category}</span>
          </span>
          <div className="tag-badges">
            {item.is_mine && <span className="stamp stamp-mine">Your post</span>}
            <span className={`stamp ${isOpen ? 'stamp-open' : 'stamp-claimed'}`}>
              {isOpen ? 'Open' : 'Claimed'}
            </span>
          </div>
        </div>

        <h3 className="tag-title">{item.title}</h3>
        <p className="tag-desc">{item.description}</p>

        <div className="tag-meta">
          <span className="meta-item">
            <PinIcon />
            <span>{item.location}</span>
          </span>
          <span className="meta-item">
            <CalendarIcon />
            <span>{item.date_occurred}</span>
          </span>
        </div>
      </div>

      <div className="tag-perforation" aria-hidden="true" />

      <div className="tag-stub">
        {footerSlot ? (
          footerSlot
        ) : canClaim ? (
          <>
            <span className="stub-hint">
              <LockIcon size={14} />
              <span>Secret check · 3 tries</span>
            </span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onClaim(item)}>
              This is mine
            </button>
          </>
        ) : item.is_mine ? (
          <span className="stub-hint">
            <LockIcon size={14} />
            <span>{isOpen ? 'Waiting for owner claim' : 'Matched and claimed'}</span>
          </span>
        ) : (
          <span className="stub-hint">
            <span>Handover completed</span>
          </span>
        )}
      </div>
    </article>
  )
}
