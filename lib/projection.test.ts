import { describe, expect, it } from 'vitest'
import { FRAME, insetOf, insetOfState, project, ringAround } from './projection'
import { milesApart } from './zip'

// The map's projection is d3's `geoAlbersUsa` at scale 1300 in a frame of 975 by 610, written
// out: the expected positions below are what d3-geo 3.1 gives for the same spots.

describe('the projection', () => {
  it.each([
    ['New York', 40.7128, -74.006, 869.719, 215.741],
    ['San Francisco', 37.7749, -122.4194, 34.841, 261.436],
    ['Miami', 25.76, -80.19, 822.781, 572.572],
    ['Seattle', 47.6, -122.33, 97.618, 46.462],
    ['Washington', 38.8977, -77.0365, 827.479, 267.527],
    ['Key West', 24.555, -81.78, 794.406, 604.455],
    ['the Northwest Angle', 49.38, -95.15, 510.757, 62.253],
    ['Anchorage', 61.2, -149.9, 112.287, 544.422],
    ['Juneau', 58.3, -134.42, 176.94, 556.099],
    ['Utqiagvik', 71.29, -156.79, 89.387, 465.038],
    ['Attu, across the date line', 52.9, 172.9, -55.892, 572.097],
    ['Honolulu', 21.3, -157.86, 266.923, 549.346],
    ['Hilo', 19.72, -155.09, 326.154, 584.894],
  ])('puts %s where d3 does', (_name, lat, lon, x, y) => {
    const [px, py] = project(lat, lon)
    expect(px).toBeCloseTo(x, 3)
    expect(py).toBeCloseTo(y, 3)
  })

  it('draws Alaska and Hawaii as insets below the Southwest, inside the frame', () => {
    expect(insetOf(61.2, -149.9)).toBe('alaska')
    expect(insetOf(21.3, -157.86)).toBe('hawaii')
    expect(insetOf(24.555, -81.78)).toBe('lower48')
    expect(insetOf(49.38, -95.15)).toBe('lower48')
    expect([insetOfState('AK'), insetOfState('HI'), insetOfState('TX')]).toEqual([
      'alaska',
      'hawaii',
      'lower48',
    ])
    for (const [lat, lon] of [
      [61.2, -149.9],
      [58.3, -134.42],
      [21.3, -157.86],
      [19.72, -155.09],
    ]) {
      const [x, y] = project(lat, lon)
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(340)
      expect(y).toBeGreaterThan(460)
      expect(y).toBeLessThan(FRAME.height)
    }
    // Left of Texas, whose southern tip is the frame's lowest land of the lower 48.
    expect(project(21.3, -157.86)[0]).toBeLessThan(project(25.9, -97.5)[0])
  })
})

describe('the ring around a spot', () => {
  const [lat, lon] = [40.7128, -74.006]
  const ring = ringAround(lat, lon, 50)

  it('passes through the spots 50 miles away: north first, then clockwise', () => {
    // A degree of latitude is 69.09 miles on lib/zip.ts's globe.
    const north = project(lat + 50 / 69.0933, lon)
    expect(ring).toHaveLength(72)
    expect(ring[0][0]).toBeCloseTo(north[0], 2)
    expect(ring[0][1]).toBeCloseTo(north[1], 2)
    const east = ring[18]
    expect(east[0]).toBeGreaterThan(project(lat, lon)[0])
    // A town 50 miles off is on it: Bridgeport, Connecticut, is 52 miles from here, Princeton 42.
    expect(milesApart([lat, lon], [41.1792, -73.1894])).toBeGreaterThan(50)
    expect(milesApart([lat, lon], [40.3573, -74.6672])).toBeLessThan(50)
  })

  it('is as large as the map is there: a third in Alaska, whose inset is at 0.35 of the scale', () => {
    const width = (points: number[][]) =>
      Math.max(...points.map(([x]) => x)) - Math.min(...points.map(([x]) => x))
    // 100 miles across, at 1300 units to the globe's radius of 3958.8 miles: 32.8 units.
    expect(width(ring)).toBeGreaterThan(32)
    expect(width(ring)).toBeLessThan(33.6)
    const alaska = width(ringAround(61.2181, -149.9003, 50))
    expect(alaska / width(ring)).toBeGreaterThan(0.33)
    expect(alaska / width(ring)).toBeLessThan(0.37)
    // A ring across an inset's edge stays one shape: all of it in the spot's inset.
    const far = ringAround(51.88, -176.64, 50)
    expect(width(far)).toBeLessThan(13)
  })
})
