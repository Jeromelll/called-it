import { useMemo, useState } from 'react'
import { brier, calibration, calibrationError, coinFlipBrier, formatPercent, formatPoints, hitRate, meanProbability, overconfidence } from '../lib/scoring'
import type { Call, Forecast } from '../lib/types'

interface Row {
  key: string
  label: string
  items: Array<{ probability: number; outcome: boolean }>
  note: string
}

interface Props {
  calls: Call[]
  forecasts: Forecast[]
  userId: string
}

export function Scoreboard({ calls, forecasts, userId }: Props) {
  const [whoFilter, setWhoFilter] = useState<'me' | 'others'>('me')

  const resolvedById = useMemo(
    () => new Map(calls.filter((c) => c.status === 'resolved' && c.outcome !== null).map((c) => [c.id, c.outcome as boolean])),
    [calls],
  )

  const myItems = useMemo(
    () =>
      forecasts
        .filter((f) => f.forecaster_id === userId && resolvedById.has(f.call_id))
        .map((f) => ({ probability: f.probability, outcome: resolvedById.get(f.call_id)! })),
    [forecasts, resolvedById, userId],
  )

  // Group other people's scored forecasts by forecaster, and build named rows
  // (team averages and the 50% baseline) for comparison.
  const byPerson = useMemo(() => {
    const map = new Map<string, Array<{ probability: number; outcome: boolean }>>()
    for (const f of forecasts) {
      if (f.forecaster_id === userId || !resolvedById.has(f.call_id)) continue
      const list = map.get(f.forecaster_name) ?? []
      list.push({ probability: f.probability, outcome: resolvedById.get(f.call_id)! })
      map.set(f.forecaster_name, list)
    }
    return map
  }, [forecasts, resolvedById, userId])

  const othersItems = useMemo(
    () => [...byPerson.values()].flat(),
    [byPerson],
  )

  const myBrier = brier(myItems)
  const coin = coinFlipBrier(myItems)
  const beatCoinBy = myBrier !== null && coin !== null ? coin - myBrier : null
  const over = overconfidence(myItems)
  const buckets = calibration(myItems)
  const activeItems = whoFilter === 'me' ? myItems : othersItems

  const rows: Row[] = [
    { key: 'me', label: 'You', items: myItems, note: 'Every call you committed to and later resolved' },
    ...[...byPerson.entries()].map(([name, items]) => ({ key: name, label: name, items, note: 'Teammate on shared calls' })),
  ]

  return (
    <section className="scoreboard" aria-label="Calibration scoreboard">
      <div className="stat-grid">
        <div className="card stat">
          <div className="stat-label">Brier score</div>
          <div className="stat-value">{myBrier === null ? '—' : myBrier.toFixed(3)}</div>
          <div className="stat-foot">0 is perfect · 0.25 is a coin flip</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Vs. always saying 50%</div>
          <div className={`stat-value ${beatCoinBy !== null && beatCoinBy < 0 ? 'neg' : 'pos'}`}>
            {beatCoinBy === null ? '—' : `${beatCoinBy >= 0 ? '+' : ''}${beatCoinBy.toFixed(3)}`}
          </div>
          <div className="stat-foot">{beatCoinBy === null ? 'Resolve calls to score' : beatCoinBy >= 0 ? 'You beat a coin flip' : 'A coin flip beats you so far'}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Overconfidence</div>
          <div className={`stat-value ${over !== null && over > 10 ? 'neg' : ''}`}>{formatPoints(over)}</div>
          <div className="stat-foot">Average probability minus hit rate</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Said vs. happened</div>
          <div className="stat-value">
            {formatPercent(meanProbability(myItems))} / {formatPercent(hitRate(myItems))}
          </div>
          <div className="stat-foot">{myItems.length} resolved {myItems.length === 1 ? 'call' : 'calls'}</div>
        </div>
      </div>

      <div className="card calibration-card">
        <div className="card-head-row">
          <h2>Calibration: what you said vs. what happened</h2>
          <div className="segmented small-seg">
            <button className={whoFilter === 'me' ? 'active' : ''} onClick={() => setWhoFilter('me')}>You</button>
            <button className={whoFilter === 'others' ? 'active' : ''} onClick={() => setWhoFilter('others')} disabled={othersItems.length === 0}>
              Teammates ({othersItems.length})
            </button>
          </div>
        </div>
        <p className="muted small">
          If you are calibrated, forecasts you make with 70% confidence come true about 7 times out of 10.{' '}
          {calibrationError(activeItems) !== null &&
            `Mean calibration gap for this view: ${formatPoints(calibrationError(activeItems)).replace(' pt', '')} percentage points.`}
        </p>
        <div className="buckets">
          {calibration(activeItems).map((b, idx) => (
            <div key={b.from} className="bucket">
              <div className="bucket-bars" aria-label={`${b.from} to ${b.to}%`}>
                <div className="bar-col">
                  <div className="bar predicted" style={{ height: `${Math.max(b.n > 0 ? 6 : 0, b.predicted * 110)}px` }} title="Mean probability given" />
                </div>
                <div className="bar-col">
                  <div className="bar actual" style={{ height: `${Math.max(b.n > 0 ? 6 : 0, b.actual * 110)}px` }} title="Share that came true" />
                </div>
              </div>
              <div className="bucket-range">{b.from}–{b.to}%</div>
              <div className="bucket-nums small muted">
                {b.n === 0 ? 'no calls' : `${Math.round(b.predicted * 100)}% → ${Math.round(b.actual * 100)}% (n=${b.n})`}
              </div>
              <span className="sr-only">{idx === 0 ? '' : ''}</span>
            </div>
          ))}
        </div>
        <div className="legend small">
          <span className="dot predicted-dot" /> Probability given
          <span className="dot actual-dot" /> Share that came true
        </div>
      </div>

      {rows.filter((r) => r.items.length > 0).length > 1 && (
        <div className="card table-card">
          <h2>Second opinions vs. your own numbers</h2>
          <p className="muted small">Everyone’s probabilities are scored on the calls they could see after committing.</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Forecaster</th>
                  <th>Calls</th>
                  <th>Brier</th>
                  <th>Said</th>
                  <th>Happened</th>
                  <th>Overconfidence</th>
                </tr>
              </thead>
              <tbody>
                {rows.filter((r) => r.items.length > 0).map((r) => {
                  const b = brier(r.items)
                  return (
                    <tr key={r.key} className={r.key === 'me' ? 'highlight' : ''}>
                      <td>{r.label}</td>
                      <td>{r.items.length}</td>
                      <td>{b === null ? '—' : b.toFixed(3)}</td>
                      <td>{formatPercent(meanProbability(r.items))}</td>
                      <td>{formatPercent(hitRate(r.items))}</td>
                      <td>{formatPoints(overconfidence(r.items))}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {buckets.length === 0 && <p className="muted">No scored calls yet.</p>}
        </div>
      )}
    </section>
  )
}
