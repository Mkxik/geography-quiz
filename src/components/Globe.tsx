import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath, type GeoContext, type GeoProjection } from 'd3-geo'
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import { globeGeometry, lodFor, partAt } from '../lib/globeGeometry'
import { shapeAt, type World } from '../lib/world'

export interface GlobeHandle {
  /** Animated rotate + zoom so `lngLat` ends up in the centre. */
  flyTo: (lngLat: [number, number], zoom: number) => void
  reset: () => void
}

export interface GlobePin {
  lngLat: [number, number]
  color: string
}

export interface GlobePick {
  lngLat: [number, number]
  /** Shape or dot that was hit, if any. */
  id: string | null
}

interface GlobeProps {
  world: World
  /** Fill colour per id, for answers and hints. */
  fills?: Map<string, string>
  pins?: GlobePin[]
  /** Draw (and allow picking) US states on top of the United States. */
  showStates?: boolean
  onPick?: (pick: GlobePick) => void
  /** When false, clicks only rotate / zoom. */
  pickable?: boolean
  ref?: Ref<GlobeHandle>
  className?: string
}

const MIN_ZOOM = 1
const MAX_ZOOM = 80
const DOT_HIT_PX = 10
const LAND = '#334155'
const LAND_HOVER = '#475569'
const BORDER = '#0f172a'
const STATE_BORDER = 'rgba(148, 163, 184, 0.45)'
const DOT = '#cbd5e1'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const graticule = geoGraticule10()
const isState = (id: string) => id.startsWith('us-')

interface Control {
  label: string
  title: string
  action: 'in' | 'out' | 'reset'
}
const CONTROLS: Control[] = [
  { label: '+', title: 'Zoom in', action: 'in' },
  { label: '−', title: 'Zoom out', action: 'out' },
  { label: '⟲', title: 'Reset view', action: 'reset' },
]

/**
 * Orthographic globe on a canvas. Drag to rotate (with momentum), wheel / pinch / buttons to zoom
 * (eased, towards the cursor), click to pick. Small places (World.dotIds) are drawn as dots.
 */
export function Globe({ world, fills, pins, showStates = false, onPick, pickable = true, ref, className = '' }: GlobeProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const view = useRef({ rotate: [-15, -25] as [number, number], zoom: 1 })
  const size = useRef({ w: 0, h: 0, dpr: 1 })
  const hover = useRef<string | null>(null)
  const frame = useRef<number | null>(null)
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const moving = useRef(false)
  /** Everything that animates: eased zoom, drag momentum, fly-to. One rAF loop drives them all. */
  const motion = useRef<{
    zoomTarget: number | null
    zoomAnchor: { x: number; y: number } | null
    velocity: [number, number] | null
    fly: { from: [number, number]; to: [number, number]; fromZoom: number; toZoom: number; start: number; duration: number } | null
    loop: number | null
    lastTick: number
  }>({ zoomTarget: null, zoomAnchor: null, velocity: null, fly: null, loop: null, lastTick: 0 })

  // The canvas is drawn imperatively; handlers and draw() read the latest props from here.
  const props = useRef({ fills, pins, onPick, pickable, showStates })
  useLayoutEffect(() => {
    props.current = { fills, pins, onPick, pickable, showStates }
  })

  /**
   * No adaptive resampling (precision 0): the level of detail already keeps segments short, and
   * resampling was most of the cost of a frame.
   */
  function projection(): GeoProjection {
    const { w, h } = size.current
    return geoOrthographic()
      .clipAngle(90)
      .precision(0)
      .translate([w / 2, h / 2])
      .scale((Math.min(w, h) / 2 - 4) * view.current.zoom)
      .rotate(view.current.rotate)
  }

  function center(): [number, number] {
    return [-view.current.rotate[0], -view.current.rotate[1]]
  }

  function isVisible(p: [number, number]) {
    return geoDistance(p, center()) < Math.PI / 2 - 0.01
  }

  function visibleDots(): string[] {
    return props.current.showStates ? world.dotIds : world.dotIds.filter((id) => !isState(id))
  }

  function draw() {
    frame.current = null
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const { w, h, dpr } = size.current
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const proj = projection()
    const path = geoPath(proj, ctx)
    const { fills: fillMap, pins: pinList, showStates: states } = props.current
    const special = (id: string) => fillMap?.has(id) || hover.current === id

    // Ocean with a soft light from the top left.
    const r = proj.scale()
    const [cx, cy] = proj.translate()
    const ocean = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r)
    ocean.addColorStop(0, '#1e3a5f')
    ocean.addColorStop(1, '#0b1730')
    ctx.beginPath()
    path({ type: 'Sphere' })
    ctx.fillStyle = ocean
    ctx.fill()

    ctx.beginPath()
    path(graticule)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)'
    ctx.lineWidth = 1
    ctx.stroke()

    // Only polygons that can be on screen, at the detail this zoom can show; each projected once
    // into a Path2D that is then filled and stroked.
    const geometry = globeGeometry(world)
    const lod = lodFor(r)
    const viewCenter = center()
    const viewRadius = Math.asin(Math.min(1, Math.hypot(w / 2, h / 2) / r))
    const trace = (id: string, target: Path2D) => {
      const project = geoPath(proj, target as unknown as GeoContext)
      for (const part of geometry.parts.get(id) ?? []) {
        if (geoDistance(viewCenter, part.center) - part.radius >= viewRadius) continue
        const polygon = partAt(part, lod)
        if (polygon) project(polygon)
      }
    }

    const base = world.shapes.filter((s) => !isState(s.id))
    const stateShapes = states ? world.shapes.filter((s) => isState(s.id)) : []
    const land = new Path2D()
    const borders = new Path2D()
    const highlighted: [string, Path2D][] = []
    for (const shape of base) {
      if (special(shape.id)) {
        const own = new Path2D()
        trace(shape.id, own)
        highlighted.push([shape.id, own])
        borders.addPath(own)
      } else trace(shape.id, land)
    }
    borders.addPath(land)
    ctx.fillStyle = LAND
    ctx.fill(land)
    const stateBorders = new Path2D()
    for (const shape of stateShapes) {
      trace(shape.id, stateBorders)
      if (special(shape.id)) {
        const own = new Path2D()
        trace(shape.id, own)
        highlighted.push([shape.id, own])
      }
    }
    for (const [id, own] of highlighted) {
      ctx.fillStyle = fillMap?.get(id) ?? LAND_HOVER
      ctx.fill(own)
    }
    ctx.strokeStyle = BORDER
    ctx.lineWidth = 0.6
    ctx.stroke(borders)
    if (stateShapes.length) {
      ctx.strokeStyle = STATE_BORDER
      ctx.stroke(stateBorders)
    }

    const dotRadius = clamp(2.5 + view.current.zoom * 0.12, 2.5, 5)
    const plainDots = new Path2D()
    const colouredDots: [number, number, number, string][] = []
    for (const id of visibleDots()) {
      const p = world.points[id]
      if (!isVisible(p)) continue
      const [x, y] = proj(p)!
      const fill = fillMap?.get(id)
      if (fill) colouredDots.push([x, y, dotRadius + 2, fill])
      else if (hover.current === id) colouredDots.push([x, y, dotRadius, '#ffffff'])
      else {
        plainDots.moveTo(x + dotRadius, y)
        plainDots.arc(x, y, dotRadius, 0, Math.PI * 2)
      }
    }
    ctx.lineWidth = 1
    ctx.strokeStyle = BORDER
    ctx.fillStyle = DOT
    ctx.fill(plainDots)
    ctx.stroke(plainDots)
    for (const [x, y, radius, colour] of colouredDots) {
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fillStyle = colour
      ctx.fill()
      ctx.stroke()
    }

    for (const pin of pinList ?? []) {
      if (!isVisible(pin.lngLat)) continue
      const [x, y] = proj(pin.lngLat)!
      ctx.beginPath()
      ctx.moveTo(x - 6, y - 6)
      ctx.lineTo(x + 6, y + 6)
      ctx.moveTo(x + 6, y - 6)
      ctx.lineTo(x - 6, y + 6)
      ctx.lineWidth = 3
      ctx.strokeStyle = pin.color
      ctx.stroke()
    }

    ctx.beginPath()
    path({ type: 'Sphere' })
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'
    ctx.lineWidth = 1
    ctx.stroke()
  }

  function redraw() {
    frame.current ??= requestAnimationFrame(draw)
  }

  /** Marks the globe as moving, which pauses hover hit-testing until it has been still for a moment. */
  function touch() {
    moving.current = true
    if (idleTimer.current) clearTimeout(idleTimer.current)
    idleTimer.current = setTimeout(() => {
      moving.current = false
    }, 140)
  }

  /** Sets the zoom; with an anchor (cursor / pinch centre) the place under it stays under it. */
  function applyZoom(zoom: number, anchor: { x: number; y: number } | null) {
    const before = anchor ? projection().invert?.([anchor.x, anchor.y]) : null
    view.current.zoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM)
    const after = anchor ? projection().invert?.([anchor.x, anchor.y]) : null
    if (before && after && isVisible(before as [number, number])) {
      const dLon = ((after[0] - before[0] + 540) % 360) - 180
      const [lambda, phi] = view.current.rotate
      view.current.rotate = [lambda + dLon, clamp(phi + (after[1] - before[1]), -89, 89)]
    }
  }

  function stopMotion() {
    const m = motion.current
    m.zoomTarget = null
    m.velocity = null
    m.fly = null
  }

  function startLoop() {
    const m = motion.current
    if (m.loop != null) return
    m.lastTick = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(48, now - m.lastTick)
      m.lastTick = now
      let active = false

      if (m.fly) {
        const f = m.fly
        const t = Math.min(1, (now - f.start) / f.duration)
        const e = easeInOut(t)
        const [lon, lat] = geoInterpolate(f.from, f.to)(e)
        const zoom = Math.exp(Math.log(f.fromZoom) + (Math.log(f.toZoom) - Math.log(f.fromZoom)) * e)
        // Pull back a little mid-flight on long hops so the viewer keeps their bearings.
        const hop = geoDistance(f.from, f.to) / Math.PI
        view.current.rotate = [-lon, -lat]
        view.current.zoom = Math.max(MIN_ZOOM, zoom / (1 + hop * Math.sin(Math.PI * e) * Math.min(zoom, 4)))
        if (t >= 1) m.fly = null
        else active = true
      }

      if (m.zoomTarget != null) {
        const z = view.current.zoom
        const next = z + (m.zoomTarget - z) * (1 - Math.pow(0.78, dt / 16))
        applyZoom(next, m.zoomAnchor)
        if (Math.abs(m.zoomTarget - next) / next < 0.002) {
          applyZoom(m.zoomTarget, m.zoomAnchor)
          m.zoomTarget = null
        } else active = true
      }

      if (m.velocity) {
        const [vl, vp] = m.velocity
        const [lambda, phi] = view.current.rotate
        view.current.rotate = [lambda + vl * dt, clamp(phi + vp * dt, -89, 89)]
        const decay = Math.pow(0.93, dt / 16)
        m.velocity = [vl * decay, vp * decay]
        if (Math.hypot(vl, vp) * view.current.zoom < 0.002) m.velocity = null
        else active = true
      }

      touch()
      draw()
      m.loop = active ? requestAnimationFrame(tick) : null
    }
    m.loop = requestAnimationFrame(tick)
  }

  function zoomTo(zoom: number, anchor: { x: number; y: number } | null) {
    const m = motion.current
    m.fly = null
    m.zoomTarget = clamp(zoom, MIN_ZOOM, MAX_ZOOM)
    m.zoomAnchor = anchor
    startLoop()
  }

  function animateTo(target: [number, number], zoom: number, duration = 1100) {
    stopMotion()
    motion.current.fly = {
      from: center(),
      to: target,
      fromZoom: view.current.zoom,
      toZoom: clamp(zoom, MIN_ZOOM, MAX_ZOOM),
      start: performance.now(),
      duration,
    }
    startLoop()
  }

  function control(action: Control['action']) {
    if (action === 'reset') animateTo(center(), 1, 600)
    else zoomTo((motion.current.zoomTarget ?? view.current.zoom) * (action === 'in' ? 1.8 : 1 / 1.8), null)
  }

  useImperativeHandle(ref, () => ({
    flyTo: (lngLat, zoom) => animateTo(lngLat, zoom),
    reset: () => animateTo(center(), 1, 600),
  }))

  /** Dot hit first (they sit on top), then the smallest shape under the cursor. */
  function hitTest(x: number, y: number): GlobePick | null {
    const proj = projection()
    const lngLat = proj.invert?.([x, y]) as [number, number] | null
    if (!lngLat || !isVisible(lngLat)) return null
    let dot: string | null = null
    let dotDist = DOT_HIT_PX
    for (const id of visibleDots()) {
      const p = world.points[id]
      if (!isVisible(p)) continue
      const [px, py] = proj(p)!
      const d = Math.hypot(px - x, py - y)
      if (d < dotDist) {
        dot = id
        dotDist = d
      }
    }
    if (dot) return { lngLat, id: dot }
    const candidates = props.current.showStates ? undefined : world.nonStateIds
    return { lngLat, id: shapeAt(world, lngLat, candidates)?.id ?? null }
  }

  // Resize with the container; the canvas keeps a device-pixel backing store.
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const dpr = window.devicePixelRatio || 1
      size.current = { w: width, h: height, dpr }
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      draw()
    })
    observer.observe(wrap)
    return () => observer.disconnect()
    // draw() only reads refs, so the observer is set up once.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(redraw, [fills, pins, world, showStates])

  // Pointer input: drag rotates (and keeps spinning a little), pinch zooms, a click without movement picks.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const m = motion.current
    const pointers = new Map<number, { x: number; y: number }>()
    let downAt: { x: number; y: number } | null = null
    let dragged = false
    let pinchDist = 0
    let hoverPending = false
    /** Recent drag steps for the release velocity: [time, dLambda, dPhi]. */
    let samples: [number, number, number][] = []

    const local = (e: PointerEvent | WheelEvent) => {
      const rect = canvas.getBoundingClientRect()
      return { x: e.clientX - rect.left, y: e.clientY - rect.top }
    }

    function onDown(e: PointerEvent) {
      try {
        canvas!.setPointerCapture(e.pointerId)
      } catch {
        // Synthetic or already-released pointers cannot be captured; dragging still works without it.
      }
      const p = local(e)
      pointers.set(e.pointerId, p)
      stopMotion()
      samples = []
      if (pointers.size === 1) {
        downAt = p
        dragged = false
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
        dragged = true
      }
    }

    function onMove(e: PointerEvent) {
      const p = local(e)
      const prev = pointers.get(e.pointerId)
      if (!prev) {
        // Plain hover: highlight what a click would pick.
        if (e.pointerType !== 'mouse' || hoverPending || moving.current) return
        hoverPending = true
        requestAnimationFrame(() => {
          hoverPending = false
          const id = props.current.pickable ? (hitTest(p.x, p.y)?.id ?? null) : null
          canvas!.style.cursor = id ? 'pointer' : 'grab'
          if (id !== hover.current) {
            hover.current = id
            redraw()
          }
        })
        return
      }
      pointers.set(e.pointerId, p)
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const dist = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinchDist > 0) {
          applyZoom(view.current.zoom * (dist / pinchDist), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
          touch()
          redraw()
        }
        pinchDist = dist
        return
      }
      if (downAt && !dragged && Math.hypot(p.x - downAt.x, p.y - downAt.y) > 4) dragged = true
      if (!dragged) return
      canvas!.style.cursor = 'grabbing'
      // Degrees per pixel at the current zoom, so the land follows the pointer.
      const k = 180 / Math.PI / projection().scale()
      const dl = (p.x - prev.x) * k
      const dp = -(p.y - prev.y) * k
      const [lambda, phi] = view.current.rotate
      view.current.rotate = [lambda + dl, clamp(phi + dp, -89, 89)]
      const now = performance.now()
      samples.push([now, dl, dp])
      samples = samples.filter(([t]) => now - t < 100)
      touch()
      redraw()
    }

    function onUp(e: PointerEvent) {
      const p = local(e)
      const wasSingle = pointers.size === 1
      pointers.delete(e.pointerId)
      if (pointers.size < 2) pinchDist = 0
      canvas!.style.cursor = 'grab'
      if (wasSingle && !dragged && props.current.pickable) {
        const pick = hitTest(p.x, p.y)
        if (pick) props.current.onPick?.(pick)
      }
      // Momentum: keep spinning with the speed of the last ~100 ms of the drag.
      if (wasSingle && dragged) {
        const now = performance.now()
        const recent = samples.filter(([t]) => now - t < 100)
        if (recent.length >= 2) {
          const span = Math.max(16, now - recent[0][0])
          const vl = recent.reduce((s, [, dl]) => s + dl, 0) / span
          const vp = recent.reduce((s, [, , dp]) => s + dp, 0) / span
          if (Math.hypot(vl, vp) * view.current.zoom > 0.01) {
            motion.current.velocity = [vl, vp]
            startLoop()
          }
        }
      }
      if (pointers.size === 0) downAt = null
    }

    function onWheel(e: WheelEvent) {
      e.preventDefault()
      motion.current.velocity = null
      motion.current.fly = null
      // Pixel deltas from mice and trackpads, line deltas from some mice; ctrl+wheel is a trackpad pinch.
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      const k = e.ctrlKey ? 0.012 : 0.0025
      const current = motion.current.zoomTarget ?? view.current.zoom
      zoomTo(current * Math.exp(-clamp(dy, -120, 120) * k), local(e))
    }

    function onLeave() {
      if (hover.current) {
        hover.current = null
        redraw()
      }
    }

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('wheel', onWheel)
      stopMotion()
      if (m.loop != null) cancelAnimationFrame(m.loop)
      m.loop = null
      const idle = idleTimer.current
      if (idle) clearTimeout(idle)
    }
    // The handlers only read refs; re-attach them only for a new world.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [world])

  return (
    <div ref={wrapRef} className={`relative touch-none select-none ${className}`}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full cursor-grab" aria-label="Globe. Drag to rotate, scroll to zoom." />
      <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
        {CONTROLS.map((b) => (
          <button
            key={b.title}
            type="button"
            title={b.title}
            aria-label={b.title}
            onClick={() => control(b.action)}
            className="h-9 w-9 rounded-lg bg-slate-900/85 text-lg font-semibold text-slate-200 ring-1 ring-white/15 backdrop-blur transition-colors hover:bg-slate-800"
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  )
}
