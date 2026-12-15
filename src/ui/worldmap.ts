/** WorldDots.kt: dot-matrix world map (assets/world_dots.txt, 180 columns x 69 rows, '#' = land) and the intro's route markets. */
export const WORLD_COLS = 180
export const WORLD_ROWS = 69

/** Land dots as [column, row], read line by line; only '#' counts (WorldDots.load). */
export function parseWorldDots(text: string): Array<[number, number]> {
  const dots: Array<[number, number]> = []
  text.split(/\r?\n/).forEach((line, row) => {
    for (let col = 0; col < line.length; col++) if (line.charAt(col) === '#') dots.push([col, row])
  })
  return dots
}

/** Normalised (0..1) position of a latitude / longitude on the map (WorldDots.place). */
export function placeOnMap(lat: number, lon: number): [number, number] {
  return [(180 + lon) / 360, ((80 - lat) / 2 + 0.5) / WORLD_ROWS]
}

/** IntroOverlay.kt: routes start in Miami and fan out to these cities. */
export const HOME_POS = placeOnMap(25.8, -80.2)
export const MARKET_LATLON: Array<[number, number]> = [
  [40.7, -74.0], [34.1, -118.2], [19.4, -99.1], [4.7, -74.1], [-23.5, -46.6], [51.5, -0.1],
  [44.5, 11.3], [25.2, 55.3], [22.3, 114.2], [35.7, 139.7], [-33.9, 151.2],
]
export const MARKETS = MARKET_LATLON.map(([lat, lon]) => placeOnMap(lat, lon))

/** Compose cubic-bezier easing (FastOutSlowInEasing = 0.4, 0, 0.2, 1). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t
  const sy = (t: number) => ((ay * t + by) * t + cy) * t
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let lo = 0, hi = 1, t = x
    for (let i = 0; i < 30; i++) { const v = sx(t); if (Math.abs(v - x) < 1e-6) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2 }
    return sy(t)
  }
}
export const fastOutSlowIn = cubicBezier(0.4, 0, 0.2, 1)

/** tween(duration, delay, easing) progress 0..1 at time `ms`. */
export function tweenAt(ms: number, duration: number, delay: number, ease: (x: number) => number = x => x): number {
  return ease(Math.min(1, Math.max(0, (ms - delay) / duration)))
}

/** The intro's animation clock (IntroOverlay.kt LaunchedEffect). */
export function introProgress(ms: number) {
  return {
    mapIn: tweenAt(ms, 900, 0),
    routes: tweenAt(ms, 1500, 500, fastOutSlowIn),
    logo: tweenAt(ms, 700, 1100, fastOutSlowIn),
    sweep: tweenAt(ms, 1000, 1300),
    tag: tweenAt(ms, 500, 1700, fastOutSlowIn),
    pulse: (ms % 1200) / 1200,
  }
}
