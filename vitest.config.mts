import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// `npm test`. The tests cover the access rules, `join` and sign-in against a real Postgres
// (docker compose's `db-test`): test/global-setup.ts rebuilds its schema from the migrations,
// test/setup.ts empties it before every test.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  test: {
    include: ['**/*.test.ts'],
    exclude: ['node_modules/**', '.next/**', 'generated/**', 'supabase/**'],
    globalSetup: ['./test/global-setup.ts'],
    setupFiles: ['./test/setup.ts'],
    // One database for all files, so they run one after another.
    fileParallelism: false,
  },
})
