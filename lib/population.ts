// How many people live in each state and in DC: what the map's shading divides its members by
// (the vault's task "add a events and groups map", Spec, The map, 4.2). The Census Bureau's
// Vintage 2025 population estimates: the resident population on July 1, 2025, column
// POPESTIMATE2025 of NST-EST2025-ALLDATA.csv
// (https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/state/totals/). Their
// sum is the file's own for the United States, 341,784,857 (lib/map.test.ts). A new vintage
// comes every December: copy its column here.
// prettier-ignore
export const POPULATION: Record<string, number> = {
  AK: 737_270, AL: 5_193_088, AR: 3_114_791, AZ: 7_623_818, CA: 39_355_309, CO: 6_012_561,
  CT: 3_688_496, DC: 693_645, DE: 1_059_952, FL: 23_462_518, GA: 11_302_748, HI: 1_432_820,
  IA: 3_238_387, ID: 2_029_733, IL: 12_719_141, IN: 6_973_333, KS: 2_977_220, KY: 4_606_864,
  LA: 4_618_189, MA: 7_154_084, MD: 6_265_347, ME: 1_414_874, MI: 10_127_884, MN: 5_830_405,
  MO: 6_270_541, MS: 2_954_160, MT: 1_144_694, NC: 11_197_968, ND: 799_358, NE: 2_018_006,
  NH: 1_415_342, NJ: 9_548_215, NM: 2_125_498, NV: 3_282_188, NY: 20_002_427, OH: 11_900_510,
  OK: 4_123_288, OR: 4_273_586, PA: 13_059_432, RI: 1_114_521, SC: 5_570_274, SD: 935_094,
  TN: 7_315_076, TX: 31_709_821, UT: 3_538_904, VA: 8_880_107, VT: 644_663, WA: 8_001_020,
  WI: 5_972_787, WV: 1_766_147, WY: 588_753,
}
