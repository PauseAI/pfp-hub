/**
 * The database the tests run against and empty. Refuses anything not named `…_test`, so that
 * a wrong variable can never point the tests at real data.
 */
export function testDatabaseUrl(): string {
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5443/pfp_hub_test'
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must name a database ending in _test')
  }
  return url
}
