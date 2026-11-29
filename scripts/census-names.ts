// A Census place's name as people say the town (`townOf`), for the files that the generators
// make of the Census Bureau's places: lib/zip-towns.json (scripts/generate-zip-towns.ts) and
// lib/places.json (scripts/generate-places.ts).

// The Census's word for the kind of place, at the end of its name, and the kinds that are a
// city made one with its county ("Nashville-Davidson metropolitan government").
const KIND =
  / (?:city and borough|consolidated government|metropolitan government|metro government|unified government|urban county|metro township|zona urbana|comunidad|municipality|corporation|borough|village|city|town|CDP)$/
const UNITED =
  / (?:consolidated government|metropolitan government|metro government|unified government|urban county)$/
// Names the Census writes otherwise than people say them.
const SAID: Record<string, string> = {
  'Boise City': 'Boise',
  'Urban Honolulu': 'Honolulu',
  'Butte-Silver Bow': 'Butte',
  'Islamorada, Village of Islands': 'Islamorada',
}

/**
 * "Asheville city" is "Asheville", "Macon-Bibb County" "Macon", "San Buenaventura (Ventura)"
 * "Ventura"; a county that is one government with no town in its name ("Webster County") is
 * no town.
 */
export function townOf(census: string): string | null {
  const whole = census.replace(/ \(balance\)$/, '')
  let name = whole.replace(KIND, '')
  // A city one with its county goes by the city's part: "Louisville/Jefferson County",
  // "Lynchburg, Moore County".
  if (UNITED.test(whole) || / County$/.test(name)) name = name.split(/[-/,]/)[0]
  // The name in brackets is the one people use.
  name = /\(([^)]+)\)$/.exec(name)?.[1] ?? name
  return / County$/.test(name) ? null : (SAID[name] ?? name)
}
