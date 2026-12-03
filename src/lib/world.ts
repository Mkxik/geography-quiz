import { geoArea, geoBounds, geoCentroid, geoContains, geoDistance } from 'd3-geo'
import type { Feature, MultiPolygon, Polygon } from 'geojson'

/** public/geo/world.json, built by scripts/build-geo.mjs from Natural Earth 1:50m. */
interface WorldFile {
  type: 'FeatureCollection'
  features: Feature<Polygon | MultiPolygon>[]
  /** Representative point per id: Natural Earth's "tiny country" point, otherwise the shape centroid. */
  points: Record<string, [number, number]>
}

export interface Shape {
  id: string
  feature: Feature<Polygon | MultiPolygon>
  /** [[west, south], [east, north]]; west > east when the shape crosses the antimeridian. */
  bounds: [[number, number], [number, number]]
  /** Area in km². */
  areaKm2: number
}

export interface World {
  shapes: Shape[]
  shapeById: Map<string, Shape>
  points: Record<string, [number, number]>
  /** Ids drawn as a dot so they can be found and clicked: tiny shapes and point-only places. */
  dotIds: string[]
  /** Everything except US states, which sit on top of the United States and are an opt-in layer. */
  nonStateIds: Set<string>
}

export const EARTH_RADIUS_KM = 6371
const STERADIAN_KM2 = EARTH_RADIUS_KM * EARTH_RADIUS_KM
/** Below this a shape is hard to hit at full-globe zoom, so it also gets a dot. */
const DOT_AREA_KM2 = 3000

let worldPromise: Promise<World> | null = null

export function loadWorld(): Promise<World> {
  worldPromise ??= fetch(`${import.meta.env.BASE_URL}geo/world.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`world.json: HTTP ${res.status}`)
      return res.json() as Promise<WorldFile>
    })
    .then(buildWorld)
    .catch((err) => {
      worldPromise = null
      throw err
    })
  return worldPromise
}

function buildWorld(file: WorldFile): World {
  const shapes: Shape[] = file.features.map((feature) => ({
    id: String(feature.id),
    feature,
    bounds: geoBounds(feature),
    areaKm2: geoArea(feature) * STERADIAN_KM2,
  }))
  const shapeById = new Map(shapes.map((s) => [s.id, s]))
  const dotIds = Object.keys(file.points).filter((id) => {
    const shape = shapeById.get(id)
    return !shape || shape.areaKm2 < DOT_AREA_KM2
  })
  const nonStateIds = new Set(shapes.map((s) => s.id).filter((id) => !id.startsWith('us-')))
  return { shapes, shapeById, points: file.points, dotIds, nonStateIds }
}

export function hasLocation(world: World, id: string): boolean {
  return world.shapeById.has(id) || id in world.points
}

function inBounds([lon, lat]: [number, number], [[w, s], [e, n]]: Shape['bounds']): boolean {
  if (lat < s - 0.5 || lat > n + 0.5) return false
  return w <= e ? lon >= w - 0.5 && lon <= e + 0.5 : lon >= w - 0.5 || lon <= e + 0.5
}

/** The shape under a point, smallest first, so an enclave (Vatican, San Marino, Lesotho) wins over its surroundings. */
export function shapeAt(world: World, lngLat: [number, number], candidates?: Set<string>): Shape | null {
  let best: Shape | null = null
  for (const shape of world.shapes) {
    if (candidates && !candidates.has(shape.id)) continue
    if (!inBounds(lngLat, shape.bounds)) continue
    if (best && shape.areaKm2 >= best.areaKm2) continue
    if (geoContains(shape.feature, lngLat)) best = shape
  }
  return best
}

export function distanceKm(a: [number, number], b: [number, number]): number {
  return geoDistance(a, b) * EARTH_RADIUS_KM
}

/** How close a click must be to count for a small place that has only a dot or a speck of land. */
export function toleranceKm(world: World, id: string): number {
  const shape = world.shapeById.get(id)
  if (!shape) return 150
  // Radius of a circle with the shape's area, plus slack; only matters for small shapes.
  return Math.max(75, Math.min(200, Math.sqrt(shape.areaKm2 / Math.PI) + 60))
}

/** Rough angular size of a place in degrees, used to choose the fly-to zoom. */
export function extentDeg(world: World, id: string): number {
  const shape = world.shapeById.get(id)
  if (!shape) return 1
  const [[w, s], [e, n]] = shape.bounds
  const width = w <= e ? e - w : 360 - w + e
  return Math.max(0.5, Math.min(120, Math.max(width * Math.cos((((s + n) / 2) * Math.PI) / 180), n - s)))
}

/** The `n` places closest to `id` (by representative point), from `candidates`. */
export function nearestIds(world: World, id: string, candidates: string[], n: number): string[] {
  const origin = world.points[id]
  if (!origin) return []
  return candidates
    .filter((c) => c !== id && world.points[c])
    .map((c) => ({ c, d: geoDistance(origin, world.points[c]) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map(({ c }) => c)
}

/** Centre and zoom that show all of `ids` on the globe. */
export function framing(world: World, ids: string[]): { center: [number, number]; zoom: number } | null {
  const pts = ids.map((id) => world.points[id]).filter(Boolean)
  if (!pts.length) return null
  const center = geoCentroid({ type: 'MultiPoint', coordinates: pts }) as [number, number]
  const radius = Math.max(
    ...ids.filter((id) => world.points[id]).map((id) => (geoDistance(center, world.points[id]) * 180) / Math.PI + extentDeg(world, id) / 2),
  )
  return { center, zoom: Math.min(40, Math.max(1, 40 / Math.max(1, radius * 2))) }
}
