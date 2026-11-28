import { exec } from '@actions/exec'
import type { Tag } from './types.js'

const REMOTE = 'origin'

export async function listRemoteTags(): Promise<Tag[]> {
  const output = await git(
    ['ls-remote', '--tags', REMOTE],
    `Could not list tags on remote "${REMOTE}". Check the repository was checked out with actions/checkout and that its credentials were not disabled (persist-credentials: false).`,
    { silent: true }
  )

  const tags = new Map<string, string>()

  for (const line of output.split('\n')) {
    const [sha, ref] = line.trim().split('\t')
    if (!sha || !ref?.startsWith('refs/tags/')) continue

    const name = ref.slice('refs/tags/'.length)
    if (name.endsWith('^{}')) {
      tags.set(name.slice(0, -'^{}'.length), sha)
    } else if (!tags.has(name)) {
      tags.set(name, sha)
    }
  }

  return [...tags].map(([name, commit]) => ({ name, commit }))
}

export async function retrieveHeadCommit(): Promise<string> {
  const output = await git(
    ['rev-parse', 'HEAD'],
    'Could not resolve HEAD. Check the repository was checked out before this step.',
    { silent: true }
  )
  return output.trim()
}

export async function createAndPushTag(tag: string): Promise<void> {
  await git(['tag', tag], `Could not create the git tag ${tag}.`)
  await git(
    ['push', REMOTE, `refs/tags/${tag}`],
    `Could not push the git tag ${tag} to "${REMOTE}". Check the job has "contents: write" permission.`
  )
}

async function git(
  args: string[],
  failureMessage: string,
  { silent = false } = {}
): Promise<string> {
  let stdout = ''
  const exitCode = await exec('git', args, {
    silent,
    ignoreReturnCode: true,
    listeners: { stdout: (data: Buffer) => (stdout += data.toString()) }
  })
  if (exitCode !== 0) throw new Error(failureMessage)
  return stdout
}
