import { createClient } from '@aws-amplifygen3/backend-client-js'
import type { AuthStore, Call, CallMember, DataStore, Forecast, NewCallInput, SessionUser } from './types'

// Both values are injected by Amplify (local run, or every deployment's build)
// and exposed to the bundle through vite.config.ts. Neither is a secret: the
// publishable key only grants `anon`, and row level security filters every row.
const url = import.meta.env.AMPLIFY_BACKEND_URL
const publishableKey = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY

export const backendConfigured = Boolean(url && publishableKey)

let client: ReturnType<typeof createClient> | undefined

export function backend() {
  if (!client) client = createClient(url, publishableKey)
  return client
}

function fail(label: string, error: unknown): never {
  const e = (error ?? {}) as { code?: string; message?: string }
  const suffix = e.code ? ` (${e.code})` : ''
  throw new Error(`${label} failed${suffix}: ${e.message ?? 'unknown error'}`)
}

// The client SDK is generic over a table schema; this app types its rows itself
// and keeps every table name in one place.
function table(name: 'calls' | 'forecasts' | 'call_members') {
  return backend().from(name as never)
}

export class AmplifyStore implements DataStore {
  readonly kind = 'amplify' as const

  async listCalls(): Promise<Call[]> {
    const { data, error } = await table('calls').select('*').order('resolve_by', { ascending: true })
    if (error) fail('Loading calls', error)
    return (data ?? []) as Call[]
  }

  async listForecasts(): Promise<Forecast[]> {
    const { data, error } = await table('forecasts').select('*').order('created_at', { ascending: true })
    if (error) fail('Loading forecasts', error)
    return (data ?? []) as Forecast[]
  }

  async listMembers(): Promise<CallMember[]> {
    const { data, error } = await table('call_members').select('*')
    if (error) fail('Loading invitations', error)
    return (data ?? []) as CallMember[]
  }

  async createCall(input: NewCallInput): Promise<void> {
    const { data, error } = await table('calls')
      .insert({ statement: input.statement, category: input.category, resolve_by: input.resolve_by })
      .select()
    if (error) fail('Creating the call', error)
    const created = (data as Call[] | null)?.[0]
    if (!created) throw new Error('The call was not returned after saving.')
    const { error: fErr } = await table('forecasts').insert({
      call_id: created.id,
      probability: input.probability,
      rationale: input.rationale || null,
    })
    if (fErr) fail('Saving your probability', fErr)
  }

  async addForecast(callId: number, probability: number, rationale?: string): Promise<void> {
    const { error } = await table('forecasts').insert({
      call_id: callId,
      probability,
      rationale: rationale || null,
    })
    if (error) fail('Saving your probability', error)
  }

  async updateForecast(forecastId: number, probability: number, rationale?: string): Promise<void> {
    const { error } = await table('forecasts')
      .update({ probability, rationale: rationale || null })
      .eq('id', forecastId)
    if (error) fail('Updating your probability', error)
  }

  async resolveCall(callId: number, outcome: boolean, note: string): Promise<void> {
    const { data, error } = await table('calls')
      .update({
        status: 'resolved',
        outcome,
        outcome_note: note || null,
        resolved_at: new Date().toISOString(),
      })
      .eq('id', callId)
      .select()
    if (error) fail('Resolving the call', error)
    if (!data || data.length === 0) throw new Error('Only the author of a call can resolve it.')
  }

  async invite(callId: number, email: string): Promise<void> {
    const { error } = await table('call_members').insert({
      call_id: callId,
      member_email: email.trim().toLowerCase(),
    })
    if (error) fail('Inviting a teammate', error)
  }

  async uninvite(callId: number, email: string): Promise<void> {
    const { error } = await table('call_members')
      .delete()
      .eq('call_id', callId)
      .eq('member_email', email)
    if (error) fail('Removing the invite', error)
  }

  async deleteCall(callId: number): Promise<void> {
    const { error } = await table('calls').delete().eq('id', callId)
    if (error) fail('Deleting the call', error)
  }
}

function toSessionUser(raw: unknown): SessionUser | null {
  const u = raw as { id?: string; email?: string; name?: string } | null | undefined
  if (!u || !u.id || !u.email) return null
  return { id: u.id, email: u.email, name: u.name || u.email.split('@')[0] }
}

export class AmplifyAuth implements AuthStore {
  async getSession(): Promise<SessionUser | null> {
    const { data, error } = await backend().auth.getSession()
    if (error) return null
    return toSessionUser(data?.session?.user)
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await backend().auth.signIn.email({ email, password })
    if (error) fail('Sign-in', error)
  }

  async signUp(email: string, password: string, name: string): Promise<void> {
    const { error } = await backend().auth.signUp.email({ email, password, name })
    if (error) fail('Sign-up', error)
  }

  async signOut(): Promise<void> {
    await backend().auth.signOut()
  }
}
