export type Category = 'delivery' | 'revenue' | 'hiring' | 'ops' | 'market' | 'other'

export const CATEGORIES: ReadonlyArray<{ value: Category; label: string }> = [
  { value: 'delivery', label: 'Delivery' },
  { value: 'revenue', label: 'Revenue' },
  { value: 'hiring', label: 'Hiring' },
  { value: 'ops', label: 'Operations' },
  { value: 'market', label: 'Market' },
  { value: 'other', label: 'Other' },
]

export interface Call {
  id: number
  owner_id: string
  owner_name: string
  statement: string
  category: Category
  resolve_by: string
  status: 'open' | 'resolved'
  outcome: boolean | null
  outcome_note: string | null
  resolved_at: string | null
  created_at: string
}

export interface Forecast {
  id: number
  call_id: number
  forecaster_id: string
  forecaster_name: string
  probability: number
  rationale: string | null
  created_at: string
}

export interface CallMember {
  call_id: number
  member_email: string
  invited_by: string
  created_at: string
}

export interface SessionUser {
  id: string
  email: string
  name: string
}

export interface NewCallInput {
  statement: string
  category: Category
  resolve_by: string
  probability: number
  rationale?: string
}

export interface DataStore {
  readonly kind: 'amplify' | 'demo'
  listCalls(): Promise<Call[]>
  listForecasts(): Promise<Forecast[]>
  listMembers(): Promise<CallMember[]>
  createCall(input: NewCallInput): Promise<void>
  addForecast(callId: number, probability: number, rationale?: string): Promise<void>
  updateForecast(forecastId: number, probability: number, rationale?: string): Promise<void>
  resolveCall(callId: number, outcome: boolean, note: string): Promise<void>
  invite(callId: number, email: string): Promise<void>
  uninvite(callId: number, email: string): Promise<void>
  deleteCall(callId: number): Promise<void>
}

export interface AuthStore {
  getSession(): Promise<SessionUser | null>
  signIn(email: string, password: string): Promise<void>
  signUp(email: string, password: string, name: string): Promise<void>
  signOut(): Promise<void>
}
