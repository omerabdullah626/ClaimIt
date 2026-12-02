import { useState } from 'react'
import { api, CATEGORIES, formatError, mapFieldErrors } from '../api'
import { BackIcon, CheckIcon, LockIcon } from './Icons'

function todayISO() {
  const now = new Date()
  const tzOffset = now.getTimezoneOffset() * 60000
  return new Date(now.getTime() - tzOffset).toISOString().slice(0, 10)
}

export default function PostItemView({ onPosted, onBack, onUnauthorized }) {
  const emptyForm = {
    category: 'Electronics',
    title: '',
    description: '',
    location: '',
    date_occurred: todayISO(),
    secret_detail: '',
    contact_phone: '',
  }

  const [form, setForm] = useState(emptyForm)
  const [fieldErrs, setFieldErrs] = useState({})
  const [bannerErr, setBannerErr] = useState('')
  const [successItem, setSuccessItem] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  function updateField(key) {
    return (e) => {
      setForm({ ...form, [key]: e.target.value })
      if (fieldErrs[key]) {
        setFieldErrs({ ...fieldErrs, [key]: '' })
      }
      if (bannerErr) setBannerErr('')
    }
  }

  async function submit(e) {
    e.preventDefault()
    setFieldErrs({})
    setBannerErr('')
    setSuccessItem(null)
    setSubmitting(true)

    try {
      const res = await api('/items', 'POST', {
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
        location: form.location.trim(),
        secret_detail: form.secret_detail.trim(),
        contact_phone: form.contact_phone.trim(),
      })

      if (res.status === 401) {
        onUnauthorized()
        return
      }

      if (!res.ok) {
        const mapped = mapFieldErrors(res.details)
        setFieldErrs(mapped)
        if (Object.keys(mapped).length === 0) {
          setBannerErr(formatError(res, 'Could not post item. Check your details and try again.'))
        } else {
          setBannerErr('Please fix the highlighted fields below.')
        }
        return
      }

      setSuccessItem(res.data)
      setForm({ ...emptyForm, date_occurred: todayISO() })
      onPosted()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="narrow-col" aria-labelledby="post-heading">
      <div className="back-row">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <BackIcon size={16} />
          <span>Back to items</span>
        </button>
      </div>

      <div className="panel">
        <h1 id="post-heading" className="view-title">Post a found item</h1>
        <p className="view-subtitle">
          Fill out the public tag so the owner recognizes it, then seal one secret word and your phone number in the stub.
        </p>

        {successItem && (
          <div className="alert alert-success" role="status">
            <div className="alert-row">
              <span className="inline-flex-center">
                <CheckIcon size={16} />
                <span>Posted &ldquo;{successItem.title}&rdquo;. Your phone stays hidden until the owner guesses your secret.</span>
              </span>
              <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
                View catalog
              </button>
            </div>
          </div>
        )}

        {bannerErr && (
          <div className="alert alert-error" role="alert">
            {bannerErr}
          </div>
        )}

        <form onSubmit={submit} noValidate>
          <fieldset className="form-group">
            <legend className="group-legend">Public tag (visible on campus)</legend>

            <div className="field-row-2">
              <div className="field">
                <label htmlFor="post-category">Category</label>
                <select
                  id="post-category"
                  name="category"
                  value={form.category}
                  onChange={updateField('category')}
                  aria-invalid={Boolean(fieldErrs.category)}
                  aria-describedby={fieldErrs.category ? 'err-post-category' : undefined}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {fieldErrs.category && (
                  <p id="err-post-category" className="field-error" role="alert">{fieldErrs.category}</p>
                )}
              </div>

              <div className="field">
                <label htmlFor="post-date">Date found</label>
                <input
                  id="post-date"
                  name="date_occurred"
                  type="date"
                  value={form.date_occurred}
                  onChange={updateField('date_occurred')}
                  aria-invalid={Boolean(fieldErrs.date_occurred)}
                  aria-describedby={fieldErrs.date_occurred ? 'err-post-date' : undefined}
                />
                {fieldErrs.date_occurred && (
                  <p id="err-post-date" className="field-error" role="alert">{fieldErrs.date_occurred}</p>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="post-title">Item name</label>
              <input
                id="post-title"
                name="title"
                type="text"
                value={form.title}
                onChange={updateField('title')}
                placeholder="e.g. Black earbuds case"
                aria-invalid={Boolean(fieldErrs.title)}
                aria-describedby={fieldErrs.title ? 'err-post-title' : undefined}
              />
              {fieldErrs.title && (
                <p id="err-post-title" className="field-error" role="alert">{fieldErrs.title}</p>
              )}
            </div>

            <div className="field">
              <label htmlFor="post-location">Where you found it</label>
              <input
                id="post-location"
                name="location"
                type="text"
                value={form.location}
                onChange={updateField('location')}
                placeholder="e.g. Library 2nd floor desk"
                aria-invalid={Boolean(fieldErrs.location)}
                aria-describedby={fieldErrs.location ? 'err-post-location' : undefined}
              />
              {fieldErrs.location && (
                <p id="err-post-location" className="field-error" role="alert">{fieldErrs.location}</p>
              )}
            </div>

            <div className="field">
              <label htmlFor="post-description">Public description</label>
              <textarea
                id="post-description"
                name="description"
                rows={3}
                value={form.description}
                onChange={updateField('description')}
                placeholder="Describe colour, brand, or state — do NOT write the secret detail here."
                aria-invalid={Boolean(fieldErrs.description)}
                aria-describedby={fieldErrs.description ? 'err-post-description' : 'hint-post-description'}
              />
              {fieldErrs.description ? (
                <p id="err-post-description" className="field-error" role="alert">{fieldErrs.description}</p>
              ) : (
                <p id="hint-post-description" className="field-hint">
                  Keep your verification secret out of this box.
                </p>
              )}
            </div>
          </fieldset>

          <div className="form-perforation" aria-hidden="true" />

          <fieldset className="form-group form-group-stub">
            <legend className="group-legend">
              <LockIcon size={14} />
              <span>Sealed stub (encrypted &amp; hidden)</span>
            </legend>

            <div className="field">
              <label htmlFor="post-secret">One-word secret detail</label>
              <input
                id="post-secret"
                name="secret_detail"
                type="text"
                value={form.secret_detail}
                onChange={updateField('secret_detail')}
                placeholder="e.g. dinosaur"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrs.secret_detail)}
                aria-describedby={fieldErrs.secret_detail ? 'err-post-secret' : 'hint-post-secret'}
              />
              {fieldErrs.secret_detail ? (
                <p id="err-post-secret" className="field-error" role="alert">{fieldErrs.secret_detail}</p>
              ) : (
                <p id="hint-post-secret" className="field-hint">
                  Pick one memorable word (a sticker, keychain, or note inside). Claimants get 3 tries.
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="post-phone">Your phone number</label>
              <input
                id="post-phone"
                name="contact_phone"
                type="tel"
                value={form.contact_phone}
                onChange={updateField('contact_phone')}
                placeholder="e.g. 0300 1234567"
                aria-invalid={Boolean(fieldErrs.contact_phone)}
                aria-describedby={fieldErrs.contact_phone ? 'err-post-phone' : 'hint-post-phone'}
              />
              {fieldErrs.contact_phone ? (
                <p id="err-post-phone" className="field-error" role="alert">{fieldErrs.contact_phone}</p>
              ) : (
                <p id="hint-post-phone" className="field-hint">
                  7–20 characters (digits, spaces, + or -). Shown only after a correct secret guess.
                </p>
              )}
            </div>
          </fieldset>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Posting item…' : 'Post found item'}
          </button>
        </form>
      </div>
    </section>
  )
}
