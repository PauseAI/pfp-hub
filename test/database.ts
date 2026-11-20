import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

/**
 * The database the tests run against and empty: `TEST_DATABASE_URL` of the environment, else
 * of `.env` (a worktree beside another has ports of its own there: README, Run it locally),
 * else docker compose's `db-test`. Refuses anything not named `…_test`, so that a wrong
 * variable can never point the tests at real data.
 */
export function testDatabaseUrl(): string {
  const ofFile = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')).TEST_DATABASE_URL : ''
  const url =
    process.env.TEST_DATABASE_URL ||
    ofFile ||
    'postgresql://postgres:postgres@localhost:5443/pfp_hub_test'
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must name a database ending in _test')
  }
  return url
}
