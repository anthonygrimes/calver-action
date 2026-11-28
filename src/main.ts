import * as core from '@actions/core'
import { decide } from './calver.js'
import { createAndPushTag, retrieveHeadCommit, listRemoteTags } from './git.js'

export async function run(): Promise<void> {
  try {
    const prefix = core.getInput('prefix')

    const tags = await listRemoteTags()
    const head = await retrieveHeadCommit()
    const decision = decide(tags, head, new Date(), prefix)

    switch (decision.kind) {
      case 'future':
        throw new Error(
          `The latest tag "${prefix}${decision.latest}" is dated after the current month (${decision.today}, UTC). ` +
            'Refusing to create a tag: delete or rename the incorrect tag, or check the runner clock.'
        )

      case 'reuse':
        core.info(
          `HEAD is already tagged "${prefix}${decision.version}". Reusing it; no new tag created.`
        )
        break

      case 'create':
        core.info(
          decision.previous
            ? `Latest tag is "${prefix}${decision.previous}". Tagging HEAD as "${prefix}${decision.version}".`
            : `No CalVer tags found. Tagging HEAD as "${prefix}${decision.version}".`
        )
        await createAndPushTag(`${prefix}${decision.version}`)
        core.info(`Pushed tag "${prefix}${decision.version}".`)
        break
    }

    core.setOutput('currentVersion', decision.previous)
    core.setOutput(
      'currentVersionPrefixed',
      decision.previous ? `${prefix}${decision.previous}` : ''
    )
    core.setOutput('nextVersion', decision.version)
    core.setOutput('nextVersionPrefixed', `${prefix}${decision.version}`)
  } catch (error) {
    core.setFailed(error instanceof Error ? error.message : String(error))
  }
}
