import { test } from 'node:test'
import assert from 'node:assert/strict'

// scoring.ts is plain TypeScript with no runtime imports; Node 22 type-stripping
// runs it directly.
import { brier, calibration, calibrationError, coinFlipBrier, hitRate, meanProbability, overconfidence } from '../src/lib/scoring.ts'

test('brier: perfect forecast scores 0, certain and wrong scores 1', () => {
  assert.equal(brier([{ probability: 100, outcome: true }, { probability: 0, outcome: false }]), 0)
  assert.equal(brier([{ probability: 100, outcome: false }]), 1)
})

test('brier: empty input returns null, coin flip returns 0.25', () => {
  assert.equal(brier([]), null)
  assert.equal(brier([{ probability: 50, outcome: true }, { probability: 50, outcome: false }]), 0.25)
})

test('coin flip baseline equals 0.25 on every resolved outcome', () => {
  assert.equal(coinFlipBrier([{ probability: 90, outcome: true }, { probability: 10, outcome: false }]), 0.25)
})

test('overconfidence is positive when probability exceeds hit rate', () => {
  const items = [{ probability: 90, outcome: true }, { probability: 90, outcome: false }]
  assert.equal(meanProbability(items), 0.9)
  assert.equal(hitRate(items), 0.5)
  assert.ok(Math.abs(overconfidence(items) - 40) < 1e-9)
})

test('calibration buckets sum to all items and report predicted vs actual', () => {
  const items = [
    { probability: 10, outcome: false },
    { probability: 50, outcome: true },
    { probability: 90, outcome: true },
    { probability: 85, outcome: true },
  ]
  const b = calibration(items)
  assert.equal(b.reduce((s, x) => s + x.n, 0), 4)
  assert.equal(b[2].from, 40)
  assert.equal(b[2].to, 59)
  assert.equal(b[2].predicted, 0.5)
  assert.equal(b[2].actual, 1)
  assert.ok(calibrationError(items) > 0)
})
