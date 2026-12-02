import { useState } from 'react'
import { api, formatError, mapFieldErrors } from '../api'
import Heartbeat from './Heartbeat'
import { GrommetIcon, LockIcon, ShieldIcon, TagMarkIcon } from './Icons'

export default function AuthView({ onDone, notice }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ username: '', email: '', password: '' })
  const [fieldErrs, setFieldErrs] = useState({})
  const [bannerErr, setBannerErr] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function switchMode(next) {
    setMode(next)
    setFieldErrs({})
    setBannerErr('')
  }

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
    setSubmitting(true)

    try {
      if (mode === 'register') {
        const reg = await api('/auth/register', 'POST', {
          username: form.username.trim(),
          email: form.email.trim(),
          password: form.password,
        })
        if (!reg.ok) {
          const mapped = mapFieldErrors(reg.details)
          setFieldErrs(mapped)
          if (Object.keys(mapped).length === 0 || reg.error !== 'Validation failed') {
            setBannerErr(reg.error || formatError(reg, 'Could not create account.'))
          }
          return
        }
      }

      const login = await api('/auth/login', 'POST', {
        username: form.username.trim(),
        password: form.password,
      })

      if (!login.ok) {
        if (login.status === 429) {
          setBannerErr('Too many login attempts. Wait a minute before trying again.')
        } else if (login.status === 401) {
          setBannerErr('Incorrect username or password. Check both and try again.')
        } else {
          const mapped = mapFieldErrors(login.details)
          setFieldErrs(mapped)
          setBannerErr(formatError(login, 'Could not log in.'))
        }
        return
      }

      await onDone()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <span className="brand-mark">
              <TagMarkIcon size={20} />
              <span className="brand-name">ClaimIt</span>
            </span>
            <span className="brand-tagline">Lost it? ClaimIt.</span>
          </div>
          <Heartbeat />
        </div>
      </header>

      <main className="container auth-container">
        <div className="auth-split">
          <section className="panel auth-panel" aria-labelledby="auth-heading">
            <div className="segmented" role="tablist" aria-label="Account access">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={`seg-btn ${mode === 'login' ? 'seg-active' : ''}`}
                onClick={() => switchMode('login')}
              >
                Log in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={`seg-btn ${mode === 'register' ? 'seg-active' : ''}`}
                onClick={() => switchMode('register')}
              >
                Register
              </button>
            </div>

            <h1 id="auth-heading" className="auth-title">
              {mode === 'login' ? 'Log in to ClaimIt' : 'Create a student account'}
            </h1>
            <p className="auth-subtitle">
              {mode === 'login'
                ? 'Browse found items on campus or post something you picked up.'
                : 'One account lets you post found items and claim lost belongings.'}
            </p>

            {notice && !bannerErr && (
              <div className="alert alert-info" role="status">
                {notice}
              </div>
            )}

            {bannerErr && (
              <div className="alert alert-error" role="alert">
                {bannerErr}
              </div>
            )}

            <form onSubmit={submit} noValidate>
              <div className="field">
                <label htmlFor="auth-username">Username</label>
                <input
                  id="auth-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={form.username}
                  onChange={updateField('username')}
                  aria-invalid={Boolean(fieldErrs.username)}
                  aria-describedby={fieldErrs.username ? 'err-auth-username' : 'hint-auth-username'}
                  placeholder="e.g. sara_khan"
                />
                {fieldErrs.username ? (
                  <p id="err-auth-username" className="field-error" role="alert">
                    {fieldErrs.username}
                  </p>
                ) : mode === 'register' ? (
                  <p id="hint-auth-username" className="field-hint">
                    3–50 characters using letters, numbers, or underscores.
                  </p>
                ) : null}
              </div>

              {mode === 'register' && (
                <div className="field">
                  <label htmlFor="auth-email">Campus email</label>
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={updateField('email')}
                    aria-invalid={Boolean(fieldErrs.email)}
                    aria-describedby={fieldErrs.email ? 'err-auth-email' : undefined}
                    placeholder="you@university.edu"
                  />
                  {fieldErrs.email && (
                    <p id="err-auth-email" className="field-error" role="alert">
                      {fieldErrs.email}
                    </p>
                  )}
                </div>
              )}

              <div className="field">
                <label htmlFor="auth-password">Password</label>
                <input
                  id="auth-password"
                  name="password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={form.password}
                  onChange={updateField('password')}
                  aria-invalid={Boolean(fieldErrs.password)}
                  aria-describedby={fieldErrs.password ? 'err-auth-password' : 'hint-auth-password'}
                  placeholder="At least 8 characters"
                />
                {fieldErrs.password ? (
                  <p id="err-auth-password" className="field-error" role="alert">
                    {fieldErrs.password}
                  </p>
                ) : mode === 'register' ? (
                  <p id="hint-auth-password" className="field-hint">
                    8–64 characters. Keep it unique to ClaimIt.
                  </p>
                ) : null}
              </div>

              <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
                {submitting
                  ? mode === 'login'
                    ? 'Logging in…'
                    : 'Creating account…'
                  : mode === 'login'
                    ? 'Log in'
                    : 'Create account'}
              </button>
            </form>
          </section>

          <aside className="auth-specimen-col" aria-label="How ClaimIt protects finder phone numbers">
            <div className="tag-card specimen-card">
              <div className="tag-top">
                <div className="tag-head">
                  <span className="tag-serial">
                    <GrommetIcon size={14} />
                    <span>Sample tag · How ClaimIt works</span>
                  </span>
                  <span className="stamp stamp-open">Sealed</span>
                </div>
                <h2 className="tag-title">Black earbuds case</h2>
                <p className="tag-desc">
                  Found near the library entrance. Everyone sees the public tag so the real owner can spot their item.
                </p>
                <div className="tag-meta">
                  <span>Electronics</span>
                  <span>Library</span>
                </div>
              </div>

              <div className="tag-perforation" aria-hidden="true" />

              <div className="tag-stub specimen-stub">
                <div className="specimen-row">
                  <div className="pips-group" aria-hidden="true">
                    <span className="pip pip-ready" />
                    <span className="pip pip-ready" />
                    <span className="pip pip-ready" />
                    <span className="pips-label">3 tries per item</span>
                  </div>
                  <span className="masked-phone">
                    <LockIcon size={13} />
                    <span>0300 ••• ••••</span>
                  </span>
                </div>
                <p className="specimen-note">
                  <ShieldIcon size={15} />
                  <span>
                    Finders seal a one-word secret detail with their phone number. Only a matching guess within three tries unseals the number for handover.
                  </span>
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
