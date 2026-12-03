// Builds public/geo/world.json from Natural Earth 1:50m GeoJSON (v5.1.2).
// Usage: node scripts/build-geo.mjs <dir with the Natural Earth GeoJSON files below>
//   ne_50m_admin_0_countries, ne_50m_admin_0_map_units, ne_50m_admin_0_tiny_countries,
//   ne_50m_admin_1_states_provinces (US states)
// Source: https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/
// Output keys every shape by the app's flag id (lowercase ISO alpha-2, gb-eng, us-tx, ...).
// Also writes src/data/regions.json: UN subregion / US census division and population per id.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { geoArea, geoCentroid } from 'd3-geo'

const dir = process.argv[2]
if (!dir) throw new Error('Pass the directory with the Natural Earth GeoJSON files')
const load = (name) => JSON.parse(readFileSync(join(dir, `${name}.geojson`), 'utf8')).features

const countries = load('ne_50m_admin_0_countries')
const units = load('ne_50m_admin_0_map_units')
const tiny = load('ne_50m_admin_0_tiny_countries')
const admin1 = load('ne_50m_admin_1_states_provinces')

const shapes = new Map()
/** Hint data per id: sub = UN subregion (US census division for states), pop = population estimate. */
const meta = {}
const setMeta = (id, p) => {
  meta[id] = { sub: p.SUBREGION === 'Seven seas (open ocean)' ? 'Open ocean' : p.SUBREGION, pop: p.POP_EST || undefined }
}
for (const f of countries) {
  const code = f.properties.ISO_A2_EH
  if (code === '-99') continue
  // "Indian Ocean Ter." and "Ashmore and Cartier Is." also carry AU; keep the mainland feature.
  if (code === 'AU' && f.properties.NAME !== 'Australia') continue
  shapes.set(code.toLowerCase(), f.geometry)
  setMeta(code.toLowerCase(), f.properties)
}
// Map units split what the countries file merges: UK home nations, French overseas departments, ...
const FROM_UNITS = {
  ENG: 'gb-eng', SCT: 'gb-sct', WLS: 'gb-wls', NIR: 'gb-nir',
  FXX: 'fr', MYT: 'yt', REU: 're', MTQ: 'mq', GLP: 'gp', GUF: 'gf',
  NLY: 'bq', TKL: 'tk', CXR: 'cx', CCK: 'cc',
}
for (const f of units) {
  const id = FROM_UNITS[f.properties.GU_A3]
  if (!id) continue
  shapes.set(id, f.geometry)
  if (id !== 'fr') setMeta(id, f.properties)
}
for (const f of admin1) {
  const p = f.properties
  if (p.iso_a2 !== 'US' || p.iso_3166_2 === 'US-DC') continue
  const id = p.iso_3166_2.toLowerCase()
  shapes.set(id, f.geometry)
  meta[id] = { sub: `${p.region_sub} (${p.region})` }
}

const round = (n) => Math.round(n * 100) / 100
function cleanRing(ring) {
  const out = []
  for (const [x, y] of ring) {
    const p = [round(x), round(y)]
    const last = out[out.length - 1]
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p)
  }
  if (out.length < 4) return null
  const [a, b] = [out[0], out[out.length - 1]]
  if (a[0] !== b[0] || a[1] !== b[1]) out.push([...a])
  return out
}
// d3-geo wants clockwise exterior rings; GeoJSON (RFC 7946) uses counter-clockwise.
function cleanPolygon(rings) {
  const cleaned = rings.map(cleanRing)
  if (!cleaned[0]) return null
  const poly = cleaned.filter(Boolean)
  if (geoArea({ type: 'Polygon', coordinates: poly }) > 2 * Math.PI) poly.forEach((r) => r.reverse())
  return poly
}
function cleanGeometry(g) {
  const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(cleanPolygon).filter(Boolean)
  if (!polys.length) return null
  return polys.length === 1 ? { type: 'Polygon', coordinates: polys[0] } : { type: 'MultiPolygon', coordinates: polys }
}

const tinyPoint = new Map()
for (const f of tiny) {
  const code = f.properties.ISO_A2_EH
  if (code !== '-99') tinyPoint.set(code.toLowerCase(), f.geometry.coordinates.map(round))
}

const features = []
const points = {}
for (const [id, geometry] of [...shapes].sort(([a], [b]) => a.localeCompare(b))) {
  const g = cleanGeometry(geometry)
  if (g) features.push({ type: 'Feature', id, properties: {}, geometry: g })
  points[id] = tinyPoint.get(id) ?? geoCentroid(g ?? geometry).map(round)
}
for (const [id, p] of tinyPoint) points[id] ??= p

mkdirSync('public/geo', { recursive: true })
const json = JSON.stringify({ type: 'FeatureCollection', features, points })
writeFileSync('public/geo/world.json', json)
// Small enough to bundle: the typing modes use it for hints without loading the map.
const sortedMeta = Object.fromEntries(Object.entries(meta).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync('src/data/regions.json', JSON.stringify(sortedMeta, null, 0).replace(/\},"/g, '},\n"') + '\n')
console.log(`${features.length} shapes, ${Object.keys(points).length} points, ${(json.length / 1024).toFixed(0)} KiB`)
