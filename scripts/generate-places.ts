// `npm run generate-places`: rewrites lib/places.json from the Census Bureau's gazetteer of
// places (a city, town, village or CDP): for each state, each town by its name as lib/places.ts
// matches it (`townKey`), with the latitude and longitude of its internal point, rounded to
// three decimals (about 100 yards). A new local group stands at its town's point (the project
// ",create hub v2", Spec 14.8, since 2026-11-29). A name loses the Census's word for its kind
// ("Asheville city" is "Asheville": `townOf`); of two places of one name in a state, the larger
// by land stays. Needs `unzip`. Rerun only when the Census publishes new places.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { townKey } from '@/lib/places'
import { townOf } from './census-names'

const SOURCE =
  'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_place_national.zip'

async function main() {
  const dir = mkdtempSync(join(tmpdir(), 'places-'))
  try {
    const archive = join(dir, 'gazetteer.zip')
    writeFileSync(archive, Buffer.from(await (await fetch(SOURCE)).arrayBuffer()))
    const text = execFileSync('unzip', ['-p', archive], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })

    const [header, ...lines] = text.trim().split(/\r?\n/)
    const columns = header.split('|').map((name) => name.trim())
    const at = Object.fromEntries(
      ['USPS', 'NAME', 'ALAND', 'INTPTLAT', 'INTPTLONG'].map((name) => [
        name,
        columns.indexOf(name),
      ]),
    )
    if (Object.values(at).some((index) => index < 0)) {
      throw new Error(`Unexpected columns: ${header}`)
    }
    if (lines.length < 30_000) throw new Error(`Fewer places than expected: ${lines.length}`)

    const round = (value: string) => Math.round(Number(value) * 1000) / 1000
    const found: Record<string, Record<string, { land: number; point: [number, number] }>> = {}
    for (const line of lines) {
      const cells = line.split('|').map((cell) => cell.trim())
      const town = townOf(cells[at.NAME])
      const key = town && townKey(town)
      if (!key) continue
      const state = (found[cells[at.USPS]] ??= {})
      const land = Number(cells[at.ALAND])
      if ((state[key]?.land ?? -1) >= land) continue
      state[key] = { land, point: [round(cells[at.INTPTLAT]), round(cells[at.INTPTLONG])] }
    }

    const places = Object.fromEntries(
      Object.entries(found)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([state, towns]) => [
          state,
          Object.fromEntries(
            Object.entries(towns)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, { point }]) => [key, point]),
          ),
        ]),
    )
    writeFileSync('lib/places.json', JSON.stringify(places) + '\n')
    const count = Object.values(places).reduce((sum, towns) => sum + Object.keys(towns).length, 0)
    console.log(`${count} towns in ${Object.keys(places).length} states`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

main()
