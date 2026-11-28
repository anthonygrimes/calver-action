/** A parsed `YYYY.MM.MICRO` version. */
export interface CalVer {
  year: number
  month: number
  micro: number
}

/** A tag on the remote and the commit it points at. */
export interface Tag {
  name: string
  commit: string
}

/**
 * HEAD already carries a CalVer tag: reuse it, create nothing.
 * `previous` is the highest CalVer tag on another commit that is older than
 * `version`, i.e. what `previous` was when `version` was first created.
 * Tags newer than `version` are ignored.
 */
export interface ReuseDecision {
  kind: 'reuse'
  version: string
  previous: string
}

/** Create and push `version`. `previous` is the highest existing tag. */
export interface CreateDecision {
  kind: 'create'
  version: string
  previous: string
}

/** The latest tag is dated after the current month; refuse to guess. */
export interface FutureDecision {
  kind: 'future'
  latest: string
  today: string
}

export type Decision = ReuseDecision | CreateDecision | FutureDecision
