import { afterEach, describe, expect, it } from 'vitest'
import { en } from './en'
import { ru } from './ru'
import { uk } from './uk'
import { deviceLocale, translate, translatePlural } from './index'

function setDevice(languages: string[]) {
  Object.defineProperty(navigator, 'languages', { value: languages, configurable: true })
  Object.defineProperty(navigator, 'language', { value: languages[0], configurable: true })
}

afterEach(() => setDevice(['en-US']))

describe('dictionaries', () => {
  it('keep every placeholder of the English text', () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      // plural forms may drop {count} where the language says "one" in words; the others must match
      if (key.includes('.one')) continue
      expect(placeholders(ru[key]), `ru ${key}`).toEqual(placeholders(en[key]))
      expect(placeholders(uk[key]), `uk ${key}`).toEqual(placeholders(en[key]))
    }
  })
})

describe('translate', () => {
  it('fills parameters', () => {
    expect(translate('en', 'share.title', { name: 'Spain' })).toBe('Share "Spain"')
  })

  it('falls back to English for a missing entry', () => {
    const original = ru['common.cancel']
    // @ts-expect-error simulate a missing entry at runtime
    delete ru['common.cancel']
    expect(translate('ru', 'common.cancel')).toBe('Cancel')
    ru['common.cancel'] = original
  })
})

describe('translatePlural', () => {
  it('picks the English form', () => {
    expect(translatePlural('en', 'projects.pins', 1)).toBe('1 pin')
    expect(translatePlural('en', 'projects.pins', 3)).toBe('3 pins')
  })

  it('picks the Russian and Ukrainian forms', () => {
    expect(translatePlural('ru', 'projects.pins', 1)).toBe('1 пин')
    expect(translatePlural('ru', 'projects.pins', 2)).toBe('2 пина')
    expect(translatePlural('ru', 'projects.pins', 5)).toBe('5 пинов')
    expect(translatePlural('uk', 'projects.pins', 21)).toBe('21 пін')
    expect(translatePlural('uk', 'projects.pins', 3)).toBe('3 піни')
    expect(translatePlural('uk', 'projects.pins', 11)).toBe('11 пінів')
  })
})

describe('deviceLocale', () => {
  it('picks the first supported language', () => {
    setDevice(['de-DE', 'uk-UA', 'ru'])
    expect(deviceLocale()).toBe('uk')
  })

  it('falls back to English', () => {
    setDevice(['de-DE'])
    expect(deviceLocale()).toBe('en')
  })
})
