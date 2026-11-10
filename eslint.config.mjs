import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

// Spec 21: the browser never reaches the database, and neither do pages, server actions or
// route handlers. Only the data-access module (data/) holds the Prisma client; everything
// else calls its functions, which take the signed-in person and apply the access rules.
const prismaClient = {
  group: [
    '@/data/prisma',
    '**/data/prisma',
    '@prisma/client',
    '@prisma/client/*',
    '@/generated/prisma/client',
    '**/generated/prisma/client',
  ],
  message:
    'Only the data-access module (data/) queries the database: call or add a function there (CLAUDE.md, rule 2).',
  // Types of rows and enums may be named anywhere; the client itself may not.
  allowTypeImports: true,
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      'object-shorthand': 'error',
      eqeqeq: ['error', 'always'],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx,mts}'],
    // lib/auth.ts hands the client to Better Auth, whose tables live in the same database;
    // scripts and tests set up and inspect data outside any signed-in request.
    ignores: ['data/**', 'lib/auth.ts', 'scripts/**', 'test/**', '**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: [prismaClient] }],
    },
  },
  globalIgnores(['.next/**', 'next-env.d.ts', 'generated/**', 'supabase/**']),
])

export default eslintConfig
