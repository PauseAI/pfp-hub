import { beforeEach } from 'vitest'
import { testDatabaseUrl } from './database'
import { SIGNING_SECRET } from './netlify'

// Runs in every test file before its imports: the code under test reads these on first use.
process.env.DATABASE_URL = testDatabaseUrl()
process.env.BETTER_AUTH_URL = 'https://hub.test'
process.env.BETTER_AUTH_SECRET = 'a-secret-for-the-tests-and-nothing-else'
process.env.JOIN_SIGNING_SECRET = SIGNING_SECRET
delete process.env.RESEND_API_KEY

const { prisma } = await import('@/data/prisma')
const { setEmailTransport } = await import('@/lib/email')
const { resetRateLimits } = await import('@/lib/rate-limit')
const { setFileStore } = await import('@/lib/file-store')
const { outbox } = await import('./outbox')
const { memoryStore } = await import('./file-store')

// Emails land in `outbox` instead of going out.
setEmailTransport({
  async send(email) {
    outbox.push(email)
  },
})

beforeEach(async () => {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  const names = tables.map(({ tablename }) => `"${tablename}"`).join(', ')
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${names} CASCADE`)
  resetRateLimits()
  outbox.length = 0
  // The files' bytes in memory, empty for each test (lib/file-store.ts).
  setFileStore(memoryStore())
})
