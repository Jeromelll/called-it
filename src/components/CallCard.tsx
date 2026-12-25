import { useState, type FormEvent } from 'react'
import { CATEGORIES, type Call, type CallMember, type Forecast, type SessionUser } from '../lib/types'

interface Props {
  call: Call
  mine: Forecast | undefined
  others: Forecast[]
  members: CallMember[]
  user: SessionUser
  onForecast: (probability: number, rationale: string) => Promise<void>
  onUpdateForecast: (probability: number, rationale: string) => Promise<void>
  onResolve: (outcome: boolean, note: string) => Promise<void>
  onInvite: (email: string) => Promise<void>
  onUninvite: (email: string) => Promise<void>
}

export function CallCard({ call, mine, others, members, user, onForecast, onUpdateForecast, onResolve, onInvite, onUninvite }: Props) {
  const [probability, setProbability] = useState(mine?.probability ?? 50)
  const [rationale, setRationale] = useState(mine?.rationale ?? '')
  const [inviteEmail, setInviteEmail] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showInvite, setShowInvite] = useState(false)

  const isOwner = call.owner_id === user.id
  const isOpen = call.status === 'open'
  const categoryLabel = CATEGORIES.find((c) => c.value === call.category)?.label ?? call.category

  async function wrap(fn: () => Promise<void>) {
    setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className={`card call ${isOpen ? 'is-open' : 'is-resolved'} ${isOpen && !mine ? 'needs-me' : ''}`}>
      <div className="call-head">
        <span className="pill">{categoryLabel}</span>
        <span className="muted small">Due {call.resolve_by}</span>
        {isOpen ? (
          <span className={`pill status ${!mine ? 'warn' : ''}`}>{!mine ? 'Your call needed' : 'You committed'}</span>
        ) : (
          <span className={`pill status ${call.outcome ? 'good' : 'bad'}`}>{call.outcome ? 'Happened' : 'Did not happen'}</span>
        )}
      </div>
      <h3>{call.statement}</h3>
      <p className="muted small author">by {isOwner ? 'you' : call.owner_name}</p>

      {isOpen && !mine ? (
        <div className="blind-box">
          <p className="blind-title">🔒 Teammate probabilities stay hidden until you commit your own.</p>
          <label>
            Your probability: <strong>{probability}%</strong>
            <input type="range" min={1} max={99} value={probability} onChange={(e) => setProbability(Number(e.target.value))} />
          </label>
          <label>
            Why? <span className="hint">(optional)</span>
            <input value={rationale} onChange={(e) => setRationale(e.target.value)} maxLength={240} placeholder="The evidence behind your number" />
          </label>
          <button
            className="primary"
            disabled={busy}
            onClick={() => wrap(async () => { await onForecast(probability, rationale) })}
          >
            {busy ? 'Saving…' : `Commit ${probability}%`}
          </button>
        </div>
      ) : mine ? (
        <div className="mine-row">
          <div className="prob-badge">{mine.probability}%</div>
          <div className="grow">
            <div className="small">
              Your probability{!isOpen && mine.probability >= 80 && !call.outcome ? ' — you were sure, and it missed' : ''}
            </div>
            {mine.rationale && <p className="muted small">{mine.rationale}</p>}
          </div>
        </div>
      ) : null}

      {isOpen && mine && (
        <details className="edit-forecast">
          <summary>Adjust your probability (until it resolves)</summary>
          <label>
            Probability: <strong>{probability}%</strong>
            <input type="range" min={1} max={99} value={probability} onChange={(e) => setProbability(Number(e.target.value))} />
          </label>
          <input value={rationale} onChange={(e) => setRationale(e.target.value)} maxLength={240} placeholder="Reasoning" />
          <button className="ghost" disabled={busy} onClick={() => wrap(() => onUpdateForecast(probability, rationale))}>
            Update
          </button>
        </details>
      )}

      {mine && others.length > 0 && (
        <div className="others">
          <div className="small section-label">Teammate probabilities ({others.length})</div>
          {others.map((f) => (
            <div key={f.id} className="other-row">
              <span className="prob-badge small-badge">{f.probability}%</span>
              <div className="grow">
                <span className="small strong">{f.forecaster_name}</span>
                {f.rationale && <span className="muted small"> — {f.rationale}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {!isOpen && (
        <div className="outcome-box">
          <strong>Outcome: {call.outcome ? 'Happened' : 'Did not happen'}</strong>
          {call.outcome_note && <p className="muted small">{call.outcome_note}</p>}
        </div>
      )}

      {isOpen && isOwner && (
        <div className="resolve-box">
          <span className="small strong">Resolve this call (owner only):</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="One-line note on what happened" />
          <div className="row-actions">
            <button className="good-btn" disabled={busy} onClick={() => wrap(() => onResolve(true, note))}>
              It happened
            </button>
            <button className="bad-btn" disabled={busy} onClick={() => wrap(() => onResolve(false, note))}>
              Didn’t happen
            </button>
          </div>
        </div>
      )}

      {isOwner && (
        <div className="invite-box">
          <button type="button" className="link-btn small" onClick={() => setShowInvite((v) => !v)}>
            {showInvite ? 'Hide team' : `Team (${members.length})`}
          </button>
          {showInvite && (
            <div>
              <p className="hint">Teammates sign in with the exact email you enter. They cannot see your probability until they commit their own.</p>
              <div className="member-tags">
                {members.map((m) => (
                  <span key={m.member_email} className="tag-chip">
                    {m.member_email}
                    <button className="x" aria-label={`Remove ${m.member_email}`} onClick={() => wrap(() => onUninvite(m.member_email))}>×</button>
                  </span>
                ))}
              </div>
              <form
                className="invite-form"
                onSubmit={(e: FormEvent) => {
                  e.preventDefault()
                  void wrap(async () => {
                    await onInvite(inviteEmail)
                    setInviteEmail('')
                  })
                }}
              >
                <input type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="teammate@team.com" />
                <button className="ghost" disabled={busy} type="submit">Invite</button>
              </form>
            </div>
          )}
        </div>
      )}

      {error && <p className="error-text">{error}</p>}
    </article>
  )
}
