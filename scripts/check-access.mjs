// Checks the access rules of the deployed schema through the Data API, as real
// users rather than as SQL (SQL runs as amplify_admin and bypasses RLS, so it
// cannot stand in for a user).
//
//   AMPLIFY_BACKEND_URL=<endpoint> AMPLIFY_BACKEND_PUBLISHABLE_KEY=<key> \
//   CHECK_PASSWORD="$(openssl rand -base64 18)" node scripts/check-access.mjs
//
// It signs up two throwaway users, asserts every rule, then deletes the rows
// it created. Delete the two users afterwards with the command it prints.
import { createClientFromEnv } from '@aws-amplifygen3/backend-client-js'

const password = process.env.CHECK_PASSWORD
if (!password) {
  console.error('Set CHECK_PASSWORD to a throwaway password for the two test users.')
  process.exit(2)
}

const stamp = Date.now()
const emailA = `check-a-${stamp}@example.com`
const emailB = `check-b-${stamp}@example.com`
const failures = []
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures.push(label)
}

async function user(tag, email) {
  const backend = createClientFromEnv()
  const up = await backend.auth.signUp.email({ email, password, name: `check ${tag}` })
  if (up.error) throw new Error(`sign-up ${tag}: ${up.error.message}`)
  const inRes = await backend.auth.signIn.email({ email, password })
  if (inRes.error) throw new Error(`sign-in ${tag}: ${inRes.error.message}`)
  return backend
}

const a = await user('a', emailA)
const b = await user('b', emailB)
const anon = createClientFromEnv()
let callId = null

try {
  // A commits a call with its own probability.
  const created = await a
    .from('calls')
    .insert({ statement: 'check-access: the migration lands before Friday', category: 'delivery', resolve_by: '2027-01-05' })
    .select()
  check('A can create a call', !created.error && created.data?.length === 1, created.error?.message)
  callId = created.data?.[0]?.id
  const forecast = await a.from('forecasts').insert({ call_id: callId, probability: 80, rationale: 'two engineers free' }).select()
  check('A can file its own probability', !forecast.error && forecast.data?.length === 1, forecast.error?.message)

  // B is not invited yet: no call, no forecast.
  const bCalls0 = await b.from('calls').select('id')
  check('B cannot see an unshared call', !bCalls0.error && (bCalls0.data?.length ?? 0) === 0, JSON.stringify(bCalls0.data))

  // A invites B by email.
  const invite = await a.from('call_members').insert({ call_id: callId, member_email: emailB })
  check('A can invite B', !invite.error, invite.error?.message)

  const bCalls1 = await b.from('calls').select('id,statement')
  check('B can see the shared call', !bCalls1.error && bCalls1.data?.length === 1, JSON.stringify(bCalls1.data))

  // Blind rule: B sees no forecast on the call before filing its own.
  const bForecasts0 = await b.from('forecasts').select('probability').eq('call_id', callId)
  check('B cannot see A probability before committing', !bForecasts0.error && (bForecasts0.data?.length ?? 0) === 0, JSON.stringify(bForecasts0.data))

  const bForecast = await b.from('forecasts').insert({ call_id: callId, probability: 55, rationale: 'payments tests slip' }).select()
  check('B can file its own probability', !bForecast.error && bForecast.data?.length === 1, bForecast.error?.message)

  const bForecasts1 = await b.from('forecasts').select('probability,forecaster_id').eq('call_id', callId)
  check('B sees A probability only after committing', !bForecasts1.error && bForecasts1.data?.length === 2, JSON.stringify(bForecasts1.data))

  // Only the author resolves; the statement cannot be rewritten.
  const bResolve = await b.from('calls').update({ status: 'resolved', outcome: true, resolved_at: new Date().toISOString() }).eq('id', callId).select()
  check('B cannot resolve A call', !bResolve.error && (bResolve.data?.length ?? 0) === 0, JSON.stringify(bResolve.data?.length))

  const aRewrite = await a.from('calls').update({ statement: 'something else entirely' }).eq('id', callId).select()
  check('A cannot rewrite the statement', Boolean(aRewrite.error) || (aRewrite.data?.length ?? 0) === 0, aRewrite.error?.code ?? 'no rows changed')

  const aResolve = await a.from('calls').update({ status: 'resolved', outcome: false, outcome_note: 'slipped to Monday', resolved_at: new Date().toISOString() }).eq('id', callId).select()
  check('A can resolve its own call', !aResolve.error && aResolve.data?.length === 1, aResolve.error?.message)

  // Signed out: no rows.
  const anonCalls = await anon.from('calls').select('id')
  check('Signed-out read sees nothing', Boolean(anonCalls.error) || (anonCalls.data?.length ?? 0) === 0, anonCalls.error?.code ?? 'empty')
} finally {
  if (callId !== null) {
    const del = await a.from('calls').delete().eq('id', callId)
    if (del.error) console.error('cleanup: could not delete the test call —', del.error.message)
    else console.log('cleanup: test call deleted')
  }
  console.log('delete the two test users with:')
  console.log(`  aws amplifygen3 local backend user delete --email ${emailA} --yes`)
  console.log(`  aws amplifygen3 local backend user delete --email ${emailB} --yes`)
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed: ${failures.join('; ')}`)
  process.exitCode = 1
} else {
  console.log('\nall access checks passed')
}
