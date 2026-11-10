import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

// Spec 21: pages, server actions and route handlers never query Prisma directly. The rule is
// in eslint.config.mjs; this keeps it from being switched off unnoticed.

const eslint = new ESLint()

async function lint(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages.map((message) => message.ruleId ?? message.message)
}

const restricted = '@typescript-eslint/no-restricted-imports'

describe('the lint rule that keeps the database behind data/', () => {
  it.each([
    ['a page', 'app/example/page.tsx', "import { prisma } from '@/data/prisma'"],
    ['a server action', 'app/example/actions.ts', "import { prisma } from '../../data/prisma'"],
    [
      'a route handler',
      'app/api/example/route.ts',
      "import { PrismaClient } from '@/generated/prisma/client'",
    ],
    ['a component', 'components/example.tsx', "import { PrismaClient } from '@prisma/client'"],
    ['a library module', 'lib/example.ts', "import { prisma } from '@/data/prisma'"],
  ])('refuses the client in %s', async (_what, file, statement) => {
    expect(
      await lint(file, `${statement}\nexport const used = [prisma, PrismaClient]\n`),
    ).toContain(restricted)
  })

  it.each([
    ['the data-access module', 'data/example.ts', "import { prisma } from './prisma'"],
    ['Better Auth’s setup', 'lib/auth.ts', "import { prisma } from '@/data/prisma'"],
    ['a script', 'scripts/example.ts', "import { prisma } from '@/data/prisma'"],
    ['a test', 'lib/example.test.ts', "import { prisma } from '@/data/prisma'"],
  ])('allows it in %s', async (_what, file, statement) => {
    expect(await lint(file, `${statement}\nexport const used = prisma\n`)).not.toContain(restricted)
  })

  it('allows the types of rows anywhere', async () => {
    const code = "import type { User } from '@/generated/prisma/client'\nexport type Row = User\n"
    expect(await lint('app/example/page.tsx', code)).not.toContain(restricted)
  })

  it('allows calling the data-access module', async () => {
    const code = "import { listGroups } from '@/data/groups'\nexport const read = listGroups\n"
    expect(await lint('app/example/page.tsx', code)).toEqual([])
  })
})
