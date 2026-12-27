import { describe, expect, it } from 'vitest'
import { DEFAULT_CONTENT, cleanContent, safeUrl, youtubeId } from './content'

describe('site içeriği', () => {
  it('varsayılan içerik temizlendikten sonra aynı kalır', () => {
    expect(cleanContent(DEFAULT_CONTENT)).toEqual(DEFAULT_CONTENT)
  })
  it('tehlikeli adresleri boşaltır', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('')
    expect(safeUrl('//kotu.site/x')).toBe('')
    expect(safeUrl('http://duz.site')).toBe('')
    expect(safeUrl('/media/u/abc')).toBe('/media/u/abc')
    expect(safeUrl('https://youtu.be/dQw4w9WgXcQ')).toBe('https://youtu.be/dQw4w9WgXcQ')
  })
  it('boş veya bozuk gövdeden geçerli içerik üretir', () => {
    const c = cleanContent({ banners: 'x', shots: [{ caption: 'görselsiz' }], videos: [{ url: 'javascript:1' }] })
    expect(c.brand).toBe(DEFAULT_CONTENT.brand)
    expect(c.banners).toEqual([])
    expect(c.shots).toEqual([])
    expect(c.videos).toEqual([])
  })
  it('YouTube kimliğini bulur', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youtubeId('/media/okey.mp4')).toBeNull()
  })
})
