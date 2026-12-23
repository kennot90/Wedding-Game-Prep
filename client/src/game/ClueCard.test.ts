import { describe, expect, it } from 'vitest'
import { clueMediaUrl, phonePhotoUrl } from './ClueCard'

describe('clue media url', () => {
  it('serves a bare quiz file name from the gated media route', () => {
    expect(clueMediaUrl('first meet.jpg')).toBe('/media/quiz/first%20meet.jpg')
  })

  it('leaves a full path or URL alone', () => {
    expect(clueMediaUrl('/media/quiz/a.jpg')).toBe('/media/quiz/a.jpg')
    expect(clueMediaUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg')
  })
})

describe('phone photo url', () => {
  it('asks the server for the smaller phone copy of a quiz photo', () => {
    expect(phonePhotoUrl('/media/quiz/a.webp')).toBe('/media/quiz/a.webp?size=phone')
    expect(phonePhotoUrl('first meet.jpg')).toBe('/media/quiz/first%20meet.jpg?size=phone')
  })

  it('leaves photos from elsewhere alone', () => {
    expect(phonePhotoUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg')
  })
})
