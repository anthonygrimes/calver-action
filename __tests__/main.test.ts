import { jest } from '@jest/globals'
import * as core from '../__fixtures__/core.js'
import type { Tag } from '../src/types.js'

const git = {
  listRemoteTags: jest.fn<() => Promise<Tag[]>>(),
  retrieveHeadCommit: jest.fn<() => Promise<string>>(),
  createAndPushTag: jest.fn<(tag: string) => Promise<void>>()
}

jest.unstable_mockModule('@actions/core', () => core)
jest.unstable_mockModule('../src/git.js', () => git)

const { run } = await import('../src/main.js')

const HEAD = 'head-sha'

function remoteHas(...tags: Tag[]) {
  core.getInput.mockReturnValue('')
  git.listRemoteTags.mockResolvedValue(tags)
  git.retrieveHeadCommit.mockResolvedValue(HEAD)
  git.createAndPushTag.mockResolvedValue()
}

function withPrefix(prefix: string) {
  core.getInput.mockImplementation((name) => (name === 'prefix' ? prefix : ''))
}

function expectOutputs(
  next: string,
  current: string,
  prefixed: { next: string; current: string } = { next, current }
) {
  expect(core.setOutput).toHaveBeenCalledTimes(4)
  expect(core.setOutput).toHaveBeenCalledWith('nextVersion', next)
  expect(core.setOutput).toHaveBeenCalledWith('currentVersion', current)
  expect(core.setOutput).toHaveBeenCalledWith(
    'nextVersionPrefixed',
    prefixed.next
  )
  expect(core.setOutput).toHaveBeenCalledWith(
    'currentVersionPrefixed',
    prefixed.current
  )
}

beforeAll(() => {
  jest.useFakeTimers({ now: new Date('2025-02-07T12:00:00Z') })
})

afterAll(() => {
  jest.useRealTimers()
})

afterEach(() => {
  jest.resetAllMocks()
})

it('creates, pushes and outputs a new tag', async () => {
  remoteHas({ name: '2025.2.0', commit: 'older' })

  await run()

  expect(git.createAndPushTag).toHaveBeenCalledWith('2025.2.1')
  expectOutputs('2025.2.1', '2025.2.0')
  expect(core.setFailed).not.toHaveBeenCalled()
})

it('outputs an empty current version for the first tag', async () => {
  remoteHas()

  await run()

  expect(git.createAndPushTag).toHaveBeenCalledWith('2025.2.0')
  expectOutputs('2025.2.0', '')
  expect(core.setFailed).not.toHaveBeenCalled()
})

it('tags with the prefix and outputs both forms', async () => {
  remoteHas(
    { name: 'v2025.2.0', commit: 'older' },
    { name: '2025.2.5', commit: 'older' }
  )
  withPrefix('v')

  await run()

  expect(git.createAndPushTag).toHaveBeenCalledWith('v2025.2.1')
  expectOutputs('2025.2.1', '2025.2.0', {
    next: 'v2025.2.1',
    current: 'v2025.2.0'
  })
  expect(core.setFailed).not.toHaveBeenCalled()
})

it('leaves currentVersionPrefixed empty when no prefixed tag exists', async () => {
  remoteHas({ name: '2025.2.5', commit: 'older' })
  withPrefix('v')

  await run()

  expect(git.createAndPushTag).toHaveBeenCalledWith('v2025.2.0')
  expectOutputs('2025.2.0', '', { next: 'v2025.2.0', current: '' })
})

it('names the prefixed tag when it is dated in a later month', async () => {
  remoteHas({ name: 'v2025.3.0', commit: 'older' })
  withPrefix('v')

  await run()

  expect(git.createAndPushTag).not.toHaveBeenCalled()
  expect(core.setFailed).toHaveBeenCalledWith(
    expect.stringContaining('"v2025.3.0" is dated after the current month')
  )
})

it('reuses the tag already on HEAD without pushing', async () => {
  remoteHas(
    { name: '2025.2.0', commit: 'older' },
    { name: '2025.2.1', commit: HEAD }
  )

  await run()

  expect(git.createAndPushTag).not.toHaveBeenCalled()
  expectOutputs('2025.2.1', '2025.2.0')
  expect(core.setFailed).not.toHaveBeenCalled()
})

it('fails, without tagging, when the latest tag is in a later month', async () => {
  remoteHas({ name: '2025.3.0', commit: 'older' })

  await run()

  expect(git.createAndPushTag).not.toHaveBeenCalled()
  expect(core.setOutput).not.toHaveBeenCalled()
  expect(core.setFailed).toHaveBeenCalledWith(
    expect.stringMatching(
      /"2025\.3\.0" is dated after the current month \(2025\.2, UTC\)/
    )
  )
})

it('reports git failures without setting outputs', async () => {
  remoteHas()
  git.createAndPushTag.mockRejectedValue(new Error('push rejected'))

  await run()

  expect(core.setOutput).not.toHaveBeenCalled()
  expect(core.setFailed).toHaveBeenCalledWith('push rejected')
})

it('reports non-Error throws as strings', async () => {
  git.listRemoteTags.mockRejectedValue('boom')

  await run()

  expect(core.setFailed).toHaveBeenCalledWith('boom')
})
