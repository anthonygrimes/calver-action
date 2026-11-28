import { jest } from '@jest/globals'
import * as exec from '../__fixtures__/exec.js'

jest.unstable_mockModule('@actions/exec', () => exec)

const { createAndPushTag, retrieveHeadCommit, listRemoteTags } =
  await import('../src/git.js')

function gitReturns(stdout: string, exitCode = 0) {
  exec.exec.mockImplementation(async (_cmd, _args, options) => {
    options?.listeners?.stdout?.(Buffer.from(stdout))
    return exitCode
  })
}

afterEach(() => {
  jest.resetAllMocks()
})

describe('listRemoteTags', () => {
  it('lists tags on origin', async () => {
    gitReturns('aaa\trefs/tags/2025.1.0\n')

    await expect(listRemoteTags()).resolves.toEqual([
      { name: '2025.1.0', commit: 'aaa' }
    ])
    expect(exec.exec).toHaveBeenCalledWith(
      'git',
      ['ls-remote', '--tags', 'origin'],
      expect.objectContaining({ silent: true })
    )
  })

  it('explains how to fix a failure', async () => {
    gitReturns('', 128)

    await expect(listRemoteTags()).rejects.toThrow(/persist-credentials/)
  })

  it('reads lightweight tags', async () => {
    gitReturns('aaa\trefs/tags/2025.1.0\n')

    await expect(listRemoteTags()).resolves.toEqual([
      { name: '2025.1.0', commit: 'aaa' }
    ])
  })

  it('maps annotated tags to the commit they point at, not the tag object', async () => {
    const output = [
      'tagobj\trefs/tags/2025.2.0',
      'commit\trefs/tags/2025.2.0^{}'
    ].join('\n')

    gitReturns(output)

    await expect(listRemoteTags()).resolves.toEqual([
      { name: '2025.2.0', commit: 'commit' }
    ])
  })

  it('handles the peeled line arriving before the tag object line', async () => {
    const output = [
      'commit\trefs/tags/2025.2.0^{}',
      'tagobj\trefs/tags/2025.2.0'
    ].join('\n')

    gitReturns(output)

    await expect(listRemoteTags()).resolves.toEqual([
      { name: '2025.2.0', commit: 'commit' }
    ])
  })

  it('ignores blank lines, CRLF and non-tag refs', async () => {
    const output = 'aaa\trefs/tags/v1\r\n\nbbb\trefs/heads/main\n'

    gitReturns(output)

    await expect(listRemoteTags()).resolves.toEqual([
      { name: 'v1', commit: 'aaa' }
    ])
  })

  it('skips malformed lines without a tab-separated ref', async () => {
    const output = 'garbage\naaa\trefs/tags/2025.1.0\n'

    gitReturns(output)

    await expect(listRemoteTags()).resolves.toEqual([
      { name: '2025.1.0', commit: 'aaa' }
    ])
  })

  it('keeps every tag when several are listed', async () => {
    const output = [
      'aaa\trefs/tags/2025.1.0',
      'tagobj\trefs/tags/2025.2.0',
      'bbb\trefs/tags/2025.2.0^{}',
      'ccc\trefs/tags/v2025.2.1'
    ].join('\n')

    gitReturns(output)

    await expect(listRemoteTags()).resolves.toEqual([
      { name: '2025.1.0', commit: 'aaa' },
      { name: '2025.2.0', commit: 'bbb' },
      { name: 'v2025.2.1', commit: 'ccc' }
    ])
  })

  it('returns nothing for empty output', async () => {
    gitReturns('')

    await expect(listRemoteTags()).resolves.toEqual([])
  })
})

describe('retrieveHeadCommit', () => {
  it('returns the trimmed HEAD SHA', async () => {
    gitReturns('abc123\n')

    await expect(retrieveHeadCommit()).resolves.toBe('abc123')
  })

  it('fails when HEAD cannot be resolved', async () => {
    gitReturns('', 128)

    await expect(retrieveHeadCommit()).rejects.toThrow(/Could not resolve HEAD/)
  })
})

describe('createAndPushTag', () => {
  it('tags then pushes only that tag', async () => {
    gitReturns('')

    await createAndPushTag('2025.2.1')

    expect(exec.exec).toHaveBeenNthCalledWith(
      1,
      'git',
      ['tag', '2025.2.1'],
      expect.any(Object)
    )
    expect(exec.exec).toHaveBeenNthCalledWith(
      2,
      'git',
      ['push', 'origin', 'refs/tags/2025.2.1'],
      expect.any(Object)
    )
  })

  it('does not push when tagging fails', async () => {
    gitReturns('', 128)

    await expect(createAndPushTag('2025.2.1')).rejects.toThrow(
      'Could not create the git tag 2025.2.1.'
    )
    expect(exec.exec).toHaveBeenCalledTimes(1)
  })

  it('mentions permissions when the push fails', async () => {
    exec.exec.mockResolvedValueOnce(0).mockResolvedValueOnce(1)

    await expect(createAndPushTag('2025.2.1')).rejects.toThrow(
      /contents: write/
    )
  })
})
