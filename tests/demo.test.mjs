import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createDemoStore, DEMO_USER } from '../src/lib/demo.ts'

test('demo store mirrors blind rule: teammate probability hidden until I commit', async () => {
  const store = createDemoStore()
  const before = await store.listForecasts()
  const onSevenBefore = before.filter((f) => f.call_id === 7)
  assert.equal(onSevenBefore.length, 0, 'Sam probability on call 7 must be hidden before Maya commits')

  await store.addForecast(7, 65, 'Offline eval was not on production traffic')
  const after = await store.listForecasts()
  const onSevenAfter = after.filter((f) => f.call_id === 7)
  assert.equal(onSevenAfter.length, 2, 'Both forecasts visible once I commit')
})

test('demo store: only the owner can resolve a call', async () => {
  const store = createDemoStore()
  await store.resolveCall(7, true, 'Not mine to resolve')
  const calls = await store.listCalls()
  assert.equal(calls.find((c) => c.id === 7).status, 'open')

  await store.resolveCall(8, true, 'Rating hit 4.6')
  const calls2 = await store.listCalls()
  assert.equal(calls2.find((c) => c.id === 8).status, 'resolved')
  assert.equal(calls2.find((c) => c.id === 8).outcome, true)
})

test('demo store: create, invite, uninvite and delete', async () => {
  const store = createDemoStore()
  await store.createCall({ statement: 'API migration completes before January 31', category: 'delivery', resolve_by: '2027-01-31', probability: 72 })
  const calls = await store.listCalls()
  const created = calls.find((c) => c.statement.startsWith('API migration'))
  assert.ok(created)
  assert.equal(DEMO_USER.id, created.owner_id)
  await store.invite(created.id, 'Sam.Park@demo.invalid')
  let members = await store.listMembers()
  assert.ok(members.some((m) => m.call_id === created.id && m.member_email === 'sam.park@demo.invalid'))
  await store.uninvite(created.id, 'sam.park@demo.invalid')
  members = await store.listMembers()
  assert.ok(!members.some((m) => m.call_id === created.id))
  await store.deleteCall(created.id)
  assert.ok(!(await store.listCalls()).some((c) => c.id === created.id))
})
