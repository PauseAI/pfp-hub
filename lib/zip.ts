import data from './zip3-states.json'

const prefixes: Record<string, string> = data.prefixes
const zips: Record<string, string> = data.zips

/** A US ZIP code as the hub stores it: five digits. */
export function isZip(value: string): boolean {
  return /^\d{5}$/.test(value)
}

/** The two-letter state (or DC, PR, …) a ZIP code lies in; null where the Census lists none. */
export function stateOfZip(zip: string): string | null {
  return zips[zip] ?? prefixes[zip.slice(0, 3)] ?? null
}
