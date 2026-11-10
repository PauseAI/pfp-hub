// `npm run generate-zip-centroids`: rewrites lib/zip-centroids.json from the Census Bureau's
// gazetteer of ZIP code tabulation areas: for each, the latitude and longitude of its
// internal point, rounded to three decimals (about 100 yards). lib/zip.ts measures distances
// with it (Spec 9). Needs `unzip`. Rerun only when the Census publishes new areas.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SOURCE =
  'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_zcta_national.zip'

async function main() {
  const dir = mkdtempSync(join(tmpdir(), 'zcta-'))
  try {
    const archive = join(dir, 'gazetteer.zip')
    writeFileSync(archive, Buffer.from(await (await fetch(SOURCE)).arrayBuffer()))
    const text = execFileSync('unzip', ['-p', archive], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })

    const [header, ...lines] = text.trim().split('\n')
    const columns = header.split('|').map((name) => name.trim())
    const [zipAt, latAt, lonAt] = ['GEOID', 'INTPTLAT', 'INTPTLONG'].map((name) =>
      columns.indexOf(name),
    )
    if (zipAt < 0 || latAt < 0 || lonAt < 0) throw new Error(`Unexpected columns: ${header}`)

    const round = (value: string) => Math.round(Number(value) * 1000) / 1000
    const centroids: Record<string, [number, number]> = {}
    for (const line of lines) {
      const cells = line.split('|')
      centroids[cells[zipAt].trim()] = [round(cells[latAt]), round(cells[lonAt])]
    }

    writeFileSync('lib/zip-centroids.json', JSON.stringify(centroids) + '\n')
    console.log(`${Object.keys(centroids).length} ZIP code areas`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

main()
