import { afterEach, describe, expect, it, vi } from 'vitest'
import { lastProject, rememberLastProject } from './lastProject'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('lastProject', () => {
  it('remembers the last open project', () => {
    expect(lastProject()).toBeNull()
    rememberLastProject('a')
    expect(lastProject()).toBe('a')
  })

  it('works without storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => rememberLastProject('a')).not.toThrow()
    expect(lastProject()).toBeNull()
  })
})
