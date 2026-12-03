import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath, type GeoProjection } from 'd3-geo'
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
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
  /** Fill colour per id, for highlighting answers. */
  fills?: Map<string, string>
  pins?: GlobePin[]
  onPick?: (pick: GlobePick) => void
  /** When false, clicks only rotate / zoom. */
  pickable?: boolean
  ref?: Ref<GlobeHandle>
  className?: string
}

const MIN_ZOOM = 1
const MAX_ZOOM = 60
const DOT_HIT_PX = 9
const LAND = '#334155'
const LAND_HOVER = '#475569'
const BORDER = '#0f172a'
const DOT = '#cbd5e1'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const graticule = geoGraticule10()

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
 * Orthographic globe on a canvas. Drag to rotate, wheel / pinch / buttons to zoom, click to pick.
 * Small places (see World.dotIds) are drawn as dots so they can be hit at any zoom.
 */
export function Globe({ world, fills, pins, onPick, pickable = true, ref, className = '' }: GlobeProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const view = useRef({ rotate: [-15, -25] as [number, number], zoom: 1 })
  const size = useRef({ w: 0, h: 0, dpr: 1 })
  const hover = useRef<string | null>(null)
  const anim = useRef<number | null>(null)
  const frame = useRef<number | null>(null)
  // The canvas is drawn imperatively; handlers and draw() read the latest props from here.
  const props = useRef({ fills, pins, onPick, pickable })
  useLayoutEffect(() => {
    props.current = { fills, pins, onPick, pickable }
  })

  function projection(): GeoProjection {
    const { w, h } = size.current
    return geoOrthographic()
      .clipAngle(90)
      .precision(0.4)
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
    const { fills: fillMap, pins: pinList } = props.current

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

    for (const shape of world.shapes) {
      ctx.beginPath()
      path(shape.feature)
      ctx.fillStyle = fillMap?.get(shape.id) ?? (hover.current === shape.id ? LAND_HOVER : LAND)
      ctx.fill()
    }
    ctx.beginPath()
    for (const shape of world.shapes) path(shape.feature)
    ctx.strokeStyle = BORDER
    ctx.lineWidth = 0.6
    ctx.stroke()

    const dotRadius = clamp(2.5 + view.current.zoom * 0.15, 2.5, 5)
    for (const id of world.dotIds) {
      const p = world.points[id]
      if (!isVisible(p)) continue
      const [x, y] = proj(p)!
      ctx.beginPath()
      ctx.arc(x, y, fillMap?.has(id) ? dotRadius + 2 : dotRadius, 0, Math.PI * 2)
      ctx.fillStyle = fillMap?.get(id) ?? (hover.current === id ? '#ffffff' : DOT)
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = BORDER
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

  function stopAnimation() {
    if (anim.current != null) cancelAnimationFrame(anim.current)
    anim.current = null
  }

  /** Zooms; with an anchor (cursor / pinch centre) the place under it stays under it. */
  function setZoom(zoom: number, anchor?: { x: number; y: number }) {
    const before = anchor ? projection().invert?.([anchor.x, anchor.y]) : null
    view.current.zoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM)
    const after = anchor ? projection().invert?.([anchor.x, anchor.y]) : null
    if (before && after && isVisible(before as [number, number])) {
      const dLon = ((after[0] - before[0] + 540) % 360) - 180
      const [lambda, phi] = view.current.rotate
      view.current.rotate = [lambda + dLon, clamp(phi + (after[1] - before[1]), -89, 89)]
    }
    redraw()
  }

  function animateTo(target: [number, number], zoom: number, duration = 1100) {
    stopAnimation()
    const from = center()
    const fromZoom = view.current.zoom
    const toZoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM)
    const interpolate = geoInterpolate(from, target)
    // Zoom out a little mid-flight on long hops so the viewer keeps their bearings.
    const hop = geoDistance(from, target) / Math.PI
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const e = easeInOut(t)
      const [lon, lat] = interpolate(e)
      const base = Math.exp(Math.log(fromZoom) + (Math.log(toZoom) - Math.log(fromZoom)) * e)
      view.current.rotate = [-lon, -lat]
      view.current.zoom = Math.max(MIN_ZOOM, base / (1 + hop * Math.sin(Math.PI * e) * Math.min(base, 4)))
      draw()
      anim.current = t < 1 ? requestAnimationFrame(step) : null
    }
    anim.current = requestAnimationFrame(step)
  }

  function control(action: Control['action']) {
    stopAnimation()
    if (action === 'reset') animateTo(center(), 1, 600)
    else setZoom(view.current.zoom * (action === 'in' ? 1.6 : 1 / 1.6))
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
    for (const id of world.dotIds) {
      const p = world.points[id]
      if (!isVisible(p)) continue
      const [px, py] = proj(p)!
      const d = Math.hypot(px - x, py - y)
      if (d < dotDist) {
        dot = id
        dotDist = d
      }
    }
    return { lngLat, id: dot ?? shapeAt(world, lngLat)?.id ?? null }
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
  useEffect(redraw, [fills, pins, world])

  // Pointer input: drag rotates, pinch zooms, a click without movement picks.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const pointers = new Map<number, { x: number; y: number }>()
    let downAt: { x: number; y: number } | null = null
    let dragged = false
    let pinchDist = 0
    let hoverPending = false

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
      stopAnimation()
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
        if (e.pointerType !== 'mouse' || hoverPending) return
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
        if (pinchDist > 0) setZoom(view.current.zoom * (dist / pinchDist), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
        pinchDist = dist
        return
      }
      if (downAt && !dragged && Math.hypot(p.x - downAt.x, p.y - downAt.y) > 4) dragged = true
      if (!dragged) return
      canvas!.style.cursor = 'grabbing'
      const k = 180 / Math.PI / projection().scale()
      const [lambda, phi] = view.current.rotate
      view.current.rotate = [lambda + (p.x - prev.x) * k, clamp(phi - (p.y - prev.y) * k, -89, 89)]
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
      if (pointers.size === 0) downAt = null
    }

    function onWheel(e: WheelEvent) {
      e.preventDefault()
      stopAnimation()
      setZoom(view.current.zoom * Math.exp(-e.deltaY * 0.0015), local(e))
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
      stopAnimation()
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
