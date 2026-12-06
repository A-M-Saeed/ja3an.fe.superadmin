import {
  GrantTimes,
  HOUR_MS,
  TABLE_ONE_WINDOW_MS,
  URGENT_WINDOW_MS,
  VALIDITY_MS,
  colourOf,
  compareForAllTable,
  deriveStatus,
  isExpired,
  isUrgent,
  remaining,
  tabCounts,
  tabOf,
  tableOf
} from './grant-rules'
import { GrantStatus } from './support-requests-api.types'

const NOW = Date.parse('2026-11-29T12:00:00+00:00')
const MIN = 60_000
const DAY = 24 * HOUR_MS

/** A grant created `ageMs` before `NOW`, expiring 168 h after creation. */
function grant(
  ageMs: number,
  status: GrantStatus = 'New',
  id = 'g'
): GrantTimes {
  const createdAt = NOW - ageMs
  return { id, createdAt, expiresAt: createdAt + VALIDITY_MS, status }
}

describe('grant-rules constants', () => {
  it('are absolute hours', () => {
    expect(URGENT_WINDOW_MS).toBe(24 * HOUR_MS)
    expect(TABLE_ONE_WINDOW_MS).toBe(72 * HOUR_MS)
    expect(VALIDITY_MS).toBe(168 * HOUR_MS)
  })
})

describe('deriveStatus and isExpired', () => {
  const cases: [string, number, GrantStatus, GrantStatus][] = [
    ['New just created', 0, 'New', 'New'],
    ['New 1 ms before expiry', VALIDITY_MS - 1, 'New', 'New'],
    ['New exactly at expiry', VALIDITY_MS, 'New', 'Expired'],
    ['New past expiry', VALIDITY_MS + MIN, 'New', 'Expired'],
    [
      'InProgress 1 ms before expiry',
      VALIDITY_MS - 1,
      'InProgress',
      'InProgress'
    ],
    ['InProgress exactly at expiry', VALIDITY_MS, 'InProgress', 'Expired'],
    ['Done just created', 0, 'Done', 'Done'],
    ['Done long after expiry', 30 * DAY, 'Done', 'Done'],
    ['wire Expired stays expired', DAY, 'Expired', 'Expired']
  ]
  it.each(cases)('%s', (_n, age, status, expected) => {
    expect(deriveStatus(grant(age, status), NOW)).toBe(expected)
    expect(isExpired(grant(age, status), NOW)).toBe(expected === 'Expired')
  })
})

describe('isUrgent (under 24 h left, New or InProgress, not expired)', () => {
  const urgentAge = VALIDITY_MS - URGENT_WINDOW_MS
  const cases: [string, number, GrantStatus, boolean][] = [
    ['2 h old', 2 * HOUR_MS, 'New', false],
    ['6 days old (24 h 0 min left)', 6 * DAY, 'New', false],
    ['exactly 24 h left', urgentAge, 'New', false],
    ['24 h minus 1 ms left', urgentAge + 1, 'New', true],
    ['24 h minus 1 min left', urgentAge + MIN, 'InProgress', true],
    ['1 ms left', VALIDITY_MS - 1, 'New', true],
    ['exactly expired', VALIDITY_MS, 'New', false],
    ['expired', VALIDITY_MS + HOUR_MS, 'InProgress', false],
    ['Done under 24 h left', VALIDITY_MS - HOUR_MS, 'Done', false],
    ['Done long expired', 30 * DAY, 'Done', false]
  ]
  it.each(cases)('%s', (_n, age, status, expected) => {
    expect(isUrgent(grant(age, status), NOW)).toBe(expected)
  })
})

describe('remaining', () => {
  it('is expiresAt minus now', () => {
    expect(remaining(grant(2 * DAY), NOW)).toBe(5 * DAY)
    expect(remaining(grant(0), NOW)).toBe(VALIDITY_MS)
  })
  it('is 0 at and after expiry, never negative', () => {
    expect(remaining(grant(VALIDITY_MS), NOW)).toBe(0)
    expect(remaining(grant(VALIDITY_MS + DAY), NOW)).toBe(0)
  })
  it('accepts ISO instants with an offset', () => {
    const g: GrantTimes = {
      id: 'x',
      createdAt: '2026-11-29T10:00:00+02:00',
      expiresAt: '2026-12-06T10:00:00+02:00',
      status: 'New'
    }
    // created 08:00Z, now 12:00Z: 4 h old
    expect(remaining(g, NOW)).toBe(VALIDITY_MS - 4 * HOUR_MS)
  })
})

describe('tableOf (3-day rule, independent of validity)', () => {
  const cases: [string, number, GrantStatus, 'new' | 'all'][] = [
    ['2 h old New', 2 * HOUR_MS, 'New', 'new'],
    ['71 h 59 min InProgress', TABLE_ONE_WINDOW_MS - MIN, 'InProgress', 'new'],
    ['72 h minus 1 ms', TABLE_ONE_WINDOW_MS - 1, 'New', 'new'],
    ['exactly 72 h', TABLE_ONE_WINDOW_MS, 'New', 'all'],
    ['exactly 72 h InProgress', TABLE_ONE_WINDOW_MS, 'InProgress', 'all'],
    ['72 h plus 1 ms', TABLE_ONE_WINDOW_MS + 1, 'New', 'all'],
    ['Done 1 h old', HOUR_MS, 'Done', 'all'],
    ['Done 2 days old', 2 * DAY, 'Done', 'all'],
    ['expired 8 days old', 8 * DAY, 'New', 'all']
  ]
  it.each(cases)('%s', (_n, age, status, expected) => {
    expect(tableOf(grant(age, status), NOW)).toBe(expected)
  })

  it('3-day vs 7-day independence: 4 days old Gray is in Table 2 yet startable', () => {
    const g = grant(4 * DAY, 'New')
    expect(tableOf(g, NOW)).toBe('all')
    expect(isExpired(g, NOW)).toBe(false)
    expect(deriveStatus(g, NOW)).toBe('New')
    expect(remaining(g, NOW)).toBe(3 * DAY)
  })

  it('3-day vs 7-day independence: 2 days old is in Table 1 with 5 days left', () => {
    const g = grant(2 * DAY, 'New')
    expect(tableOf(g, NOW)).toBe('new')
    expect(remaining(g, NOW)).toBe(5 * DAY)
  })
})

describe('colourOf (Done never red)', () => {
  const cases: [string, number, GrantStatus, string][] = [
    ['New fresh', HOUR_MS, 'New', 'gray'],
    ['InProgress fresh', HOUR_MS, 'InProgress', 'yellow'],
    ['New exactly 24 h left', VALIDITY_MS - URGENT_WINDOW_MS, 'New', 'gray'],
    [
      'InProgress exactly 24 h left',
      VALIDITY_MS - URGENT_WINDOW_MS,
      'InProgress',
      'yellow'
    ],
    ['New under 24 h', VALIDITY_MS - HOUR_MS, 'New', 'red'],
    ['InProgress under 24 h', VALIDITY_MS - HOUR_MS, 'InProgress', 'red'],
    ['New expired', VALIDITY_MS, 'New', 'red'],
    ['Done fresh', HOUR_MS, 'Done', 'green'],
    ['Done under 24 h left', VALIDITY_MS - HOUR_MS, 'Done', 'green'],
    ['Done long expired', 20 * DAY, 'Done', 'green']
  ]
  it.each(cases)('%s', (_n, age, status, expected) => {
    expect(colourOf(grant(age, status), NOW)).toBe(expected)
  })
})

describe('tabOf', () => {
  const cases: [string, number, GrantStatus, string][] = [
    ['Done', DAY, 'Done', 'done'],
    ['expired', VALIDITY_MS, 'New', 'expired'],
    ['urgent New', VALIDITY_MS - HOUR_MS, 'New', 'red'],
    ['urgent InProgress', VALIDITY_MS - HOUR_MS, 'InProgress', 'red'],
    ['gray', 4 * DAY, 'New', 'new'],
    ['yellow', 4 * DAY, 'InProgress', 'inProgress']
  ]
  it.each(cases)('%s', (_n, age, status, expected) => {
    expect(tabOf(grant(age, status), NOW)).toBe(expected)
  })
})

describe('compareForAllTable', () => {
  const sorted = (grants: GrantTimes[]): string[] =>
    [...grants].sort((a, b) => compareForAllTable(a, b, NOW)).map((g) => g.id)

  it('orders red (soonest expiry first), Expired, New, InProgress, Done', () => {
    const grants = [
      grant(10 * DAY, 'Done', 'done'),
      grant(4 * DAY, 'InProgress', 'yellow'),
      grant(4 * DAY, 'New', 'gray'),
      grant(8 * DAY, 'New', 'expired'),
      grant(6.5 * DAY, 'New', 'redLater'),
      grant(6.9 * DAY, 'InProgress', 'redSooner')
    ]
    expect(sorted(grants)).toEqual([
      'redSooner',
      'redLater',
      'expired',
      'gray',
      'yellow',
      'done'
    ])
  })

  it('orders inside a group newest first, then id', () => {
    const grants = [
      grant(5 * DAY, 'New', 'old'),
      grant(4 * DAY, 'New', 'newer'),
      grant(4 * DAY, 'New', 'a-tie'),
      grant(4 * DAY, 'New', 'b-tie')
    ]
    expect(sorted(grants)).toEqual(['a-tie', 'b-tie', 'newer', 'old'])
  })

  it('red is createdAt ascending even when expiresAt disagrees', () => {
    const early: GrantTimes = {
      ...grant(6.5 * DAY, 'New', 'early'),
      expiresAt: grant(6.5 * DAY, 'New', 'x').expiresAt
    }
    const late: GrantTimes = {
      ...grant(6.2 * DAY, 'New', 'late'),
      // Expires sooner than `early` although it was created later.
      expiresAt: grant(6.9 * DAY, 'New', 'x').expiresAt
    }
    expect(tabOf(early, NOW)).toBe('red')
    expect(tabOf(late, NOW)).toBe('red')
    expect(sorted([late, early])).toEqual(['early', 'late'])
  })

  it('red ties on expiry fall back to id', () => {
    const grants = [
      grant(6.5 * DAY, 'New', 'b'),
      grant(6.5 * DAY, 'InProgress', 'a')
    ]
    expect(sorted(grants)).toEqual(['a', 'b'])
  })

  it('Done and expired groups sort newest first', () => {
    const grants = [
      grant(9 * DAY, 'New', 'oldExpired'),
      grant(8 * DAY, 'New', 'newExpired'),
      grant(9 * DAY, 'Done', 'oldDone'),
      grant(1 * DAY, 'Done', 'newDone')
    ]
    expect(sorted(grants)).toEqual([
      'newExpired',
      'oldExpired',
      'newDone',
      'oldDone'
    ])
  })
})

describe('tabCounts (Table 2 members only)', () => {
  const grants = [
    grant(2 * HOUR_MS, 'New', 't1-new'),
    grant(2 * DAY, 'InProgress', 't1-prog'),
    grant(6.5 * DAY, 'New', 'red'),
    grant(6.2 * DAY, 'InProgress', 'red2'),
    grant(8 * DAY, 'New', 'exp'),
    grant(4 * DAY, 'New', 'gray'),
    grant(4 * DAY, 'New', 'gray2'),
    grant(5 * DAY, 'InProgress', 'yellow'),
    grant(HOUR_MS, 'Done', 'done'),
    grant(10 * DAY, 'Done', 'done2')
  ]

  it('counts only Table 2 members and sums the tabs to all', () => {
    const c = tabCounts(grants, NOW)
    expect(c).toEqual({
      all: 8,
      red: 2,
      expired: 1,
      new: 2,
      inProgress: 1,
      done: 2
    })
    expect(c.all).toBe(c.red + c.expired + c.new + c.inProgress + c.done)
  })

  it('is all zero for an empty list', () => {
    expect(tabCounts([], NOW)).toEqual({
      all: 0,
      red: 0,
      expired: 0,
      new: 0,
      inProgress: 0,
      done: 0
    })
  })

  it('each Table 2 member is in exactly one class', () => {
    const table2 = grants.filter((g) => tableOf(g, NOW) === 'all')
    const classes = table2.map((g) => tabOf(g, NOW))
    expect(classes).toHaveLength(8)
  })
})

describe('boundaries move with time, by absolute hours', () => {
  it('a grant crosses 1 day left, 3 days and 7 days exactly', () => {
    const created = NOW
    const g: GrantTimes = {
      id: 'x',
      createdAt: created,
      expiresAt: created + VALIDITY_MS,
      status: 'New'
    }
    const at = (ms: number): number => created + ms
    expect(isUrgent(g, at(6 * DAY - 1))).toBe(false)
    expect(isUrgent(g, at(6 * DAY + 1))).toBe(true)
    expect(tableOf(g, at(3 * DAY - 1))).toBe('new')
    expect(tableOf(g, at(3 * DAY))).toBe('all')
    expect(deriveStatus(g, at(7 * DAY - 1))).toBe('New')
    expect(deriveStatus(g, at(7 * DAY))).toBe('Expired')
  })

  describe('Cairo DST changes never move a boundary', () => {
    // Egypt DST 2026 starts Fri 24 Apr 00:00 (+02:00 to +03:00) and ends
    // Thu 29 Oct 24:00 (+03:00 to +02:00). Durations stay absolute hours.
    it('spring forward: 72 h is 72 elapsed hours, not 3 calendar days', () => {
      const created = Date.parse('2026-04-22T12:00:00+02:00')
      const g: GrantTimes = {
        id: 'dst',
        createdAt: created,
        expiresAt: created + VALIDITY_MS,
        status: 'New'
      }
      const exactly72h = created + 72 * HOUR_MS
      // wall clock reads 13:00 (+03:00) on 25 Apr: one hour later than 12:00
      expect(tableOf(g, exactly72h - 1)).toBe('new')
      expect(tableOf(g, exactly72h)).toBe('all')
      expect(new Date(exactly72h).toISOString()).toBe(
        '2026-04-25T10:00:00.000Z'
      )
    })

    it('fall back: 168 h is 168 elapsed hours, not 7 calendar days', () => {
      const created = Date.parse('2026-10-25T12:00:00+03:00')
      const g: GrantTimes = {
        id: 'dst2',
        createdAt: created,
        expiresAt: created + VALIDITY_MS,
        status: 'InProgress'
      }
      const expiry = created + 168 * HOUR_MS
      expect(deriveStatus(g, expiry - 1)).toBe('InProgress')
      expect(deriveStatus(g, expiry)).toBe('Expired')
      expect(isUrgent(g, expiry - URGENT_WINDOW_MS)).toBe(false)
      expect(isUrgent(g, expiry - URGENT_WINDOW_MS + 1)).toBe(true)
      // the same instants in the other offset behave identically
      const sameInstants: GrantTimes = {
        ...g,
        createdAt: '2026-10-25T09:00:00+00:00',
        expiresAt: new Date(expiry).toISOString()
      }
      expect(deriveStatus(sameInstants, expiry)).toBe('Expired')
    })
  })
})
