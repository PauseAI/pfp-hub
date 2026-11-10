import { execFileSync } from 'node:child_process'
import { PrismaClient } from '@/generated/prisma/client'
import { testDatabaseUrl } from './database'

/** Once per run: an empty schema, built by the migrations as production's is. */
export default async function globalSetup() {
  const url = testDatabaseUrl()
  const prisma = new PrismaClient({ datasourceUrl: url })
  try {
    await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS public CASCADE')
    await prisma.$executeRawUnsafe('CREATE SCHEMA public')
  } catch (error) {
    throw new Error(`No test database at ${url}: run \`docker compose up -d\` first.`, {
      cause: error,
    })
  } finally {
    await prisma.$disconnect()
  }
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  })
}
