import { describe, expect, it } from 'vitest'
import { filesLine, imageType, isBlocked, shownSize, sizeLabel } from './files'

const bytes = (text: string) => new TextEncoder().encode(text)

describe('files in messages (rule 70)', () => {
  it('blocks a program or a script by its last extension, as Windows reads it', () => {
    for (const name of ['setup.exe', 'SETUP.EXE', 'run.js', 'a.pdf.exe', 'tool.exe. . ', 'x.ps1']) {
      expect(isBlocked(name), name).toBe(true)
    }
    for (const name of [
      'plan.pdf',
      'exe',
      'exe.pdf',
      'a.exe.pdf',
      'notes',
      '...',
      '',
      'photo.jpeg',
    ]) {
      expect(isBlocked(name), name).toBe(false)
    }
    // Some 10,000 dots and spaces cost no more than their number.
    expect(isBlocked(`a.exe${'. '.repeat(5_000)}`)).toBe(true)
  })

  it('shows a JPEG, a PNG, a WebP and a GIF as a picture, and nothing else', () => {
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg')
    expect(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      'image/png',
    )
    expect(imageType(bytes('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp')
    expect(imageType(bytes('GIF89a'))).toBe('image/gif')
    expect(imageType(bytes('GIF87a'))).toBe('image/gif')
    for (const text of ['GIF88a', '<svg onload="alert(1)"/>', '%PDF-1.7', '']) {
      expect(imageType(bytes(text)), text).toBeNull()
    }
  })

  it('says a size in KB below a megabyte, and in MB above', () => {
    expect([1, 2_000, 839_680, 2_516_582, 26_214_400].map(sizeLabel)).toEqual([
      '1 KB',
      '2 KB',
      '820 KB',
      '2.4 MB',
      '25 MB',
    ])
  })

  it('shows a picture whole within 320 by 240, never larger than it is', () => {
    expect(shownSize(4000, 3000)).toEqual({ width: 320, height: 240 })
    expect(shownSize(1000, 4000)).toEqual({ width: 60, height: 240 })
    expect(shownSize(100, 50)).toEqual({ width: 100, height: 50 })
    expect(shownSize(100_000, 1)).toEqual({ width: 320, height: 1 })
  })

  it('says the files of a message without text by their names', () => {
    expect(filesLine(['flyer.pdf', 'map.png'])).toBe('📎 flyer.pdf, map.png')
    expect(filesLine([])).toBe('')
  })
})
