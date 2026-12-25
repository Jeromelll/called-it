/**
 * Pure scoring maths for the forecast ledger. No framework, no I/O, so the
 * same functions run in the page and in `node --test`.
 */

export interface Scored {
  /** Probability the forecaster gave, 1-99. */
  probability: number
  /** What actually happened. */
  outcome: boolean
}

export interface Bucket {
  /** Lower bound of the bucket, inclusive. */
  from: number
  /** Upper bound of the bucket, inclusive. */
  to: number
  /** How many scored forecasts fell in the bucket. */
  n: number
  /** Mean probability given in the bucket, 0-1. */
  predicted: number
  /** Share of the bucket that came true, 0-1. */
  actual: number
}

export const BUCKETS: ReadonlyArray<[number, number]> = [
  [1, 19],
  [20, 39],
  [40, 59],
  [60, 79],
  [80, 99],
]

/**
 * Brier score: the mean squared error of the probabilities, 0 (perfect) to 1
 * (always certain and wrong). A coin flip on everything scores 0.25.
 */
export function brier(items: Scored[]): number | null {
  if (items.length === 0) return null
  const total = items.reduce((sum, item) => {
    const p = item.probability / 100
    const y = item.outcome ? 1 : 0
    return sum + (p - y) ** 2
  }, 0)
  return total / items.length
}

/** Mean probability given, 0-1. */
export function meanProbability(items: Scored[]): number | null {
  if (items.length === 0) return null
  return items.reduce((sum, item) => sum + item.probability, 0) / items.length / 100
}

/** Share of forecasts that came true, 0-1. */
export function hitRate(items: Scored[]): number | null {
  if (items.length === 0) return null
  return items.filter((item) => item.outcome).length / items.length
}

/**
 * Positive when the forecaster said "more likely than it was": the gap between
 * the average probability and the hit rate, in percentage points.
 */
export function overconfidence(items: Scored[]): number | null {
  const predicted = meanProbability(items)
  const actual = hitRate(items)
  if (predicted === null || actual === null) return null
  return (predicted - actual) * 100
}

/** Calibration table: for each probability band, what was said and what happened. */
export function calibration(items: Scored[]): Bucket[] {
  return BUCKETS.map(([from, to]) => {
    const inBucket = items.filter((item) => item.probability >= from && item.probability <= to)
    const predicted = meanProbability(inBucket) ?? 0
    const actual = hitRate(inBucket) ?? 0
    return { from, to, n: inBucket.length, predicted, actual }
  })
}

/** How far the buckets sit from perfect calibration, weighted by size, in points. */
export function calibrationError(items: Scored[]): number | null {
  if (items.length === 0) return null
  const buckets = calibration(items).filter((bucket) => bucket.n > 0)
  const weighted = buckets.reduce((sum, bucket) => sum + bucket.n * Math.abs(bucket.predicted - bucket.actual), 0)
  return (weighted / items.length) * 100
}

/**
 * The naive alternative: always say 50%. It is the score to beat, because a
 * ledger that cannot beat a coin flip has taught nobody anything.
 */
export function coinFlipBrier(items: Scored[]): number | null {
  if (items.length === 0) return null
  return items.reduce((sum, item) => sum + (0.5 - (item.outcome ? 1 : 0)) ** 2, 0) / items.length
}

export function formatPercent(value: number | null, digits = 0): string {
  if (value === null) return '—'
  return `${(value * 100).toFixed(digits)}%`
}

export function formatPoints(value: number | null, digits = 1): string {
  if (value === null) return '—'
  return `${value.toFixed(digits)} pt`
}
