import { useState } from 'react'
import { api, formatError, mapFieldErrors } from '../api'
import { CheckIcon } from './Icons'

export default function PasswordView({ onUnauthorized }) {
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [fieldErrs, setFieldErrs] = useState({})
  const [bannerErr, setBannerErr] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setFieldErrs({})
    setBannerErr('')
    setSuccess('')
    setSubmitting(true)

    try {
      const res = await api('/auth/password', 'PATCH', {
        old_password: oldPassword,
        new_password: newPassword,
      })

      if (res.status === 401) {
        onUnauthorized()
        return
      }

      if (!res.ok) {
        const mapped = mapFieldErrors(res.details)
        setFieldErrs(mapped)
        if (Object.keys(mapped).length === 0) {
          setBannerErr(formatError(res, 'Could not change password.'))
        }
        return
      }

      setOldPassword('')
      setNewPassword('')
      setSuccess('Your password has been updated.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="narrow-col" aria-labelledby="pw-heading">
      <div className="panel">
        <h1 id="pw-heading" className="view-title">Change password</h1>
        <p className="view-subtitle">
          Enter your current password and choose a new one (8–64 characters).
        </p>

        {success && (
          <div className="alert alert-success" role="status">
            <span className="inline-flex-center">
              <CheckIcon size={16} />
              <span>{success}</span>
            </span>
          </div>
        )}

        {bannerErr && (
          <div className="alert alert-error" role="alert">
            {bannerErr}
          </div>
        )}

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="pw-old">Current password</label>
            <input
              id="pw-old"
              name="old_password"
              type="password"
              autoComplete="current-password"
              value={oldPassword}
              onChange={(e) => {
                setOldPassword(e.target.value)
                if (fieldErrs.old_password) setFieldErrs({ ...fieldErrs, old_password: '' })
              }}
              aria-invalid={Boolean(fieldErrs.old_password)}
              aria-describedby={fieldErrs.old_password ? 'err-pw-old' : undefined}
            />
            {fieldErrs.old_password && (
              <p id="err-pw-old" className="field-error" role="alert">{fieldErrs.old_password}</p>
            )}
          </div>

          <div className="field">
            <label htmlFor="pw-new">New password</label>
            <input
              id="pw-new"
              name="new_password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value)
                if (fieldErrs.new_password) setFieldErrs({ ...fieldErrs, new_password: '' })
              }}
              placeholder="At least 8 characters"
              aria-invalid={Boolean(fieldErrs.new_password)}
              aria-describedby={fieldErrs.new_password ? 'err-pw-new' : 'hint-pw-new'}
            />
            {fieldErrs.new_password ? (
              <p id="err-pw-new" className="field-error" role="alert">{fieldErrs.new_password}</p>
            ) : (
              <p id="hint-pw-new" className="field-hint">8–64 characters.</p>
            )}
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Updating…' : 'Update password'}
          </button>
        </form>
      </div>
    </section>
  )
}
