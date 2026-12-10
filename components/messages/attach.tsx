'use client'

import { useRef, useState } from 'react'
import { FILE_MAX, FILES_PER_MESSAGE, isBlocked, sizeLabel } from '@/lib/files'
import { Icon } from '../icon'

// The files of a message's box (rule 70; the vault's item "let people send files in the hub's
// messages", Files 1 to 5), which need scripts: "Attach a file" under the box's "+", a drop on
// the box and a paste into it each add some, up to `FILES_PER_MESSAGE`. Each uploads as soon as
// it is added (app/api/files/route.ts) and waits in the box as a card with its name, its size or
// how far it is uploaded, and an ×, until the message is sent with it (`file`, each by its id).
// A photo, a JPEG or a HEIC, is written anew before, at most `LONGEST` px on its long side: that
// strips what its file says besides its pixels, where it was taken among it, as "Add a picture"
// does (components/picture-button.tsx); one the browser cannot read (a HEIC in most browsers but
// Safari) is not added, so that none goes with where it was taken. Of any other picture the box sends
// its size in pixels, which only lays it out in the message. A file larger than `FILE_MAX`, a
// program or a script is not added, and the box says so.

/** A file in the box: uploading (`id` none, `done` how far), or uploaded. */
export type Attached = { key: string; name: string; size: number; id: string | null; done: number }

/** Why a file was not added: what the hub answered (app/api/files/route.ts), or the box found. */
type Refused = 'large' | 'kind' | 'day' | 'many' | 'unread' | 'failed'

const NOTICE: Record<Refused, (name: string) => string> = {
  large: (name) => `Not attached: ${name} is larger than ${sizeLabel(FILE_MAX)}.`,
  kind: (name) => `Not attached: ${name} is a program or a script.`,
  day: () => 'Not attached: too much uploaded today. Try again tomorrow.',
  many: () => `Not attached: ${FILES_PER_MESSAGE} files to a message at most.`,
  unread: (name) => `Not attached: this browser can’t open ${name}. Save it as a JPEG first.`,
  failed: (name) => `Not attached: ${name} couldn’t be uploaded. Try again.`,
}

/** Files 5: the longest side of a photo as it is uploaded. */
const LONGEST = 2560

/** A photo, as far as its file says: a JPEG or a HEIC, which the box writes anew. */
const isPhoto = (file: File) =>
  /^image\/(jpeg|heic|heif)$/.test(file.type) || /\.(jpe?g|heic|heif)$/i.test(file.name)

/**
 * A photo written anew as a JPEG, at most `LONGEST` px on its long side and upright as its file
 * says (`createImageBitmap` turns it), with nothing of its file but its pixels; or of any other
 * picture its size in pixels (`blob` none). Null where the browser cannot read it: a HEIC in a
 * browser that reads none, an SVG, any file that is no picture.
 */
async function readPicture(
  file: File,
  photo: boolean,
): Promise<{ blob: Blob | null; width: number; height: number } | null> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return null
  }
  if (!photo) {
    const { width, height } = bitmap
    bitmap.close()
    return { blob: null, width, height }
  }
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) return null
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.9),
  )
  return blob && { blob, width: canvas.width, height: canvas.height }
}

/** What the hub answered an upload: the file, or why it was not stored. */
type Answer = { id: string; name: string; size: number } | { refused: string }

/**
 * Uploads `body` as `name`, saying how far it is (`progress`, from 0 to 1); `held` keeps the
 * request, so that its × can stop it.
 */
function upload(
  body: Blob,
  name: string,
  pixels: { width: number; height: number } | null,
  progress: (done: number) => void,
  held: (request: XMLHttpRequest) => void,
): Promise<Answer> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest()
    request.open('POST', '/api/files')
    request.setRequestHeader('Content-Type', 'application/octet-stream')
    request.setRequestHeader('X-File-Name', encodeURIComponent(name))
    if (pixels) {
      request.setRequestHeader('X-File-Width', String(pixels.width))
      request.setRequestHeader('X-File-Height', String(pixels.height))
    }
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(event.loaded / event.total)
    }
    request.onload = () => {
      try {
        resolve(JSON.parse(request.responseText) as Answer)
      } catch {
        resolve({ refused: 'failed' })
      }
    }
    request.onerror = () => resolve({ refused: 'failed' })
    request.onabort = () => resolve({ refused: 'stopped' })
    held(request)
    request.send(body)
  })
}

/**
 * The box's files: what it holds (`files`), what it said last of one it did not add
 * (`notice`), and what adds (`add`), takes away (`drop`), empties (`clear`) and puts back
 * (`restore`) its files. `busy` while one is uploading, when the box sends nothing. They upload
 * one after the other, in the order they were added, which is the order the message shows.
 */
export function useAttachments() {
  const [files, setFiles] = useState<Attached[]>([])
  const [notice, setNotice] = useState<string | null>(null)
  const requests = useRef(new Map<string, XMLHttpRequest>())
  const queue = useRef(Promise.resolve())
  const dropped = useRef(new Set<string>())
  const held = useRef(0)
  // How many it holds, also of those added in this very moment, which the state has not yet.
  const count = useRef(0)

  const change = (key: string, to: Partial<Attached> | null) =>
    setFiles((now) =>
      to === null
        ? now.filter((file) => file.key !== key)
        : now.map((file) => (file.key === key ? { ...file, ...to } : file)),
    )

  const refuse = (key: string, why: string) => {
    count.current -= 1
    change(key, null)
    setNotice(why)
  }

  const send = async (key: string, file: File) => {
    if (dropped.current.has(key)) return
    const photo = isPhoto(file)
    const picture = file.type.startsWith('image/') || photo ? await readPicture(file, photo) : null
    if (photo && !picture) return refuse(key, NOTICE.unread(file.name))
    const body = picture?.blob ?? file
    const name = picture?.blob ? file.name.replace(/\.(heic|heif)$/i, '.jpg') : file.name
    if (dropped.current.has(key)) return
    if (body.size > FILE_MAX) return refuse(key, NOTICE.large(name))
    change(key, { name, size: body.size })
    const answer = await upload(
      body,
      name,
      picture && { width: picture.width, height: picture.height },
      (done) => change(key, { done }),
      (request) => requests.current.set(key, request),
    )
    requests.current.delete(key)
    if (dropped.current.has(key)) return
    if ('id' in answer) return change(key, { id: answer.id, name: answer.name, done: 1 })
    const why = answer.refused in NOTICE ? (answer.refused as Refused) : 'failed'
    refuse(key, NOTICE[why](name))
  }

  return {
    files,
    notice,
    busy: files.some(({ id }) => id === null),
    add(picked: FileList | File[]) {
      setNotice(null)
      for (const file of [...picked]) {
        if (isBlocked(file.name)) {
          setNotice(NOTICE.kind(file.name))
          continue
        }
        // A photo is smaller once it is written anew.
        if (file.size > FILE_MAX && !isPhoto(file)) {
          setNotice(NOTICE.large(file.name))
          continue
        }
        if (count.current >= FILES_PER_MESSAGE) {
          setNotice(NOTICE.many(file.name))
          break
        }
        count.current += 1
        const key = `file-${(held.current += 1)}`
        setFiles((now) => [...now, { key, name: file.name, size: file.size, id: null, done: 0 }])
        queue.current = queue.current
          .then(() => send(key, file))
          .catch(() => refuse(key, NOTICE.failed(file.name)))
      }
    },
    drop(key: string) {
      if (dropped.current.has(key)) return
      dropped.current.add(key)
      requests.current.get(key)?.abort()
      requests.current.delete(key)
      count.current -= 1
      change(key, null)
    },
    clear() {
      count.current = 0
      setFiles([])
      setNotice(null)
    },
    restore(sent: Attached[]) {
      count.current = sent.length
      setFiles(sent)
    },
  }
}

/** The box's files as cards above its text, each with its name, its size or how far it is, and ×. */
export function Attachments({ files, drop }: { files: Attached[]; drop: (key: string) => void }) {
  if (files.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5 px-1 pt-0.5 pb-1.5" data-testid="attachments">
      {files.map((file) => (
        <span
          key={file.key}
          className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-tag border border-line bg-paper-2 py-1 pr-1 pl-2 text-[14px] font-semibold"
          data-testid="attachment"
          data-uploaded={file.id !== null}
        >
          <Icon name="file" className="flex-none text-blue" />
          <span className="truncate">{file.name}</span>
          <span className="flex-none font-normal text-muted">
            {file.id ? sizeLabel(file.size) : `${Math.round(file.done * 100)}%`}
          </span>
          {file.id && <input type="hidden" name="file" value={file.id} />}
          <button
            type="button"
            onClick={() => drop(file.key)}
            className="grid size-6 flex-none cursor-pointer place-items-center rounded-full text-muted hover:bg-paper hover:text-ink"
            aria-label={`Remove ${file.name}`}
            data-testid="remove-attachment"
          >
            <Icon name="close" />
          </button>
        </span>
      ))}
    </div>
  )
}
