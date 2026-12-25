import type { Call, CallMember, DataStore, Forecast, NewCallInput, SessionUser } from './types'

/**
 * Self-contained demo dataset and in-memory store. It follows the same rules
 * as the database (blind second opinions until you commit, only the author
 * resolves a call), so judges can try the whole loop without an account.
 */
export const DEMO_USER: SessionUser = { id: 'demo-maya', email: 'maya.lin@demo.invalid', name: 'Maya Lin' }

const SAM = { id: 'demo-sam', name: 'Sam Park', email: 'sam.park@demo.invalid' }
const LEE = { id: 'demo-lee', name: 'Alex Lee', email: 'alex.lee@demo.invalid' }

function iso(offsetDays: number, hour = 9): string {
  const d = new Date('2026-12-24T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + offsetDays)
  d.setUTCHours(hour, 0, 0, 0)
  return d.toISOString()
}

function day(offsetDays: number): string {
  return iso(offsetDays).slice(0, 10)
}

interface Seed {
  call: Call
  forecasts: Array<{ id: number; call_id: number; who: { id: string; name: string }; p: number; rationale: string }>
  members: string[]
}

const seeds: Seed[] = [
  {
    call: {
      id: 1, owner_id: DEMO_USER.id, owner_name: DEMO_USER.name,
      statement: 'Checkout rewrite ships to all customers before December 20',
      category: 'delivery', resolve_by: '2026-12-20', status: 'resolved', outcome: false,
      outcome_note: 'Two payment edge cases surfaced on Dec 18; shipped Dec 22.',
      resolved_at: iso(-4), created_at: iso(-22),
    },
    forecasts: [
      { id: 1, call_id: 1, who: DEMO_USER, p: 85, rationale: 'Two engineers cleared for the whole sprint.' },
      { id: 2, call_id: 1, who: SAM, p: 60, rationale: 'Payments tests always take longer than planned.' },
    ],
    members: [SAM.email],
  },
  {
    call: {
      id: 2, owner_id: DEMO_USER.id, owner_name: DEMO_USER.name,
      statement: 'New onboarding flow lifts week-one activation by at least 10%',
      category: 'revenue', resolve_by: '2026-12-15', status: 'resolved', outcome: false,
      outcome_note: 'Activation moved from 31% to 33%; not 34%+.',
      resolved_at: iso(-9), created_at: iso(-34),
    },
    forecasts: [
      { id: 3, call_id: 2, who: DEMO_USER, p: 75, rationale: 'Prototype tested well with 12 users.' },
      { id: 4, call_id: 2, who: LEE, p: 55, rationale: '12-user tests rarely predict cohort numbers.' },
    ],
    members: [LEE.email],
  },
  {
    call: {
      id: 3, owner_id: DEMO_USER.id, owner_name: DEMO_USER.name,
      statement: 'Support ticket backlog drops below 40 tickets by mid-December',
      category: 'ops', resolve_by: '2026-12-12', status: 'resolved', outcome: true,
      outcome_note: 'Backlog at 28 on Dec 12 after macro templates shipped.',
      resolved_at: iso(-12), created_at: iso(-30),
    },
    forecasts: [
      { id: 5, call_id: 3, who: DEMO_USER, p: 70, rationale: 'Macro templates alone should clear the easy half.' },
      { id: 6, call_id: 3, who: SAM, p: 75, rationale: 'Agree, and headcount is back.' },
    ],
    members: [SAM.email],
  },
  {
    call: {
      id: 4, owner_id: DEMO_USER.id, owner_name: DEMO_USER.name,
      statement: 'Offer accepted by the senior platform candidate before December',
      category: 'hiring', resolve_by: '2026-12-18', status: 'resolved', outcome: false,
      outcome_note: 'Candidate took an offer elsewhere on Dec 16.',
      resolved_at: iso(-8), created_at: iso(-26),
    },
    forecasts: [
      { id: 7, call_id: 4, who: DEMO_USER, p: 90, rationale: 'Final round went very well and the comp band fits.' },
      { id: 8, call_id: 4, who: LEE, p: 50, rationale: 'Strong candidates always have competing offers.' },
    ],
    members: [LEE.email],
  },
  {
    call: {
      id: 5, owner_id: DEMO_USER.id, owner_name: DEMO_USER.name,
      statement: 'Black Friday error rate stays under 0.5% all weekend',
      category: 'ops', resolve_by: '2026-11-30', status: 'resolved', outcome: true,
      outcome_note: 'Peak 0.31% after load shedding kicked in.',
      resolved_at: iso(-24), created_at: iso(-40),
    },
    forecasts: [
      { id: 9, call_id: 5, who: DEMO_USER, p: 88, rationale: 'Load test passed at 3x expected traffic.' },
      { id: 10, call_id: 5, who: SAM, p: 82, rationale: 'Autoscaling handled rehearsal fine.' },
    ],
    members: [SAM.email],
  },
  {
    call: {
      id: 6, owner_id: DEMO_USER.id, owner_name: DEMO_USER.name,
      statement: 'Enterprise pilot converts to a paid annual contract this quarter',
      category: 'revenue', resolve_by: '2026-12-22', status: 'resolved', outcome: true,
      outcome_note: 'Signed on Dec 21, two weeks after legal review started.',
      resolved_at: iso(-3), created_at: iso(-45),
    },
    forecasts: [
      { id: 11, call_id: 6, who: DEMO_USER, p: 65, rationale: 'Champion is engaged but procurement is slow.' },
      { id: 12, call_id: 6, who: LEE, p: 55, rationale: 'Their last two pilots slipped into next quarter.' },
    ],
    members: [LEE.email],
  },
  {
    // Open, shared with me, and I have not forecast yet: Sam's probability must
    // stay hidden until I file mine.
    call: {
      id: 7, owner_id: SAM.id, owner_name: SAM.name,
      statement: 'Search relevance v2 cuts zero-result searches by a third in January',
      category: 'ops', resolve_by: day(18), status: 'open', outcome: null,
      outcome_note: null, resolved_at: null, created_at: iso(-3),
    },
    forecasts: [
      { id: 13, call_id: 7, who: SAM, p: 72, rationale: 'Synonym table is already built and offline precision is up 40%.' },
    ],
    members: [DEMO_USER.email],
  },
  {
    call: {
      id: 8, owner_id: DEMO_USER.id, owner_name: DEMO_USER.name,
      statement: 'Mobile app review rating reaches 4.5 by mid-January',
      category: 'revenue', resolve_by: day(15), status: 'open', outcome: null,
      outcome_note: null, resolved_at: null, created_at: iso(-2),
    },
    forecasts: [
      { id: 14, call_id: 8, who: DEMO_USER, p: 60, rationale: 'Crash fix is out, but new reviews come slowly.' },
    ],
    members: [SAM.email],
  },
  {
    call: {
      id: 9, owner_id: DEMO_USER.id, owner_name: DEMO_USER.name,
      statement: 'Design system migration completes for all 14 internal tools',
      category: 'delivery', resolve_by: day(30), status: 'open', outcome: null,
      outcome_note: null, resolved_at: null, created_at: iso(-1),
    },
    forecasts: [
      { id: 15, call_id: 9, who: DEMO_USER, p: 80, rationale: '9 of 14 are already done.' },
    ],
    members: [],
  },
]

export function createDemoStore(): DataStore {
  let calls: Call[] = structuredClone(seeds.map((s) => s.call))
  let forecasts: Forecast[] = structuredClone(
    seeds.flatMap((s) =>
      s.forecasts.map((f) => ({
        id: f.id, call_id: f.call_id, forecaster_id: f.who.id, forecaster_name: f.who.name,
        probability: f.p, rationale: f.rationale, created_at: iso(-5),
      })),
    ),
  )
  let members: CallMember[] = structuredClone(
    seeds.flatMap((s) => s.members.map((email) => ({ call_id: s.call.id, member_email: email, invited_by: s.call.owner_id, created_at: iso(-5) }))),
  )
  let nextCallId = 100
  let nextForecastId = 100

  const visibleCallIds = new Set(
    calls.filter((c) => c.owner_id === DEMO_USER.id || members.some((m) => m.call_id === c.id && m.member_email === DEMO_USER.email)).map((c) => c.id),
  )
  // Recompute visibility on every read (invites change it).
  function visibleCallIdsNow(): Set<number> {
    return new Set(
      calls
        .filter((c) => c.owner_id === DEMO_USER.id || members.some((m) => m.call_id === c.id && m.member_email === DEMO_USER.email))
        .map((c) => c.id),
    )
  }

  return {
    kind: 'demo',
    async listCalls() {
      const ids = visibleCallIdsNow()
      return structuredClone(calls.filter((c) => ids.has(c.id)))
    },
    async listForecasts() {
      const ids = visibleCallIdsNow()
      // Mirror the RLS policy: my own forecasts, plus forecasts on calls I have
      // already filed a forecast on.
      const myCallIds = new Set(forecasts.filter((f) => f.forecaster_id === DEMO_USER.id).map((f) => f.call_id))
      return structuredClone(
        forecasts.filter((f) => ids.has(f.call_id) && (f.forecaster_id === DEMO_USER.id || myCallIds.has(f.call_id))),
      )
    },
    async listMembers() {
      const ids = visibleCallIdsNow()
      return structuredClone(members.filter((m) => ids.has(m.call_id)))
    },
    async createCall(input: NewCallInput) {
      const id = ++nextCallId
      calls.push({
        id, owner_id: DEMO_USER.id, owner_name: DEMO_USER.name, statement: input.statement,
        category: input.category, resolve_by: input.resolve_by, status: 'open', outcome: null,
        outcome_note: null, resolved_at: null, created_at: new Date().toISOString(),
      })
      forecasts.push({
        id: ++nextForecastId, call_id: id, forecaster_id: DEMO_USER.id, forecaster_name: DEMO_USER.name,
        probability: input.probability, rationale: input.rationale || null, created_at: new Date().toISOString(),
      })
      visibleCallIds.add(id)
    },
    async addForecast(callId: number, probability: number, rationale?: string) {
      if (forecasts.some((f) => f.call_id === callId && f.forecaster_id === DEMO_USER.id)) {
        throw new Error('You already filed a probability on this call.')
      }
      forecasts.push({
        id: ++nextForecastId, call_id: callId, forecaster_id: DEMO_USER.id, forecaster_name: DEMO_USER.name,
        probability, rationale: rationale || null, created_at: new Date().toISOString(),
      })
    },
    async updateForecast(forecastId: number, probability: number, rationale?: string) {
      forecasts = forecasts.map((f) => (f.id === forecastId ? { ...f, probability, rationale: rationale || null } : f))
    },
    async resolveCall(callId: number, outcome: boolean, note: string) {
      calls = calls.map((c) =>
        c.id === callId && c.owner_id === DEMO_USER.id
          ? { ...c, status: 'resolved', outcome, outcome_note: note || null, resolved_at: new Date().toISOString() }
          : c,
      )
    },
    async invite(callId: number, email: string) {
      const clean = email.trim().toLowerCase()
      if (members.some((m) => m.call_id === callId && m.member_email === clean)) {
        throw new Error('That address is already invited to this call.')
      }
      members.push({ call_id: callId, member_email: clean, invited_by: DEMO_USER.id, created_at: new Date().toISOString() })
    },
    async uninvite(callId: number, email: string) {
      members = members.filter((m) => !(m.call_id === callId && m.member_email === email))
    },
    async deleteCall(callId: number) {
      calls = calls.filter((c) => !(c.id === callId && c.owner_id === DEMO_USER.id))
      forecasts = forecasts.filter((f) => f.call_id !== callId)
      members = members.filter((m) => m.call_id !== callId)
    },
  }
}

/** Scoreboard helper used by tests and by the demo scoreboard tab. */
export function teamScoreboard(calls: Call[], forecasts: Forecast[], userId: string) {
  const resolved = new Map(calls.filter((c) => c.status === 'resolved' && c.outcome !== null).map((c) => [c.id, c.outcome as boolean]))
  const mine = forecasts
    .filter((f) => f.forecaster_id === userId && resolved.has(f.call_id))
    .map((f) => ({ probability: f.probability, outcome: resolved.get(f.call_id)! }))
  const sam = forecasts
    .filter((f) => f.forecaster_id !== userId && resolved.has(f.call_id))
    .map((f) => ({ probability: f.probability, outcome: resolved.get(f.call_id)! }))
  return { mine, others: sam }
}
