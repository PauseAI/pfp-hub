import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroup, createMembership, createPerson, secondsAgo } from '@/test/factories'
import { memoryStore } from '@/test/file-store'
import { setFileStore, type FileStore } from '@/lib/file-store'
import { BYTES_PER_DAY, FILE_MAX } from '@/lib/files'
import { deletePersonRow } from './deletion'
import { addFile, dropStored, getFile, sweepFiles, UPLOADS_PER_DAY } from './files'
import { deleteMessage, getChannel, sendDm, sendMessage } from './messages'
import type { Person } from './people'
import { prisma } from './prisma'

// Rule 70 (data/rules.ts; the vault's item "let people send files in the hub's messages", Files 1
// to 7), on a local group with its lead and two members, an admin who is in none of it, and a
// stranger, who is in the hub and in nothing.

const PDF = new TextEncoder().encode('%PDF-1.7 a plan')
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])
const DAY_MS = 24 * 60 * 60 * 1000
const dayAgo = () => new Date(Date.now() - DAY_MS - 60_000)

let store: ReturnType<typeof memoryStore>
let admin: Person, lead: Person, member: Person, other: Person, stranger: Person
let team: { id: string }

/** The person's upload of `bytes` as `name`, which the test expects to be stored. */
async function uploaded(
  person: Person,
  name: string,
  bytes = PDF,
  width?: number,
  height?: number,
) {
  const file = await addFile(person, { name, bytes, width, height })
  if (!file || typeof file === 'string') throw new Error(`${name} was refused: ${file}`)
  return file
}

/** The bytes of the file as the person opens it, or null. */
async function opened(person: Person, id: string): Promise<Uint8Array | null> {
  const file = await getFile(person, id)
  return file && new Uint8Array(await new Response(file.body).arrayBuffer())
}

/** The messages of the team's channel that have files, as the lead sees them. */
async function withFiles() {
  const channel = await getChannel(lead, team.id)
  return channel?.messages.filter(({ files }) => files.length > 0) ?? []
}

beforeEach(async () => {
  store = memoryStore()
  setFileStore(store)
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  lead = await createPerson({ name: 'Lead' })
  member = await createPerson({ name: 'Member' })
  other = await createPerson({ name: 'Other' })
  stranger = await createPerson({ name: 'Stranger' })
  team = await createGroup({
    kind: 'local_group',
    byApplication: false,
    name: 'Asheville',
    slug: 'asheville',
    leadId: lead.id,
  })
  for (const person of [lead, member, other]) {
    await createMembership(person.id, team.id, 'member', null, secondsAgo(3600))
  }
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('rule 70: files in messages', () => {
  it('stores a file of whoever has messaging, which only they open until it is sent', async () => {
    const file = await uploaded(member, 'Plan.pdf')
    expect(file).toEqual({
      id: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/),
      name: 'Plan.pdf',
      size: PDF.length,
      image: false,
    })
    expect(await opened(member, file.id)).toEqual(PDF)
    for (const person of [lead, other, admin, stranger]) {
      expect(await opened(person, file.id)).toBeNull()
    }
    // The same bytes again are a file of their own.
    expect((await uploaded(member, 'Plan.pdf')).id).not.toBe(file.id)
  })

  it('opens a file sent in a channel for whoever reads the channel, as long as they do', async () => {
    const file = await uploaded(member, 'Plan.pdf')
    expect(await sendMessage(member, team.id, 'The plan', undefined, { files: [file.id] })).toBe(
      'sent',
    )
    for (const person of [member, lead, other, admin]) {
      expect(await opened(person, file.id)).toEqual(PDF)
    }
    expect(await opened(stranger, file.id)).toBeNull()
    await prisma.membership.deleteMany({ where: { userId: other.id } })
    expect(await opened(other, file.id)).toBeNull()
  })

  it('opens a file sent in a DM for its two people alone', async () => {
    const file = await uploaded(member, 'Plan.pdf')
    expect(await sendDm(member, lead.id, '', undefined, {}, [file.id])).toBe('sent')
    for (const person of [member, lead]) expect(await opened(person, file.id)).toEqual(PDF)
    for (const person of [other, admin, stranger]) {
      expect(await opened(person, file.id)).toBeNull()
    }
  })

  it('sends a message of files alone, in the order they were uploaded, and none whose files are gone', async () => {
    const plan = await uploaded(member, 'Plan.pdf')
    const photo = await uploaded(member, 'Photo.png', PNG, 1200, 800)
    const unsized = await uploaded(member, 'Other.png', PNG)
    expect([photo.image, unsized.image]).toEqual([true, false])
    for (const [place, { id }] of [plan, photo, unsized].entries()) {
      await prisma.messageFile.update({ where: { id }, data: { createdAt: secondsAgo(3 - place) } })
    }
    const files = [photo.id, plan.id, unsized.id]
    expect(await sendMessage(member, team.id, '', undefined, { files })).toBe('sent')
    const [sent] = await withFiles()
    expect(sent).toMatchObject({ text: '', byDeletedAccount: false })
    expect(sent.files).toEqual([
      { id: plan.id, name: 'Plan.pdf', size: PDF.length, image: null },
      { id: photo.id, name: 'Photo.png', size: PNG.length, image: { width: 1200, height: 800 } },
      { id: unsized.id, name: 'Other.png', size: PNG.length, image: null },
    ])
    // A file sent already, somebody else's, one that is not there: nothing is sent, not even
    // the file of theirs that was there.
    const mine = await uploaded(member, 'Mine.pdf')
    const theirs = await uploaded(lead, 'Theirs.pdf')
    for (const ids of [[plan.id], [theirs.id], ['aFileThatIsNotThere123'], [mine.id, theirs.id]]) {
      expect(await sendMessage(member, team.id, 'With it', undefined, { files: ids })).toBe('files')
    }
    expect(await prisma.message.count({ where: { text: 'With it' } })).toBe(0)
    expect(await opened(lead, mine.id)).toBeNull()
  })

  it('refuses a file of more than 25 MB, and a program or a script, storing nothing', async () => {
    expect(await addFile(member, { name: 'Big.zip', bytes: new Uint8Array(FILE_MAX + 1) })).toBe(
      'large',
    )
    for (const name of ['setup.exe', 'run.JS', 'tool.exe. ', 'install.msi', 'x.ps1']) {
      expect(await addFile(member, { name, bytes: PDF }), name).toBe('kind')
    }
    expect(await prisma.messageFile.count()).toBe(0)
    expect(store.held.size).toBe(0)
    // 25 MB itself, and a name that only looks like a program's, are files like any other.
    expect(await uploaded(member, 'Big.zip', new Uint8Array(FILE_MAX))).toMatchObject({
      size: FILE_MAX,
    })
    expect(await uploaded(member, 'exe.pdf')).toMatchObject({ name: 'exe.pdf' })
  })

  it('keeps a name as one line, without what turns it around', async () => {
    // "photo‮fdp.exe" would show as "photoexe.pdf".
    expect(await addFile(member, { name: 'photo‮fdp.exe', bytes: PDF })).toBe('kind')
    expect((await uploaded(member, 'photo‮fdp.zip')).name).toBe('photofdp.zip')
    expect((await uploaded(member, 'A\nplan.pdf')).name).toBe('A plan.pdf')
    expect((await uploaded(member, ' ‏ ')).name).toBe('file')
    expect((await uploaded(member, `${'x'.repeat(300)}.pdf`)).name).toBe('x'.repeat(200))
  })

  it(`takes 250 MB and ${UPLOADS_PER_DAY} files a day of whoever is no admin, and any of an admin`, async () => {
    // What the member uploaded earlier today counts, what they uploaded yesterday no more.
    await prisma.messageFile.createMany({
      data: [
        {
          id: 'earlierToday',
          uploaderId: member.id,
          name: 'Big.zip',
          size: BYTES_PER_DAY - PDF.length,
          ref: 'ref-earlierToday',
          createdAt: secondsAgo(60),
        },
        {
          id: 'yesterday',
          uploaderId: member.id,
          name: 'Old.zip',
          size: BYTES_PER_DAY,
          ref: 'ref-yesterday',
          createdAt: dayAgo(),
        },
        { id: 'admins', uploaderId: admin.id, name: 'Big.zip', size: BYTES_PER_DAY, ref: 'r' },
      ],
    })
    await uploaded(member, 'Plan.pdf')
    expect(await addFile(member, { name: 'Plan.pdf', bytes: PDF })).toBe('day')
    for (let n = 0; n < UPLOADS_PER_DAY; n++) await uploaded(lead, 'Plan.pdf')
    expect(await addFile(lead, { name: 'Plan.pdf', bytes: PDF })).toBe('day')
    for (let n = 0; n <= UPLOADS_PER_DAY; n++) await uploaded(admin, 'Plan.pdf')
  })

  it('deletes a file with its message, and its bytes in the store after it', async () => {
    const file = await uploaded(member, 'Plan.pdf')
    const key = crypto.randomUUID()
    await sendMessage(member, team.id, 'The plan', key, { files: [file.id] })
    expect(await deleteMessage(member, key)).toBe(true)
    expect(await opened(lead, file.id)).toBeNull()
    expect(store.held.size).toBe(1)
    expect(await dropStored()).toBe(1)
    expect(store.held.size).toBe(0)
    expect(await dropStored()).toBe(0)

    // A message with replies stays as "Message deleted" for them, without its files.
    const kept = await uploaded(member, 'Plan.pdf')
    const root = crypto.randomUUID()
    await sendMessage(member, team.id, '', root, { files: [kept.id] })
    await sendMessage(lead, team.id, 'Thanks', undefined, { thread: root })
    expect(await deleteMessage(member, root)).toBe(true)
    expect(await prisma.message.findUnique({ where: { id: root } })).toMatchObject({
      text: '',
      authorId: null,
    })
    expect(await opened(lead, kept.id)).toBeNull()
    expect(await dropStored()).toBe(1)
  })

  it('keeps what a deleted account sent, and deletes what it did not send', async () => {
    const sent = await uploaded(member, 'Plan.pdf')
    const unsent = await uploaded(member, 'Draft.pdf')
    const root = crypto.randomUUID()
    await sendMessage(member, team.id, '', root, { files: [sent.id] })
    const reply = crypto.randomUUID()
    await sendMessage(lead, team.id, 'Thanks', reply, { thread: root })
    expect(await deletePersonRow(member.id)).toBe(true)
    expect(await opened(lead, sent.id)).toEqual(PDF)
    expect(await withFiles()).toMatchObject([{ id: root, text: '', byDeletedAccount: true }])
    expect(await prisma.messageFile.count({ where: { id: unsent.id } })).toBe(0)
    expect(await dropStored()).toBe(1)
    expect([...store.held.keys()]).toEqual([sent.id])
    // A message of files alone is no "Message deleted": it stays without its reply.
    expect(await deleteMessage(lead, reply)).toBe(true)
    expect(await opened(lead, sent.id)).toEqual(PDF)

    // Deleted with all they wrote, they leave none.
    const theirs = await uploaded(other, 'Theirs.pdf')
    await sendMessage(other, team.id, 'Mine', undefined, { files: [theirs.id] })
    expect(await deletePersonRow(other.id, true)).toBe(true)
    expect(await dropStored()).toBe(1)
    expect([...store.held.keys()]).toEqual([sent.id])
  })

  it('deletes a file not sent within a day of its upload', async () => {
    const sent = await uploaded(member, 'Plan.pdf')
    const unsent = await uploaded(member, 'Draft.pdf')
    const fresh = await uploaded(member, 'New.pdf')
    await sendMessage(member, team.id, 'The plan', undefined, { files: [sent.id] })
    await prisma.messageFile.updateMany({
      where: { id: { in: [sent.id, unsent.id] } },
      data: { createdAt: dayAgo() },
    })
    expect(await sweepFiles()).toEqual({ unsent: 1, dropped: 1 })
    expect(await opened(member, unsent.id)).toBeNull()
    expect(await opened(member, fresh.id)).toEqual(PDF)
    expect(await opened(lead, sent.id)).toEqual(PDF)
  })

  it('deletes the bytes the store failed to delete the next time', async () => {
    const file = await uploaded(member, 'Plan.pdf')
    await prisma.messageFile.delete({ where: { id: file.id } })
    const failing: FileStore = {
      ...store,
      async remove() {
        throw new Error('The store is down')
      },
    }
    setFileStore(failing)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await dropStored()).toBe(0)
    setFileStore(store)
    expect(await dropStored()).toBe(1)
    expect(store.held.size).toBe(0)
  })

  it('gives nothing where files are off, nor to whoever has no messaging', async () => {
    const file = await uploaded(member, 'Plan.pdf')
    setFileStore(null)
    expect(await addFile(member, { name: 'Plan.pdf', bytes: PDF })).toBeNull()
    expect(await getFile(member, file.id)).toBeNull()
    setFileStore(store)
    vi.stubEnv('MESSAGING', 'off')
    expect(await addFile(member, { name: 'Plan.pdf', bytes: PDF })).toBeNull()
    expect(await getFile(member, file.id)).toBeNull()
    vi.unstubAllEnvs()
    for (const id of ['not-a-file', `${file.id}x`, '']) expect(await getFile(member, id)).toBeNull()
    expect(await prisma.messageFile.count()).toBe(1)
  })
})
