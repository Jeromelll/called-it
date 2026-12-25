import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthPanel } from './components/AuthPanel'
import { CallCard } from './components/CallCard'
import { NewCallForm } from './components/NewCallForm'
import { Scoreboard } from './components/Scoreboard'
import { AmplifyAuth, AmplifyStore, backendConfigured } from './lib/backend'
import { DEMO_USER, createDemoStore } from './lib/demo'
import type { Call, CallMember, DataStore, Forecast, NewCallInput, SessionUser } from './lib/types'

type Tab = 'open' | 'resolved' | 'scoreboard' | 'shared'

function defaultDue(): string {
  const d = new Date()
  d.setDate(d.getDate() + 14)
  return d.toISOString().slice(0, 10)
}

export function Root() {
  const [backendAvailable] = useState(() => backendConfigured)
  const [auth] = useState<AmplifyAuth | null>(() => (backendConfigured ? new AmplifyAuth() : null))
  const [liveStore] = useState<AmplifyStore | null>(() => (backendConfigured ? new AmplifyStore() : null))
  const [demoStore] = useState<DataStore>(() => createDemoStore())
  const [mode, setMode] = useState<'demo' | 'live'>('demo')
  const [user, setUser] = useState<SessionUser | null>(() => (backendConfigured ? null : DEMO_USER))
  const [authChecked, setAuthChecked] = useState(!backendConfigured)

  useEffect(() => {
    if (!auth || !backendAvailable) return
    void auth.getSession().then((u) => {
      if (u) {
        setUser(u)
        setMode('live')
      }
      setAuthChecked(true)
    })
  }, [auth, backendAvailable])

  if (!authChecked) return <div className="loading-screen">Checking sign-in…</div>

  if (mode === 'live' && auth && liveStore) {
    if (!user) {
      return (
        <main className="landing">
          <section className="landing-copy">
            <span className="brand-mark">CALLED IT</span>
            <h1>You think you know how good your judgment is. You don’t.</h1>
            <p className="lead">
              Teams make a hundred calls a week and forget them by Friday. Called It keeps the receipt: write down what you think
              will happen, how sure you are, and get scored honestly when it resolves.
            </p>
            <ul className="feature-list">
              <li><strong>Blind second opinions.</strong> Invite a teammate by email. Neither of you sees the other’s probability until both have committed.</li>
              <li><strong>A score that cannot flatter you.</strong> Brier score and a calibration curve compare what you said with what happened.</li>
              <li><strong>Built on AWS Amplify.</strong> Postgres with row level security enforces who sees whose probability — not the page.</li>
            </ul>
            <button className="ghost" onClick={() => setMode('demo')}>Browse the sample demo without an account</button>
          </section>
          <AuthPanel
            onSignIn={async (email, password) => {
              await auth.signIn(email, password)
              setUser(await auth.getSession())
            }}
            onSignUp={async (email, password, name) => {
              await auth.signUp(email, password, name)
              setUser(await auth.getSession())
            }}
          />
        </main>
      )
    }
    return (
      <>
        <div className="notice-bar">
          <span>Live backend connected · your data is saved in Amplify Postgres.</span>
          <button className="link-btn small" onClick={() => setMode('demo')}>View sample demo</button>
        </div>
        <Ledger
          store={liveStore}
          user={user}
          demoMode={false}
          onSignOut={() => {
            if (auth) void auth.signOut()
            setUser(null)
          }}
          onSwitchDemo={() => setMode('demo')}
        />
      </>
    )
  }

  return (
    <>
      <div className="demo-bar" role="status">
        <span>
          <strong>Interactive demo</strong> — signed in as {DEMO_USER.name}. Nothing is saved. Try call #7 (“Search relevance v2”):
          {DEMO_USER.name.split(' ')[0]} has not committed yet.
        </span>
        <div>
          {backendAvailable && (
            <button className="link-btn small" onClick={() => { setMode('live'); setUser(null) }}>Sign in with an account</button>
          )}
        </div>
      </div>
      <Ledger store={demoStore} user={DEMO_USER} demoMode onSwitchDemo={() => {}} />
    </>
  )
}

interface LedgerProps {
  store: DataStore
  user: SessionUser
  demoMode: boolean
  onSignOut?: () => void
  onSwitchDemo?: () => void
}

function Ledger({ store, user, onSignOut }: LedgerProps) {
  const [calls, setCalls] = useState<Call[]>([])
  const [forecasts, setForecasts] = useState<Forecast[]>([])
  const [members, setMembers] = useState<CallMember[]>([])
  const [tab, setTab] = useState<Tab>('open')
  const [loading, setLoading] = useState(false)
  const [bannerError, setBannerError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setBannerError(null)
    try {
      const [c, f, m] = await Promise.all([store.listCalls(), store.listForecasts(), store.listMembers()])
      setCalls(c)
      setForecasts(f)
      setMembers(m)
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not load your calls')
    } finally {
      setLoading(false)
    }
  }, [store])

  useEffect(() => {
    void reload()
  }, [reload])

  const counts = useMemo(() => {
    const open = calls.filter((c) => c.status === 'open')
    const needsMe = open.filter((c) => !forecasts.some((f) => f.call_id === c.id && f.forecaster_id === user.id))
    return { open: open.length, needsMe: needsMe.length, resolved: calls.length - open.length }
  }, [calls, forecasts, user])

  async function handleCreate(input: NewCallInput) {
    await store.createCall(input)
    await reload()
  }

  const visibleCalls = calls.filter((c) => {
    if (tab === 'open') return c.status === 'open'
    if (tab === 'resolved') return c.status === 'resolved'
    if (tab === 'shared') return c.owner_id !== user.id
    return false
  })

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">CALLED IT</span>
          <span className="muted small hide-mobile">A ledger for people who say “I called it”</span>
        </div>
        <div className="user-box">
          <span className="small">{user.name}</span>
          {onSignOut && <button className="ghost small-btn" onClick={onSignOut}>Sign out</button>}
        </div>
      </header>

      <main className="container">
        <section className="hero-strip">
          <div>
            <h1>Your judgment, on the record.</h1>
            <p className="muted">
              {counts.needsMe > 0
                ? `${counts.needsMe} call${counts.needsMe === 1 ? ' is' : 's are'} waiting for your blind probability.`
                : 'No blind calls waiting on you.'}{' '}
              {counts.resolved} resolved.
            </p>
          </div>
          <NewCallForm defaultDue={defaultDue()} onCreate={handleCreate} />
        </section>

        <nav className="tabs" aria-label="Ledger sections">
          <button className={tab === 'open' ? 'active' : ''} onClick={() => setTab('open')}>
            Open ({counts.open})
          </button>
          <button className={tab === 'shared' ? 'active' : ''} onClick={() => setTab('shared')}>
            Shared with me
          </button>
          <button className={tab === 'resolved' ? 'active' : ''} onClick={() => setTab('resolved')}>
            Resolved ({counts.resolved})
          </button>
          <button className={tab === 'scoreboard' ? 'active' : ''} onClick={() => setTab('scoreboard')}>
            Scoreboard
          </button>
        </nav>

        {bannerError && <div className="banner-error" role="alert">{bannerError}</div>}
        {loading && <p className="muted small">Refreshing…</p>}

        {tab === 'scoreboard' ? (
          <Scoreboard calls={calls} forecasts={forecasts} userId={user.id} />
        ) : visibleCalls.length === 0 ? (
          <div className="card empty">
            <p>
              {tab === 'resolved'
                ? 'No resolved calls yet. Resolve one from the Open tab to score your judgment.'
                : 'Nothing here yet. Commit to a call or invite a teammate.'}
            </p>
          </div>
        ) : (
          <div className="call-list">
            {visibleCalls.map((c) => {
              const f = forecasts.filter((x) => x.call_id === c.id)
              return (
                <CallCard
                  key={c.id}
                  call={c}
                  mine={f.find((x) => x.forecaster_id === user.id)}
                  others={f.filter((x) => x.forecaster_id !== user.id)}
                  members={members.filter((m) => m.call_id === c.id)}
                  user={user}
                  onForecast={async (p, r) => { await store.addForecast(c.id, p, r); await reload() }}
                  onUpdateForecast={async (p, r) => {
                    const mine = f.find((x) => x.forecaster_id === user.id)
                    if (mine) await store.updateForecast(mine.id, p, r)
                    await reload()
                  }}
                  onResolve={async (outcome, note) => { await store.resolveCall(c.id, outcome, note); await reload() }}
                  onInvite={async (email) => { await store.invite(c.id, email); await reload() }}
                  onUninvite={async (email) => { await store.uninvite(c.id, email); await reload() }}
                />
              )
            })}
          </div>
        )}

        <footer className="footer">
          <span>Built for the AWS Amplify Your Ideas Competition · Category: #workplace-efficiency</span>
          <span className="muted small">Frontend, Postgres and Auth on AWS Amplify (Basic plan, $0/month within allowances)</span>
        </footer>
      </main>
    </div>
  )
}
