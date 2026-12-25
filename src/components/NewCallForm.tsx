import { useState, type FormEvent } from 'react'
import { CATEGORIES, type Category, type NewCallInput } from '../lib/types'

interface Props {
  defaultDue: string
  onCreate: (input: NewCallInput) => Promise<void>
}

export function NewCallForm({ defaultDue, onCreate }: Props) {
  const [statement, setStatement] = useState('')
  const [category, setCategory] = useState<Category>('delivery')
  const [resolveBy, setResolveBy] = useState(defaultDue)
  const [probability, setProbability] = useState(70)
  const [rationale, setRationale] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (statement.trim().length < 8) {
      setError('Write a falsifiable statement of at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      await onCreate({ statement: statement.trim(), category, resolve_by: resolveBy, probability, rationale: rationale.trim() })
      setStatement('')
      setRationale('')
      setProbability(70)
      setOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the call')
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <button className="primary new-call-trigger" onClick={() => setOpen(true)}>
        + Commit to a call
      </button>
    )
  }

  return (
    <form className="card new-call" onSubmit={submit}>
      <h2>New call</h2>
      <label>
        Statement <span className="hint">(something that can turn out true or false)</span>
        <textarea
          rows={2}
          value={statement}
          onChange={(e) => setStatement(e.target.value)}
          maxLength={280}
          required
          placeholder="The checkout rewrite ships to all customers before December 20"
        />
      </label>
      <div className="grid-2">
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Resolve by
          <input type="date" required value={resolveBy} onChange={(e) => setResolveBy(e.target.value)} />
        </label>
      </div>
      <label>
        Your probability: <strong>{probability}%</strong>
        <input type="range" min={1} max={99} value={probability} onChange={(e) => setProbability(Number(e.target.value))} />
        <span className="hint range-scale">
          <span>unlikely</span>
          <span>coin flip</span>
          <span>certain</span>
        </span>
      </label>
      <label>
        Why do you think so? <span className="hint">(optional, recorded with your call)</span>
        <input value={rationale} onChange={(e) => setRationale(e.target.value)} maxLength={240} placeholder="Two engineers cleared for the sprint" />
      </label>
      {error && <p className="error-text">{error}</p>}
      <div className="row-actions">
        <button className="primary" disabled={busy} type="submit">
          {busy ? 'Saving…' : 'Commit my probability'}
        </button>
        <button type="button" className="ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  )
}
