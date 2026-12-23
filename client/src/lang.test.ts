import { describe, expect, it } from 'vitest'
import { initialLang } from './lang'

describe('initialLang', () => {
  it('prefers ?lang=, then storage, then English', () => {
    expect(initialLang('?lang=zh', 'en')).toBe('zh')
    expect(initialLang('', 'zh')).toBe('zh')
    expect(initialLang('', null)).toBe('en')
  })

  it('ignores unknown values', () => {
    expect(initialLang('?lang=fr', 'xx')).toBe('en')
    expect(initialLang('?lang=toString', null)).toBe('en')
  })
})
