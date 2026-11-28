import { decide } from '../src/calver.js'
import type { Tag } from '../src/types.js'

const HEAD = 'head-sha'
const OTHER = 'other-sha'

/** Tags on commits other than HEAD. */
const onOther = (...names: string[]): Tag[] =>
  names.map((name) => ({ name, commit: OTHER }))
/** Tags on HEAD. */
const onHead = (...names: string[]): Tag[] =>
  names.map((name) => ({ name, commit: HEAD }))

const FEB_2025 = new Date('2025-02-07T12:00:00Z')

describe('decide: tag format', () => {
  it.each([
    ['2025.2.0', '2025.2.1'],
    ['2025.2.34', '2025.2.35'],
    ['2025.2.9999', '2025.2.10000']
  ])('recognises %s and reads its micro', (tag, next) => {
    expect(decide(onOther(tag), HEAD, FEB_2025)).toEqual({
      kind: 'create',
      version: next,
      previous: tag
    })
  })

  it('recognises years and months far from today', () => {
    expect(decide(onOther('1000.1.1'), HEAD, FEB_2025)).toEqual({
      kind: 'create',
      version: '2025.2.0',
      previous: '1000.1.1'
    })
  })

  it.each([
    ['zero-padded month', '2026.09.0'],
    ['month 0', '2026.0.0'],
    ['month 13', '2026.13.0'],
    ['leading zero on micro', '2026.9.09'],
    ['two-digit year', '25.1.0'],
    ['v prefix', 'v2025.1.0'],
    ['semver', '1.0.0'],
    ['pre-release suffix', '2025.1.0-rc'],
    ['word', 'latest'],
    ['empty', '']
  ])('ignores %s (%s)', (_, tag) => {
    expect(decide(onOther('2025.2.3', tag), HEAD, FEB_2025)).toEqual({
      kind: 'create',
      version: '2025.2.4',
      previous: '2025.2.3'
    })
  })
})

describe('decide: ordering', () => {
  it('year outranks month', () => {
    expect(decide(onOther('2025.1.0', '2024.12.99'), HEAD, FEB_2025)).toEqual({
      kind: 'create',
      version: '2025.2.0',
      previous: '2025.1.0'
    })
  })

  it('months are compared numerically, not as text', () => {
    const oct2025 = new Date('2025-10-15T12:00:00Z')
    expect(decide(onOther('2025.9.5', '2025.10.0'), HEAD, oct2025)).toEqual({
      kind: 'create',
      version: '2025.10.1',
      previous: '2025.10.0'
    })
  })
})

describe('decide: current month is taken in UTC', () => {
  // Still January in UTC, even though it is February in UTC+1 and later.
  const lateJan = new Date('2025-01-31T23:30:00Z')

  it('bumps a January tag rather than starting February', () => {
    expect(decide(onOther('2025.1.4'), HEAD, lateJan)).toEqual({
      kind: 'create',
      version: '2025.1.5',
      previous: '2025.1.4'
    })
  })

  it('starts January when there are no tags', () => {
    expect(decide([], HEAD, lateJan)).toEqual({
      kind: 'create',
      version: '2025.1.0',
      previous: ''
    })
  })
})

describe('decide', () => {
  describe('creates a new tag', () => {
    it.each([
      {
        scenario: 'no tags at all → first tag of the month',
        tags: [],
        now: FEB_2025,
        version: '2025.2.0',
        previous: ''
      },
      {
        scenario: 'only non-CalVer tags → first tag of the month',
        tags: onOther('v1.0.0', 'latest'),
        now: FEB_2025,
        version: '2025.2.0',
        previous: ''
      },
      {
        scenario: 'latest tag from an earlier month → reset micro',
        tags: onOther('2024.9.999'),
        now: FEB_2025,
        version: '2025.2.0',
        previous: '2024.9.999'
      },
      {
        scenario: 'latest tag from this month → increment micro',
        tags: onOther('2025.1.9', '2025.2.3'),
        now: FEB_2025,
        version: '2025.2.4',
        previous: '2025.2.3'
      },
      {
        scenario: 'micro compared numerically, not as text',
        tags: onOther('2025.2.9', '2025.2.10'),
        now: FEB_2025,
        version: '2025.2.11',
        previous: '2025.2.10'
      },
      {
        scenario: 'December → January rolls the year',
        tags: onOther('2025.12.4'),
        now: new Date('2026-01-01T00:00:00Z'),
        version: '2026.1.0',
        previous: '2025.12.4'
      },
      {
        scenario: 'HEAD has only non-CalVer tags',
        tags: [...onOther('2025.2.0'), ...onHead('v1.0.0')],
        now: FEB_2025,
        version: '2025.2.1',
        previous: '2025.2.0'
      }
    ])('$scenario', ({ tags, now, version, previous }) => {
      expect(decide(tags, HEAD, now)).toEqual({
        kind: 'create',
        version,
        previous
      })
    })
  })

  describe('reuses a tag already on HEAD', () => {
    it.each([
      {
        scenario: 'HEAD tagged, earlier tags exist',
        tags: [...onOther('2025.1.4', '2025.2.0'), ...onHead('2025.2.1')],
        version: '2025.2.1',
        previous: '2025.2.0'
      },
      {
        scenario: 'HEAD holds the only CalVer tag',
        tags: onHead('2025.2.0'),
        version: '2025.2.0',
        previous: ''
      },
      {
        scenario: 'HEAD has several CalVer tags → the highest',
        tags: onHead('2025.2.0', '2025.2.1', 'latest'),
        version: '2025.2.1',
        previous: ''
      },
      {
        scenario: 'HEAD tagged, only later tags exist elsewhere → no previous',
        tags: [...onHead('2025.2.0'), ...onOther('2025.3.0')],
        version: '2025.2.0',
        previous: ''
      },
      {
        scenario: 'HEAD tagged between older and newer tags → older only',
        tags: [
          ...onOther('2025.1.4', '2025.2.0', '2025.2.2', '2025.3.0'),
          ...onHead('2025.2.1')
        ],
        version: '2025.2.1',
        previous: '2025.2.0'
      }
    ])('$scenario', ({ tags, version, previous }) => {
      expect(decide(tags, HEAD, FEB_2025)).toEqual({
        kind: 'reuse',
        version,
        previous
      })
    })
  })

  describe('refuses when the latest tag is in a later month', () => {
    it.each([
      { scenario: 'later month, same year', latest: '2025.3.0' },
      { scenario: 'later year, earlier month', latest: '2026.1.0' }
    ])('$scenario', ({ latest }) => {
      expect(decide(onOther('2025.2.0', latest), HEAD, FEB_2025)).toEqual({
        kind: 'future',
        latest,
        today: '2025.2'
      })
    })
  })

  describe('with a prefix', () => {
    it.each([
      {
        scenario: 'only prefixed tags count; unprefixed ones are ignored',
        tags: onOther('v2025.2.3', '2025.2.9'),
        expected: { kind: 'create', version: '2025.2.4', previous: '2025.2.3' }
      },
      {
        scenario: 'no prefixed tags → first tag of the month',
        tags: onOther('2025.2.9', 'release-2025.2.9'),
        expected: { kind: 'create', version: '2025.2.0', previous: '' }
      },
      {
        scenario: 'tag must be exactly prefix + CalVer',
        tags: onOther('vv2025.2.3', 'v2025.2.3-rc'),
        expected: { kind: 'create', version: '2025.2.0', previous: '' }
      },
      {
        scenario: 'HEAD tagged with the prefix → reuse',
        tags: [...onOther('v2025.2.0'), ...onHead('v2025.2.1')],
        expected: { kind: 'reuse', version: '2025.2.1', previous: '2025.2.0' }
      },
      {
        scenario: 'HEAD tagged without the prefix → create a prefixed tag',
        tags: [...onOther('v2025.2.0'), ...onHead('2025.2.7')],
        expected: { kind: 'create', version: '2025.2.1', previous: '2025.2.0' }
      },
      {
        scenario: 'later-month prefixed tag → refuse',
        tags: onOther('v2025.3.0'),
        expected: { kind: 'future', latest: '2025.3.0', today: '2025.2' }
      }
    ])('$scenario', ({ tags, expected }) => {
      expect(decide(tags, HEAD, FEB_2025, 'v')).toEqual(expected)
    })
  })
})

/**
 * End-to-end table of what the action outputs for a range of tag layouts,
 * all evaluated on 7 Feb 2025 (UTC). Mirrors the `currentVersion` /
 * `nextVersion` outputs set in `main.ts`; 'fails' means the action errors
 * without setting outputs.
 */
describe('output table', () => {
  type Outcome =
    | {
        result: 'create' | 'reuse'
        currentVersion: string
        nextVersion: string
      }
    | { result: 'fails' }

  const create = (currentVersion: string, nextVersion: string): Outcome => ({
    result: 'create',
    currentVersion,
    nextVersion
  })
  const reuse = (currentVersion: string, nextVersion: string): Outcome => ({
    result: 'reuse',
    currentVersion,
    nextVersion
  })
  const fails: Outcome = { result: 'fails' }

  const outcome = (tags: Tag[], prefix = ''): Outcome => {
    const decision = decide(tags, HEAD, FEB_2025, prefix)
    return decision.kind === 'future'
      ? fails
      : {
          result: decision.kind,
          currentVersion: decision.previous,
          nextVersion: decision.version
        }
  }

  it.each<[string, Tag[], string, Outcome]>([
    // New tag, first of the month
    ['1. no tags at all', [], '', create('', '2025.2.0')],
    [
      '2. only non-CalVer tags',
      onOther('v1.0.0', 'latest'),
      '',
      create('', '2025.2.0')
    ],
    [
      '3. last tag in an earlier month',
      onOther('2025.1.4'),
      '',
      create('2025.1.4', '2025.2.0')
    ],
    [
      '4. last tag in an earlier year',
      onOther('2024.12.3'),
      '',
      create('2024.12.3', '2025.2.0')
    ],
    [
      '5. badly formed tags only',
      onOther('2025.02.1', '2025.2.01', '2025.13.0', '25.2.0', '2025.2.3-rc'),
      '',
      create('', '2025.2.0')
    ],

    // New tag, same month: micro goes up
    [
      '6. first tag of this month exists',
      onOther('2025.1.4', '2025.2.0'),
      '',
      create('2025.2.0', '2025.2.1')
    ],
    [
      '7. several tags this month',
      onOther('2025.2.0', '2025.2.1', '2025.2.9'),
      '',
      create('2025.2.9', '2025.2.10')
    ],
    [
      '8. sorted as numbers, not text',
      onOther('2025.2.9', '2025.2.10'),
      '',
      create('2025.2.10', '2025.2.11')
    ],
    [
      '9. CalVer mixed with other tags',
      onOther('v9.9.9', '2025.2.3', 'nightly'),
      '',
      create('2025.2.3', '2025.2.4')
    ],
    [
      '10. HEAD has only a non-CalVer tag',
      [...onOther('2025.2.0'), ...onHead('v1.0.0')],
      '',
      create('2025.2.0', '2025.2.1')
    ],

    // HEAD already tagged: no new tag
    [
      '11. older tags elsewhere',
      [...onOther('2025.1.4', '2025.2.0'), ...onHead('2025.2.1')],
      '',
      reuse('2025.2.0', '2025.2.1')
    ],
    [
      '12. HEAD holds the only tag',
      onHead('2025.2.0'),
      '',
      reuse('', '2025.2.0')
    ],
    [
      '13. HEAD has two CalVer tags',
      onHead('2025.2.0', '2025.2.1'),
      '',
      reuse('', '2025.2.1')
    ],
    [
      '14. HEAD tagged in an earlier month (re-run)',
      [...onOther('2024.12.0'), ...onHead('2025.1.3')],
      '',
      reuse('2024.12.0', '2025.1.3')
    ],
    [
      '15. newer tags elsewhere (old commit re-run)',
      [...onOther('2025.1.4', '2025.2.2'), ...onHead('2025.2.1')],
      '',
      reuse('2025.1.4', '2025.2.1')
    ],
    [
      '16. only newer tags elsewhere',
      [...onOther('2025.3.0'), ...onHead('2025.2.0')],
      '',
      reuse('', '2025.2.0')
    ],
    [
      "17. HEAD's tag is dated next month",
      onHead('2025.3.0'),
      '',
      reuse('', '2025.3.0')
    ],

    // Refuses: newest tag is dated after this month
    [
      '18. newest tag in a later month',
      onOther('2025.2.0', '2025.3.0'),
      '',
      fails
    ],
    ['19. newest tag in a later year', onOther('2026.1.0'), '', fails],

    // With prefix `v` (outputs never include the prefix)
    [
      '20. only prefixed tags count',
      onOther('v2025.2.3', '2025.2.9'),
      'v',
      create('2025.2.3', '2025.2.4')
    ],
    ['21. no prefixed tags', onOther('2025.2.9'), 'v', create('', '2025.2.0')],
    [
      '22. HEAD tagged without the prefix',
      [...onOther('v2025.2.0'), ...onHead('2025.2.7')],
      'v',
      create('2025.2.0', '2025.2.1')
    ]
  ])('%s', (_scenario, tags, prefix, expected) => {
    expect(outcome(tags, prefix)).toEqual(expected)
  })
})
