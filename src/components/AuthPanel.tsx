import { useState, type FormEvent } from 'react'

interface Props {
  onSignIn: (email: string, password: string) => Promise<void>
  onSignUp: (email: string, password: string, name: string) => Promise<void>
  busy?: boolean
}

export function AuthPanel({ onSignIn, onSignUp, busy }: Props) {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSending(true)
    try {
      if (mode === 'in') await onSignIn(email.trim(), password)
      else await onSignUp(email.trim(), password, name.trim() || email.split('@')[0])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSending(false)
    }
  }

  const disabled = sending || busy

  return (
    <form className="card auth" onSubmit={submit}>
      <div className="segmented" role="tablist" aria-label="Authentication mode">
        <button type="button" className={mode === 'in' ? 'active' : ''} onClick={() => setMode('in')}>
          Sign in
        </button>
        <button type="button" className={mode === 'up' ? 'active' : ''} onClick={() => setMode('up')}>
          Create account
        </button>
      </div>
      {mode === 'up' && (
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Maya Lin" maxLength={80} />
        </label>
      )}
      <label>
        Email
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@team.com" />
      </label>
      <label>
        Password {mode === 'up' && <span className="hint">(8+ characters)</span>}
        <input
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
        />
      </label>
      {error && <p className="error-text">{error}</p>}
      <button className="primary" disabled={disabled} type="submit">
        {sending ? 'Working…' : mode === 'in' ? 'Sign in' : 'Create account'}
      </button>
      <p className="hint">Your forecasts are private to you and the teammates you invite by email.</p>
    </form>
  )
}
