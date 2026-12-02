import { useCallback, useEffect, useState } from 'react'
import { api, formatError, mapFieldErrors } from '../api'
import { PlusIcon } from './Icons'
import PropertyTag from './PropertyTag'

export default function MyPostsView({ onGoPost, onMutated, onUnauthorized }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmId, setConfirmId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({ title: '', description: '', location: '' })
  const [editErrs, setEditErrs] = useState({})
  const [editBanner, setEditBanner] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const res = await api('/items/mine')
    if (res.status === 401) {
      onUnauthorized()
      return
    }
    if (!res.ok) {
      setError(formatError(res, 'Could not load your posts.'))
    } else {
      setItems(Array.isArray(res.data) ? res.data : [])
    }
    setLoading(false)
  }, [onUnauthorized])

  useEffect(() => {
    let active = true
    ;(async () => {
      const res = await api('/items/mine')
      if (!active) return
      if (res.status === 401) {
        onUnauthorized()
        return
      }
      if (!res.ok) {
        setError(formatError(res, 'Could not load your posts.'))
      } else {
        setItems(Array.isArray(res.data) ? res.data : [])
      }
      setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [onUnauthorized])

  function startEdit(item) {
    setConfirmId(null)
    setEditingId(item.id)
    setEditForm({
      title: item.title,
      description: item.description,
      location: item.location,
    })
    setEditErrs({})
    setEditBanner('')
    setNotice('')
  }

  function cancelEdit() {
    setEditingId(null)
    setEditErrs({})
    setEditBanner('')
  }

  async function saveEdit(e, itemId) {
    e.preventDefault()
    setSavingEdit(true)
    setEditErrs({})
    setEditBanner('')

    try {
      const res = await api(`/items/${itemId}`, 'PUT', {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        location: editForm.location.trim(),
      })
      if (res.status === 401) {
        onUnauthorized()
        return
      }
      if (!res.ok) {
        const mapped = mapFieldErrors(res.details)
        setEditErrs(mapped)
        if (Object.keys(mapped).length === 0) {
          setEditBanner(formatError(res, 'Could not update item.'))
        }
        return
      }

      setItems((prev) => prev.map((it) => (it.id === itemId ? res.data : it)))
      setEditingId(null)
      setNotice('Updated item details.')
      onMutated()
    } finally {
      setSavingEdit(false)
    }
  }

  async function confirmDelete(item) {
    setDeletingId(item.id)
    setNotice('')
    setError('')
    try {
      const res = await api(`/items/${item.id}`, 'DELETE')
      if (res.status === 401) {
        onUnauthorized()
        return
      }
      if (!res.ok) {
        setError(formatError(res, 'Could not delete item.'))
        return
      }
      setConfirmId(null)
      setItems((prev) => prev.filter((it) => it.id !== item.id))
      setNotice(`Deleted "${item.title}".`)
      onMutated()
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section aria-labelledby="mine-heading">
      <div className="view-header">
        <div>
          <h1 id="mine-heading" className="view-title">My posts</h1>
          <p className="view-subtitle">
            Items you posted. Edit public details or delete a tag once the item has been returned.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onGoPost}>
          <PlusIcon size={16} />
          <span>Post found item</span>
        </button>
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
        <div className="tag-grid" aria-busy="true" aria-label="Loading your posts">
          {[1, 2].map((n) => (
            <div key={n} className="tag-card tag-skeleton">
              <div className="skel-line skel-sm" />
              <div className="skel-line skel-lg" />
              <div className="skel-line skel-md" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="empty-box">
          <h2>You haven&apos;t posted any items yet</h2>
          <p>Found something on campus? Post a tag with a secret detail to verify the owner.</p>
          <button type="button" className="btn btn-primary" onClick={onGoPost}>
            Post found item
          </button>
        </div>
      ) : (
        <div className="tag-grid">
          {items.map((item) => {
            const isEditing = editingId === item.id
            const isConfirming = confirmId === item.id
            const isDeleting = deletingId === item.id

            return (
              <PropertyTag
                key={item.id}
                item={item}
                footerSlot={
                  isEditing ? (
                    <form className="inline-edit-form" onSubmit={(e) => saveEdit(e, item.id)} noValidate>
                      {editBanner && (
                        <div className="alert alert-error" role="alert">
                          {editBanner}
                        </div>
                      )}
                      <div className="field">
                        <label htmlFor={`edit-title-${item.id}`}>Title</label>
                        <input
                          id={`edit-title-${item.id}`}
                          type="text"
                          value={editForm.title}
                          onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                          aria-invalid={Boolean(editErrs.title)}
                        />
                        {editErrs.title && <p className="field-error" role="alert">{editErrs.title}</p>}
                      </div>
                      <div className="field">
                        <label htmlFor={`edit-loc-${item.id}`}>Location</label>
                        <input
                          id={`edit-loc-${item.id}`}
                          type="text"
                          value={editForm.location}
                          onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                          aria-invalid={Boolean(editErrs.location)}
                        />
                        {editErrs.location && <p className="field-error" role="alert">{editErrs.location}</p>}
                      </div>
                      <div className="field">
                        <label htmlFor={`edit-desc-${item.id}`}>Description</label>
                        <textarea
                          id={`edit-desc-${item.id}`}
                          rows={2}
                          value={editForm.description}
                          onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                          aria-invalid={Boolean(editErrs.description)}
                        />
                        {editErrs.description && <p className="field-error" role="alert">{editErrs.description}</p>}
                      </div>
                      <div className="stub-actions">
                        <button type="submit" className="btn btn-primary btn-sm" disabled={savingEdit}>
                          {savingEdit ? 'Saving…' : 'Save changes'}
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={cancelEdit}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : isConfirming ? (
                    <div className="confirm-bar" role="alert">
                      <span className="confirm-text">Delete this post permanently?</span>
                      <div className="stub-actions">
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={isDeleting}
                          onClick={() => confirmDelete(item)}
                        >
                          {isDeleting ? 'Deleting…' : 'Confirm delete'}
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
                      <span className="stub-hint">
                        {item.status === 'open' ? 'Awaiting owner claim' : 'Claimed'}
                      </span>
                      <div className="stub-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => startEdit(item)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => {
                            setEditingId(null)
                            setConfirmId(item.id)
                          }}
                        >
                          Delete
                        </button>
                      </div>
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
