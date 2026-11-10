import { PrismaClient } from '@/generated/prisma/client'

// One client per process, whichever bundle asks first: Next builds the proxy and the app
// separately, and the dev server reloads modules.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

/** The database. Only this folder and lib/auth.ts import it (eslint.config.mjs enforces that). */
export const prisma = (globalForPrisma.prisma ??= new PrismaClient())
