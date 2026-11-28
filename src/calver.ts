import type { CalVer, Decision, Tag } from './types.js'

/** A CalVer tag with its prefix removed, and the commit it points at. */
interface CalVerTag {
  version: CalVer
  commit: string
}

/**
 * Decides which version the commit at `head` should get, given every tag on
 * the remote and the current time.
 *
 * Only tags of the form `<prefix>YYYY.MM.MICRO` are considered. The prefix is
 * stripped before comparing, so every version in the returned decision is
 * unprefixed.
 */
export function decide(
  allTags: Tag[],
  head: string,
  now: Date,
  prefix = ''
): Decision {
  const tags = calverTags(allTags, prefix)

  const onHead = highest(versionsWhere(tags, (t) => t.commit === head))
  if (onHead) {
    const before = highest(
      versionsWhere(
        tags,
        (t) => t.commit !== head && compare(t.version, onHead) < 0
      )
    )
    return {
      kind: 'reuse',
      version: format(onHead),
      previous: formatOrEmpty(before)
    }
  }

  const thisMonth = startOfMonth(now)
  const newest = highest(tags.map((t) => t.version))

  // No tags yet: start this month at micro 0.
  if (!newest) {
    return { kind: 'create', version: format(thisMonth), previous: '' }
  }

  const previous = format(newest)
  const order = compareMonth(newest, thisMonth)

  // Newest tag is from an earlier month: start this month at micro 0.
  if (order < 0) {
    return { kind: 'create', version: format(thisMonth), previous }
  }

  // Newest tag is from a later month: the clock or the tags are wrong.
  if (order > 0) {
    return {
      kind: 'future',
      latest: previous,
      today: `${thisMonth.year}.${thisMonth.month}`
    }
  }

  // Newest tag is from this month: bump micro.
  return {
    kind: 'create',
    version: format({ ...newest, micro: newest.micro + 1 }),
    previous
  }
}

const CALVER_PATTERN = /^(\d{4})\.(1[0-2]|[1-9])\.(0|[1-9]\d*)$/

function parse(tag: string): CalVer | undefined {
  const match = CALVER_PATTERN.exec(tag)
  if (!match) return undefined
  const [, year, month, micro] = match
  return { year: Number(year), month: Number(month), micro: Number(micro) }
}

function format({ year, month, micro }: CalVer): string {
  return `${year}.${month}.${micro}`
}

function formatOrEmpty(version: CalVer | undefined): string {
  return version ? format(version) : ''
}
function calverTags(tags: Tag[], prefix: string): CalVerTag[] {
  return tags.flatMap(({ name, commit }) => {
    if (!name.startsWith(prefix)) return []
    const version = parse(name.slice(prefix.length))
    return version ? [{ version, commit }] : []
  })
}

function compare(a: CalVer, b: CalVer): number {
  return compareMonth(a, b) || a.micro - b.micro
}

function compareMonth(a: CalVer, b: CalVer): number {
  return a.year - b.year || a.month - b.month
}

function highest(versions: CalVer[]): CalVer | undefined {
  return versions.reduce<CalVer | undefined>(
    (best, v) => (best === undefined || compare(v, best) > 0 ? v : best),
    undefined
  )
}

function versionsWhere(
  tags: CalVerTag[],
  predicate: (tag: CalVerTag) => boolean
): CalVer[] {
  return tags.filter(predicate).map((t) => t.version)
}

function startOfMonth(now: Date): CalVer {
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, micro: 0 }
}
