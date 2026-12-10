import { pictureType } from './pictures'

// Files in messages (rule 70; data/files.ts; the vault's item "let people send files in the
// hub's messages", whose Spec is "Files N"): what the server, the browser's box
// (components/messages/attach.tsx) and a page share of them. Nothing here imports a `node:`
// module.

/** Files 2: the most bytes a file has, 25 MB (Gmail's limit). */
export const FILE_MAX = 25 * 1024 * 1024

/** Files 1: how many files one message holds at most. */
export const FILES_PER_MESSAGE = 10

/** Files 3: how many bytes whoever is no admin uploads in 24 hours (data/files.ts). */
export const BYTES_PER_DAY = 250 * 1024 * 1024

/** A file's id: 16 random bytes in base64url. */
export const FILE_ID = /^[A-Za-z0-9_-]{22}$/

/** The address of the file `id` (app/api/files/[id]/route.ts). */
export function filePath(id: string): string {
  return `/api/files/${id}`
}

/**
 * Files 4: what nobody sends, by its last extension: programs and scripts, as Gmail blocks
 * them (https://support.google.com/mail/answer/6590).
 */
const BLOCKED = new Set(
  (
    'ade adp apk appx appxbundle bat cab chm cmd com cpl diagcab diagcfg diagpack dll dmg ex ex_ ' +
    'exe hta img ins iso isp jar jnlp js jse lib lnk mde mjs msc msi msix msixbundle msp mst nsh ' +
    'pif ps1 scr sct shb sys vb vbe vbs vhd vxd wsc wsf wsh xll'
  ).split(' '),
)

/**
 * Files 4: whether a file of this name is a program or a script. Its extension is what follows
 * its last dot, without the dots and spaces that Windows drops from a name's end.
 */
export function isBlocked(name: string): boolean {
  let end = name.length
  while (end > 0 && /[.\s]/.test(name[end - 1])) end -= 1
  const dot = name.lastIndexOf('.', end - 1)
  return dot >= 0 && BLOCKED.has(name.slice(dot + 1, end).toLowerCase())
}

/** What a picture is as the hub serves it in a message: one the message shows. */
export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'

/**
 * Files 4: what a file is by its first bytes, of those a message shows as a picture: a JPEG, a
 * PNG, a WebP (lib/pictures.ts) or a GIF. Null for anything else, an SVG among it, which
 * downloads.
 */
export function imageType(bytes: Uint8Array): ImageType | null {
  const gif = [0x47, 0x49, 0x46, 0x38].every((value, index) => bytes[index] === value)
  return gif && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61
    ? 'image/gif'
    : pictureType(bytes)
}

/** A file's size as its card says it: "820 KB", "2.4 MB". */
export function sizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  const megabytes = bytes / (1024 * 1024)
  return `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB`
}

/** The most room a picture takes in a message, in CSS pixels. */
const SHOWN_AT_MOST = { width: 320, height: 240 }

/**
 * The size a message shows a picture of `width` by `height` pixels at: whole, made smaller to
 * fit `SHOWN_AT_MOST`, never larger than it is.
 */
export function shownSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, SHOWN_AT_MOST.width / width, SHOWN_AT_MOST.height / height)
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** The files of a message as a list's line says them, where it has no text: "📎 flyer.pdf, map.png". */
export function filesLine(names: string[]): string {
  return names.length > 0 ? `📎 ${names.join(', ')}` : ''
}
