import { useEffect, useRef } from 'react'
import { assetUrl } from '../data/repository'
import { WORLD_COLS, WORLD_ROWS, HOME_POS, MARKETS, parseWorldDots, introProgress } from './worldmap'

/** WorldDots.load: failure -> empty list. */
async function loadDots(): Promise<Array<[number, number]>> {
  try { return parseWorldDots(await (await fetch(assetUrl('world_dots.txt'))).text()) } catch { return [] }
}

const CYAN = '#00E5FF', RED = '#FF1744', BG = '#07070A'
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.min(1, Math.max(0, a))})`
}

/**
 * The intro's map (IntroOverlay.kt Canvas): dots reveal left to right, red routes arc out of Miami to eleven
 * cities, each landing with a pulsing ring, and a dark band fades in behind the logo.
 */
export function IntroMap() {
  const ref = useRef<HTMLCanvasElement>(null)
  const dotsRef = useRef<Array<[number, number]>>([])
  useEffect(() => { let alive = true; loadDots().then(d => { if (alive) dotsRef.current = d }); return () => { alive = false } }, [])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const start = performance.now()
    let raf = 0
    const draw = (now: number) => {
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth, h = canvas.clientHeight
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr) }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const p = introProgress(now - start)
      const mapW = w * 0.96
      const mapH = (WORLD_ROWS * mapW) / WORLD_COLS
      const ox = (w - mapW) / 2
      const oy = (h - mapH) / 2
      const pitch = mapW / WORLD_COLS
      const at = (pos: [number, number]): [number, number] => [pos[0] * mapW + ox, pos[1] * mapH + oy]
      const circle = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2) }

      // land dots, revealed left to right
      const reveal = p.mapIn * 200
      for (const [col, row] of dotsRef.current) {
        const a = Math.min(1, Math.max(0, (reveal - col) / 20))
        if (a > 0) { ctx.fillStyle = rgba(CYAN, a * 0.32); circle((col + 0.5) * pitch + ox, oy + (row + 0.5) * pitch, pitch * 0.3); ctx.fill() }
      }

      const home = at(HOME_POS)
      MARKETS.forEach((m, i) => {
        const delay = 0.05 * i
        const pr = Math.min(1, Math.max(0, (p.routes - delay) / Math.max(1 - 1.2 * delay, 0.2)))
        if (pr <= 0) return
        const end = at(m)
        const dist = Math.hypot(end[0] - home[0], end[1] - home[1])
        const cx = (home[0] + end[0]) / 2
        const cy = (home[1] + end[1]) / 2 - dist * 0.28
        ctx.beginPath()
        ctx.moveTo(home[0], home[1])
        const n = Math.max(Math.floor(40 * pr), 1)
        for (let k = 1; k <= n; k++) {
          const t = k / 40
          ctx.lineTo((1 - t) * (1 - t) * home[0] + (1 - t) * 2 * t * cx + t * t * end[0], (1 - t) * (1 - t) * home[1] + (1 - t) * 2 * t * cy + t * t * end[1])
        }
        ctx.strokeStyle = rgba(RED, 0.75); ctx.lineWidth = pitch * 0.28; ctx.lineCap = 'round'; ctx.stroke()
        if (pr >= 1) {
          ctx.fillStyle = '#fff'; circle(end[0], end[1], pitch * 0.45); ctx.fill()
          const ph = (p.pulse + i * 0.13) % 1
          ctx.strokeStyle = rgba(CYAN, (1 - ph) * 0.6); ctx.lineWidth = pitch * 0.18
          circle(end[0], end[1], (2.2 * ph + 0.6) * pitch); ctx.stroke()
        }
      })

      // home marker with an expanding ring
      ctx.fillStyle = RED; circle(home[0], home[1], pitch * 0.7); ctx.fill()
      ctx.strokeStyle = rgba(RED, (1 - p.pulse) * 0.5); ctx.lineWidth = pitch * 0.22
      circle(home[0], home[1], (p.pulse * 3 + 0.8) * pitch); ctx.stroke()

      // dark band behind the logo
      const top = h / 2 - mapH * 0.22
      const g = ctx.createLinearGradient(0, top, 0, h / 2 + mapH * 0.22)
      g.addColorStop(0, rgba(BG, 0)); g.addColorStop(0.5, rgba(BG, p.logo * 0.75)); g.addColorStop(1, rgba(BG, 0))
      ctx.fillStyle = g; ctx.fillRect(0, top, w, mapH * 0.44)
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  return <canvas ref={ref} className="intro38-map" aria-hidden="true" />
}
