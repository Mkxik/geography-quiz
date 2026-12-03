import { geoArea, geoCentroid, geoDistance } from 'd3-geo'
import type { Polygon, Position } from 'geojson'
import type { World } from './world'

/**
 * Drawing geometry for the globe: every shape split into polygons, each with a bounding cap for
 * culling and simplified copies (levels of detail) so a frame only projects what is visible, at
 * the detail the current zoom can show.
 */

/** Simplification tolerance per level, in degrees. The last level is the source data. */
const LOD_TOLERANCE_DEG = [0.25, 0.1, 0.04, 0.015, 0]

export interface GlobePart {
  /** Centre and angular radius (radians) of a cap that holds the whole polygon. */
  center: [number, number]
  radius: number
  rings: Position[][]
  /** Largest polygon of its shape: kept at every level so small islands never vanish entirely. */
  keep: boolean
  /** Simplified polygon per level of detail, made on first use; null when too small for the level. */
  lods: (Polygon | null | undefined)[]
}

export interface GlobeGeometry {
  parts: Map<string, GlobePart[]>
}

const cache = new WeakMap<World, GlobeGeometry>()

export function globeGeometry(world: World): GlobeGeometry {
  let geometry = cache.get(world)
  if (!geometry) {
    geometry = build(world)
    cache.set(world, geometry)
  }
  return geometry
}

/** The coarsest level whose error stays under ~0.7 px at this projection scale (px per radian). */
export function lodFor(scale: number): number {
  const tolerance = (0.7 / scale) * (180 / Math.PI)
  for (let i = 0; i < LOD_TOLERANCE_DEG.length; i++) if (LOD_TOLERANCE_DEG[i] <= tolerance) return i
  return LOD_TOLERANCE_DEG.length - 1
}

function build(world: World): GlobeGeometry {
  const parts = new Map<string, GlobePart[]>()
  for (const shape of world.shapes) {
    const g = shape.feature.geometry
    const polygons = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    const largest = polygons.reduce((best, p, i) => (p[0].length > polygons[best][0].length ? i : best), 0)
    parts.set(
      shape.id,
      polygons.map((rings, i) => part(rings, i === largest)),
    )
  }
  return { parts }
}

function part(rings: Position[][], keep: boolean): GlobePart {
  const outer: Polygon = { type: 'Polygon', coordinates: rings }
  const center = geoCentroid(outer) as [number, number]
  let radius = 0
  for (const p of rings[0]) radius = Math.max(radius, geoDistance(center, p as [number, number]))
  // A cap wider than a hemisphere (or a centroid that went astray) culls nothing.
  if (!(radius < Math.PI / 2)) radius = Math.PI
  return { center, radius, rings, keep, lods: [] }
}

/** The part's polygon at a level of detail (see lodFor), or null when it is too small to draw. */
export function partAt(part: GlobePart, lod: number): Polygon | null {
  let polygon = part.lods[lod]
  if (polygon === undefined) {
    polygon = simplifyPolygon(part, LOD_TOLERANCE_DEG[lod])
    part.lods[lod] = polygon
  }
  return polygon
}

function simplifyPolygon({ rings, keep }: GlobePart, tol: number): Polygon | null {
  const outer: Polygon = { type: 'Polygon', coordinates: rings }
  if (!tol) return outer
  const simplified: Position[][] = []
  for (let r = 0; r < rings.length; r++) {
    const ring = simplifyRing(rings[r], tol)
    if (ring) simplified.push(ring)
    else if (r === 0) {
      if (!keep) return null
      simplified.push(rings[0])
    }
  }
  const polygon: Polygon = { type: 'Polygon', coordinates: simplified }
  // A ring that flipped its winding while simplifying would fill the rest of the sphere.
  return geoArea(polygon) > geoArea(outer) * 1.5 + 1e-4 ? outer : polygon
}

/** Douglas–Peucker on a closed ring, longitude scaled by cos(latitude). Null if the ring collapses. */
function simplifyRing(ring: Position[], tol: number): Position[] | null {
  if (ring.length <= 4) return ring
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity, latSum = 0
  for (const [lon, lat] of ring) {
    if (lon < minLon) minLon = lon
    if (lon > maxLon) maxLon = lon
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
    latSum += lat
  }
  const k = Math.cos(((latSum / ring.length) * Math.PI) / 180)
  if ((maxLon - minLon) * k < tol * 2 && maxLat - minLat < tol * 2) return null

  const n = ring.length - 1 // last point repeats the first
  const keep = new Uint8Array(n + 1)
  keep[0] = keep[n] = 1
  // Split at the point farthest from the start, so the closed ring has a proper baseline.
  let far = 1, farD = -1
  for (let i = 1; i < n; i++) {
    const d = ((ring[i][0] - ring[0][0]) * k) ** 2 + (ring[i][1] - ring[0][1]) ** 2
    if (d > farD) {
      farD = d
      far = i
    }
  }
  keep[far] = 1
  const tol2 = tol * tol
  const stack: [number, number][] = [
    [0, far],
    [far, n],
  ]
  while (stack.length) {
    const [a, b] = stack.pop()!
    if (b - a < 2) continue
    const ax = ring[a][0] * k, ay = ring[a][1]
    const dx = ring[b][0] * k - ax, dy = ring[b][1] - ay
    const len2 = dx * dx + dy * dy
    let maxD = -1, idx = -1
    for (let i = a + 1; i < b; i++) {
      const px = ring[i][0] * k - ax, py = ring[i][1] - ay
      let d: number
      if (len2 === 0) d = px * px + py * py
      else {
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2))
        d = (px - t * dx) ** 2 + (py - t * dy) ** 2
      }
      if (d > maxD) {
        maxD = d
        idx = i
      }
    }
    if (maxD > tol2) {
      keep[idx] = 1
      stack.push([a, idx], [idx, b])
    }
  }
  const out: Position[] = []
  for (let i = 0; i <= n; i++) if (keep[i]) out.push(ring[i])
  return out.length >= 4 ? out : null
}
