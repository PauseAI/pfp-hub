// `npm run new-migration <name>`: writes prisma/migrations/<timestamp>_<name>/migration.sql,
// the SQL that takes the local database (brought to the latest migration first) to
// prisma/schema.prisma. Review the file, then `npm run migrate`. `prisma migrate dev` is not
// used: it refuses to run without a terminal.
import './load-env'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const name = process.argv[2]
if (!name || !/^[a-z0-9_]+$/.test(name)) {
  console.error('Usage: npm run new-migration <name_in_snake_case>')
  process.exit(1)
}
const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set (cp .env.example .env)')
  process.exit(1)
}

execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'inherit' })
const sql = execFileSync(
  'npx',
  [
    'prisma',
    'migrate',
    'diff',
    '--from-url',
    url,
    '--to-schema-datamodel',
    'prisma/schema.prisma',
    '--script',
  ],
  { encoding: 'utf8' },
)
if (sql.includes('This is an empty migration')) {
  console.error('The database already matches prisma/schema.prisma: nothing to migrate.')
  process.exit(1)
}

const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
const dir = join('prisma', 'migrations', `${timestamp}_${name}`)
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'migration.sql'), sql)
console.log(`Created ${dir}/migration.sql: review it, then run npm run migrate`)
