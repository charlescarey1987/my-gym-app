import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getRoute, navigate } from './router.ts'

// The router reads and writes the page address, so we give it a stand-in.
let fakeLocation: { hash: string }

beforeEach(() => {
  fakeLocation = { hash: '' }
  vi.stubGlobal('location', fakeLocation)
})

describe('getRoute', () => {
  it('defaults to home when there is no address, or an unknown one', () => {
    expect(getRoute()).toEqual({ route: 'home', param: null })
    fakeLocation.hash = '#nonsense'
    expect(getRoute()).toEqual({ route: 'home', param: null })
  })

  it('knows each tab, and the log screen', () => {
    for (const route of ['home', 'log', 'exercises', 'templates', 'progress', 'stopwatch']) {
      fakeLocation.hash = `#${route}`
      expect(getRoute()).toEqual({ route, param: null })
    }
  })

  it('sends the old History address to Progress', () => {
    fakeLocation.hash = '#history'
    expect(getRoute()).toEqual({ route: 'progress', param: null })
  })

  it('sends the old address for viewing another profile to Home', () => {
    fakeLocation.hash = '#view/abc'
    expect(getRoute()).toEqual({ route: 'home', param: null })
  })

  it('knows the settings screen, which is not a tab', () => {
    fakeLocation.hash = '#settings'
    expect(getRoute()).toEqual({ route: 'settings', param: null })
  })

  it('knows the administrator screen, which is not a tab', () => {
    fakeLocation.hash = '#admin'
    expect(getRoute()).toEqual({ route: 'admin', param: null })
  })

  it('knows the exercise settings screen and its id', () => {
    fakeLocation.hash = '#exercise-settings/abc'
    expect(getRoute()).toEqual({ route: 'exercise-settings', param: 'abc' })
  })

  it('reads the id after a slash on a workout address', () => {
    fakeLocation.hash = '#workout/abc-123'
    expect(getRoute()).toEqual({ route: 'workout', param: 'abc-123' })
  })

  it('decodes special characters in the id', () => {
    fakeLocation.hash = '#workout/a%2Fb'
    expect(getRoute()).toEqual({ route: 'workout', param: 'a/b' })
  })

  it('treats a damaged id as no id instead of crashing', () => {
    fakeLocation.hash = '#workout/%E0%A4%A'
    expect(getRoute()).toEqual({ route: 'workout', param: null })
  })

  it('does not let an unknown screen name through just because it has an id', () => {
    fakeLocation.hash = '#secret/123'
    expect(getRoute()).toEqual({ route: 'home', param: null })
  })
})

describe('navigate', () => {
  it('sets the address for a tab', () => {
    navigate('progress')
    expect(fakeLocation.hash).toBe('progress')
  })

  it('adds an encoded id when given one, and it reads back the same', () => {
    navigate('workout', 'a/b c')
    expect(fakeLocation.hash).toBe('workout/a%2Fb%20c')
    fakeLocation.hash = '#' + fakeLocation.hash
    expect(getRoute()).toEqual({ route: 'workout', param: 'a/b c' })
  })
})
