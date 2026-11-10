import { prisma } from './prisma'

/** Throws unless the database answers. */
export async function pingDatabase(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`
}
