import { useState } from 'react'
import { api, formatError, formatTagId } from '../api'
import {
  BackIcon,
  CalendarIcon,
  CheckIcon,
  CopyIcon,
  GrommetIcon,
  LockIcon,
  PhoneIcon,
  PinIcon,
} from './Icons'

const MAX_ATTEMPTS = 3

export default function ClaimView({ item, onBack, onClaimed, onUnauthorized }) {
  const [answer, setAnswer] = useState('')
  const [attemptsLeft, setAttemptsLeft] = useState(MAX_ATTEMPTS)
  const [locked, setLocked] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [phone, setPhone] = useState('')
  const [copied, setCopied] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const usedAttempts = MAX_ATTEMPTS - attemptsLeft

  async function submit(e) {
    e.preventDefault()
    const trimmed = answer.trim()
    if (!trimmed) {
      setFeedback({ type: 'error', text: 'Enter the one-word secret detail first.' })
      return
    }

    setSubmitting(true)
    setFeedback(null)

    try {
      const res = await api(`/items/${item.id}/claim`, 'POST', { answer: trimmed })
      if (res.status === 401) {
        onUnauthorized()
        return
      }
      if (res.status === 429) {
        setAttemptsLeft(0)
        setLocked(true)
        setFeedback({
          type: 'error',
          text: 'No attempts left for this item. Contact a campus admin if you need help.',
        })
        return
      }
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: formatError(res, 'Could not check your answer. Try again.'),
        })
        return
      }

      if (res.data?.correct) {
        setPhone(res.data.phone || '')
        setFeedback({
          type: 'success',
          text: 'Secret matched. Reach out to arrange pickup.',
        })
        onClaimed()
      } else {
        const left = typeof res.data?.attempts_left === 'number' ? res.data.attempts_left : 0
        setAttemptsLeft(left)
        if (left <= 0) {
          setLocked(true)
          setFeedback({
            type: 'error',
            text: 'Wrong answer. No attempts left for this item. Contact a campus admin if you believe this is yours.',
          })
        } else {
          setFeedback({
            type: left === 1 ? 'warn' : 'error',
            text: `Not a match. ${left} ${left === 1 ? 'attempt' : 'attempts'} left.`,
          })
        }
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function copyPhone() {
    if (!phone) return
    try {
      await navigator.clipboard.writeText(phone)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const isRevealed = Boolean(phone)

  return (
    <section className="narrow-col" aria-labelledby="claim-heading">
      <div className="back-row">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <BackIcon size={16} />
          <span>Back to items</span>
        </button>
      </div>

      <article className="tag-card claim-ticket">
        <div className="tag-top">
          <div className="tag-head">
            <span className="tag-serial">
              <GrommetIcon size={14} />
              <span>{formatTagId(item.id)}</span>
              <span className="tag-sep" aria-hidden="true">·</span>
              <span className="tag-cat">{item.category}</span>
            </span>
            <span className={`stamp ${isRevealed ? 'stamp-claimed' : 'stamp-open'}`}>
              {isRevealed ? 'Claimed' : 'Open'}
            </span>
          </div>

          <h1 id="claim-heading" className="claim-title">{item.title}</h1>
          <p className="claim-desc">{item.description}</p>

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

        <div className="claim-stub">
          {!isRevealed ? (
            <>
              <div className="attempt-bar" aria-live="polite">
                <div className="pips-group" aria-label={`${attemptsLeft} of ${MAX_ATTEMPTS} attempts remaining`}>
                  {[0, 1, 2].map((idx) => {
                    const isUsed = idx < usedAttempts
                    const pipClass = isUsed
                      ? 'pip pip-spent'
                      : attemptsLeft === 1
                        ? 'pip pip-warn'
                        : 'pip pip-ready'
                    return <span key={idx} className={pipClass} />
                  })}
                </div>
                <span className={`attempt-label ${locked ? 'attempt-locked' : attemptsLeft === 1 ? 'attempt-warn' : ''}`}>
                  {locked
                    ? '0 attempts left — locked'
                    : `${attemptsLeft} ${attemptsLeft === 1 ? 'attempt' : 'attempts'} left`}
                </span>
              </div>

              <form onSubmit={submit} noValidate>
                <div className="field">
                  <label htmlFor="claim-answer">
                    Enter the secret detail only the owner would know
                  </label>
                  <p className="field-hint">
                    Usually one word describing a sticker, mark, engraving, or item inside. Case and extra spaces do not matter.
                  </p>
                  <input
                    id="claim-answer"
                    name="answer"
                    type="text"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    disabled={locked || submitting}
                    placeholder="One-word secret detail"
                    autoComplete="off"
                    autoFocus
                  />
                </div>

                {feedback && (
                  <div
                    className={`alert ${
                      feedback.type === 'warn'
                        ? 'alert-warn'
                        : feedback.type === 'success'
                          ? 'alert-success'
                          : 'alert-error'
                    }`}
                    role="alert"
                  >
                    {feedback.text}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary btn-block"
                  disabled={locked || submitting}
                >
                  <LockIcon size={15} />
                  <span>{submitting ? 'Checking…' : locked ? 'Item locked' : 'Check my answer'}</span>
                </button>
              </form>
            </>
          ) : (
            <div className="stub-unseal" role="region" aria-label="Verified finder contact">
              <div className="unseal-badge">
                <CheckIcon size={16} />
                <span>Verified owner · Phone unsealed</span>
              </div>
              <p className="unseal-copy">{feedback?.text || 'Secret matched. Reach out to arrange pickup.'}</p>

              <div className="phone-reveal-box">
                <div>
                  <div className="phone-caption">Finder phone number</div>
                  <a
                    href={`tel:${phone.replace(/\s+/g, '')}`}
                    className="phone-number"
                  >
                    <PhoneIcon size={18} />
                    <span>{phone}</span>
                  </a>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={copyPhone}>
                  {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </article>
    </section>
  )
}
