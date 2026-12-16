/**
 * Pure DSP for the Speed Analyzer: port of AudioAnalyzer.kt (+ Biquad), FftAnalyzer.kt and the helper maths of
 * UnifiedViewModel.kt from Stylecraft Pro v3.8. No browser APIs here, so it can be unit-tested in Node.
 *
 * The Kotlin code works on 16-bit PCM and its thresholds (rms 5, rms 30, ...) assume that scale.
 * Web Audio gives floats in -1..1, so callers convert with `toPcm16Scale()` before analysing.
 * The sample rate is a constructor parameter (the browser picks it, usually 44.1 or 48 kHz).
 */

export const FRAME_SIZE = 8192

/** Float samples (-1..1) -> the Int16 value range the thresholds were tuned for. */
export function toPcm16Scale(input: ArrayLike<number>): Float64Array {
  const out = new Float64Array(input.length)
  for (let i = 0; i < input.length; i++) {
    const v = Math.max(-1, Math.min(1, input[i]))
    out[i] = Math.round(v * 32767)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------------
// Biquad (AudioAnalyzer.kt)
// ---------------------------------------------------------------------------------------------------------------------

/** Second-order IIR filter (RBJ cookbook, Q = 0.7071). */
export class Biquad {
  private x1 = 0
  private x2 = 0
  private y1 = 0
  private y2 = 0
  private constructor(private b0: number, private b1: number, private b2: number, private a1: number, private a2: number) {}

  static highPass(fc: number, fs: number): Biquad {
    const w0 = (2 * Math.PI * fc) / fs
    const alpha = Math.sin(w0) / 1.4142
    const cos = Math.cos(w0)
    const a0 = 1 + alpha
    return new Biquad(((1 + cos) / 2) / a0, -(1 + cos) / a0, ((1 + cos) / 2) / a0, (-2 * cos) / a0, (1 - alpha) / a0)
  }

  static lowPass(fc: number, fs: number): Biquad {
    const w0 = (2 * Math.PI * fc) / fs
    const alpha = Math.sin(w0) / 1.4142
    const cos = Math.cos(w0)
    const a0 = 1 + alpha
    return new Biquad(((1 - cos) / 2) / a0, (1 - cos) / a0, ((1 - cos) / 2) / a0, (-2 * cos) / a0, (1 - alpha) / a0)
  }

  process(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2
    this.x2 = this.x1
    this.x1 = x
    this.y2 = this.y1
    this.y1 = y
    return y
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// AudioAnalyzer (clipper / trimmer / shaver)
// ---------------------------------------------------------------------------------------------------------------------

export interface AnalysisResult { frequency: number; quality: number; rms: number; snrDb: number; noisy: boolean }

const F_MIN = 60
const F_MAX = 350
const HARMONICS = 3
const MIN_RMS = 5.0
const MIN_SNR_DB = 8.0
const OVER_SUBTRACT = 2.0

/** Clipper motor pitch finder: band-passed Goertzel scan with room-noise subtraction and a harmonic score. */
export class AudioAnalyzer {
  private readonly topHz = 1052
  private noiseSum: Float64Array
  private noiseFrames = 0
  private noise: Float64Array | null = null

  constructor(private readonly sampleRate = 44100) {
    this.noiseSum = new Float64Array(this.topHz + 1)
  }

  get hasNoiseProfile(): boolean { return this.noise !== null }

  resetNoise() {
    this.noiseSum = new Float64Array(this.topHz + 1)
    this.noiseFrames = 0
    this.noise = null
  }

  private goertzelPower(x: Float64Array, targetHz: number): number {
    const coeff = 2 * Math.cos((2 * Math.PI * targetHz) / this.sampleRate)
    let s1 = 0
    let s2 = 0
    for (let i = 0; i < x.length; i++) {
      const s0 = x[i] + coeff * s1 - s2
      s2 = s1
      s1 = s0
    }
    return s1 * s1 + s2 * s2 - coeff * s1 * s2
  }

  /** Mean removal, 45 Hz high-pass, 1200 Hz low-pass, Hann window. Returns the windowed signal and its RMS. */
  private prepare(samples: ArrayLike<number>): [Float64Array, number] {
    const n = samples.length
    let sum = 0
    for (let i = 0; i < n; i++) sum += samples[i]
    const mean = sum / n
    const hp = Biquad.highPass(45, this.sampleRate)
    const lp = Biquad.lowPass(1200, this.sampleRate)
    const x = new Float64Array(n)
    let power = 0
    for (let i = 0; i < n; i++) {
      x[i] = lp.process(hp.process(samples[i] - mean)) * (0.5 - Math.cos((i * 2 * Math.PI) / (n - 1)) * 0.5)
      power += x[i] * x[i]
    }
    return [x, Math.sqrt(power / n)]
  }

  private spectrum(x: Float64Array): Float64Array {
    const out = new Float64Array(this.topHz + 1)
    for (let f = F_MIN - 1; f <= this.topHz; f++) out[f] = this.goertzelPower(x, f)
    return out
  }

  /**
   * Adds one frame to the room-noise profile (the average spectrum of the frames learned so far).
   * Returns true when the frame looks like a tool is running (loud and one clear peak): the caller then treats the
   * "quiet room" as not quiet.
   */
  learnNoise(samples: ArrayLike<number>): boolean {
    const [x, rms] = this.prepare(samples)
    const spec = this.spectrum(x)
    for (let i = 0; i < spec.length; i++) this.noiseSum[i] += spec[i]
    this.noiseFrames++
    const avg = new Float64Array(this.noiseSum.length)
    for (let i = 0; i < avg.length; i++) avg[i] = this.noiseSum[i] / this.noiseFrames
    this.noise = avg
    let total = 0
    let peak = 0
    for (let i = F_MIN; i <= F_MAX; i++) {
      total += spec[i]
      if (spec[i] > peak) peak = spec[i]
    }
    return rms > 30 && total > 0 && peak / total > 0.12
  }

  estimateFrequency(samples: ArrayLike<number>): AnalysisResult {
    const [x, rms] = this.prepare(samples)
    if (rms < MIN_RMS) return { frequency: 0, quality: 0, rms, snrDb: 0, noisy: false }

    const spec = this.spectrum(x)
    const noise = this.noise
    const sub = new Float64Array(spec.length)
    for (let i = 0; i < spec.length; i++) sub[i] = Math.max(0, spec[i] - (noise ? noise[i] : 0) * OVER_SUBTRACT)

    // Local maxima of the noise-subtracted spectrum (61..349 Hz), strongest 6 (stable sort, ties keep the lower Hz).
    const peaks: number[] = []
    for (let i = F_MIN + 1; i < F_MAX; i++) {
      if (sub[i] > 0 && sub[i] >= sub[i - 1] && sub[i] >= sub[i + 1]) peaks.push(i)
    }
    const top = peaks.map((hz, idx) => ({ hz, idx })).sort((a, b) => (sub[b.hz] - sub[a.hz]) || (a.idx - b.idx)).slice(0, 6).map(p => p.hz)
    if (top.length === 0) return { frequency: 0, quality: 0, rms, snrDb: 0, noisy: true }

    // Pick the candidate whose harmonics (2x, 3x) also stand out; a little bias towards the usual 80..250 Hz band.
    const near = (arr: Float64Array, i: number) => (i + 1 < arr.length ? Math.max(arr[i], arr[i - 1], arr[i + 1]) : 0)
    const score = (i: number) => {
      const s = sub[i] + near(sub, i * 2) * 0.6 + near(sub, i * HARMONICS) * 0.4
      return i >= 80 && i < 251 ? s * 1.15 : s
    }
    let best = top[0]
    let bestScore = score(best)
    for (let k = 1; k < top.length; k++) {
      const s = score(top[k])
      if (bestScore < s) { best = top[k]; bestScore = s }
    }

    // Refine around the peak on the unsubtracted signal (0.1 Hz steps).
    let freq = best
    let power = this.goertzelPower(x, freq)
    for (let f = Math.max(60, best - 1); f <= Math.min(350, best + 1); f += 0.1) {
      const p = this.goertzelPower(x, f)
      if (p > power) { freq = f; power = p }
    }

    let total = 0
    for (let i = F_MIN; i <= F_MAX; i++) total += sub[i]
    const quality = total > 0 ? Math.min(1, Math.max(0, sub[best] / total)) : 0

    // Signal-to-noise: against the learned room noise at that pitch, or (no profile) the median level of the band.
    let reference: number
    if (noise) reference = noise[best]
    else {
      const band: number[] = []
      for (let i = F_MIN; i <= F_MAX; i++) band.push(spec[i])
      band.sort((a, b) => a - b)
      reference = band[145]
    }
    const snrDb = Math.log10((spec[best] + 1e-9) / (reference + 1e-9)) * 10

    if (snrDb >= MIN_SNR_DB && quality >= 0.03) return { frequency: freq, quality, rms, snrDb, noisy: false }
    return { frequency: 0, quality, rms, snrDb, noisy: true }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// FftAnalyzer (dryer)
// ---------------------------------------------------------------------------------------------------------------------

const MIN_HZ = 200.0

/** In-place radix-2 FFT (FftAnalyzer.fft). */
function fft(real: Float64Array, imag: Float64Array) {
  const n = real.length
  if (n <= 1) return

  let i = 0
  for (let j = 1; j < n - 1; j++) {
    let k = n >> 1
    while (k <= i) { i -= k; k >>= 1 }
    i += k
    if (j < i) {
      const tr = real[j]; real[j] = real[i]; real[i] = tr
      const ti = imag[j]; imag[j] = imag[i]; imag[i] = ti
    }
  }

  for (let m = 2; m <= n; m <<= 1) {
    const angle = (-2 * Math.PI) / m
    const wAlpha = Math.cos(angle)
    const wBeta = Math.sin(angle)
    for (let i2 = 0; i2 < n; i2 += m) {
      let wr = 1
      let wi = 0
      for (let j2 = 0; j2 < m / 2; j2++) {
        const k = i2 + j2 + m / 2
        const tr = wr * real[k] - wi * imag[k]
        const ti = wr * imag[k] + wi * real[k]
        real[k] = real[i2 + j2] - tr
        imag[k] = imag[i2 + j2] - ti
        real[i2 + j2] += tr
        imag[i2 + j2] += ti
        const nextWr = wr * wAlpha - wi * wBeta
        wi = wr * wBeta + wi * wAlpha
        wr = nextWr
      }
    }
  }
}

/** Dryer fan-tone finder: FFT power spectrum with room-noise subtraction and an SNR gate. */
export class FftAnalyzer {
  private noiseSum: Float64Array | null = null
  private noiseFrames = 0

  constructor(private readonly sampleRate = 48000) {}

  resetNoise() {
    this.noiseSum = null
    this.noiseFrames = 0
  }

  /** Power spectrum of one frame (bins 0..m/2) and the FFT size m. */
  private powerSpectrum(samples: ArrayLike<number>): [Float64Array, number] {
    const n = samples.length
    const m = Math.pow(2, Math.ceil(Math.log2(n)))
    const real = new Float64Array(m)
    const imag = new Float64Array(m)
    let sum = 0
    for (let i = 0; i < n; i++) sum += samples[i]
    const mean = sum / n
    for (let i = 0; i < n; i++) real[i] = (samples[i] - mean) * (1 - Math.cos((i * 2 * Math.PI) / (n - 1))) * 0.5
    fft(real, imag)
    const half = m / 2 + 1
    const power = new Float64Array(half)
    for (let i = 0; i < half; i++) power[i] = real[i] * real[i] + imag[i] * imag[i]
    return [power, m]
  }

  learnNoise(samples: ArrayLike<number>) {
    const [power] = this.powerSpectrum(samples)
    let sum = this.noiseSum
    if (!sum || sum.length !== power.length) {
      sum = new Float64Array(power.length)
      this.noiseSum = sum
      this.noiseFrames = 0
    }
    for (let i = 0; i < power.length; i++) sum[i] += power[i]
    this.noiseFrames++
  }

  /** Returns [frequencyHz, quality 0..1]; [0, 0] when nothing usable (nothing above the room noise by 8 dB). */
  findPrincipalFrequency(samples: ArrayLike<number>): [number, number] {
    const [power, m] = this.powerSpectrum(samples)
    const minBin = Math.max(1, Math.trunc((m * MIN_HZ) / this.sampleRate))
    const half = m / 2

    let noise: Float64Array | null = null
    if (this.noiseSum && this.noiseSum.length === power.length && this.noiseFrames > 0) {
      noise = new Float64Array(this.noiseSum.length)
      for (let i = 0; i < noise.length; i++) noise[i] = this.noiseSum[i] / this.noiseFrames
    }

    const sub = new Float64Array(power.length)
    for (let i = 0; i < power.length; i++) sub[i] = Math.max(0, power[i] - (noise ? noise[i] : 0) * OVER_SUBTRACT)

    let maxPower = -1
    let maxBin = -1
    for (let i = minBin; i < half; i++) {
      if (sub[i] > maxPower) { maxPower = sub[i]; maxBin = i }
    }
    if (maxBin <= 0 || !(maxPower > 0)) return [0, 0]

    const reference = noise
      ? noise[maxBin]
      : Array.from(power.subarray(minBin, half)).sort((a, b) => a - b)[Math.trunc((half - minBin) / 2)]
    if (Math.log10((power[maxBin] + 1e-9) / (reference + 1e-9)) * 10 < MIN_SNR_DB) return [0, 0]

    // Parabolic interpolation for better precision
    const a = sub[maxBin - 1]
    const b = sub[maxBin]
    const c = maxBin < half - 1 ? sub[maxBin + 1] : 0
    const denom = a - OVER_SUBTRACT * b + c
    const delta = denom !== 0 ? Math.min(0.5, Math.max(-0.5, ((a - c) * 0.5) / denom)) : 0
    const freq = ((maxBin + delta) * this.sampleRate) / m

    let total = 0
    for (let i = minBin; i < half; i++) total += sub[i]
    const quality = total > 0 ? Math.min(100, Math.max(0, b / (total / (half - minBin)))) / 100 : 0
    return [freq, quality]
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// UnifiedViewModel helpers
// ---------------------------------------------------------------------------------------------------------------------

/** UnifiedViewModel.micLevelOf: 0..1 bar, -70 dBFS (empty) .. -10 dBFS (full), on the mean-removed frame. */
export function micLevelOf(samples: ArrayLike<number>): number {
  const n = samples.length
  let sum = 0
  for (let i = 0; i < n; i++) sum += samples[i]
  const mean = sum / n
  let sq = 0
  for (let i = 0; i < n; i++) { const d = samples[i] - mean; sq += d * d }
  const rms = Math.max(Math.sqrt(sq / n), 0.001)
  const v = (70 + Math.log10(rms / 32768) * 20) / 60
  return Math.min(1, Math.max(0, v))
}

/**
 * UnifiedViewModel.stable(): keeps the last 5 readings; a value is only shown once at least 3 of them agree
 * (within 4% of the median). Returns the median of the agreeing ones, or null ("HOLD STEADY").
 */
export class StableReading {
  private recent: number[] = []
  clear() { this.recent = [] }
  /** forgetOne(): a frame without a usable pitch drops the oldest reading. */
  forgetOne() { if (this.recent.length) this.recent.shift() }
  push(value: number): number | null {
    this.recent.push(value)
    while (this.recent.length > 5) this.recent.shift()
    const sorted = [...this.recent].sort((a, b) => a - b)
    const median = sorted[Math.trunc(this.recent.length / 2)]
    const agree = this.recent.filter(v => Math.abs(v - median) <= median * 0.04).sort((a, b) => a - b)
    return agree.length >= 3 ? agree[Math.trunc(agree.length / 2)] : null
  }
}

/** RMS of the mean-removed frame (used to check that the level of a tone stays steady). */
export function rmsOf(samples: ArrayLike<number>): number {
  const n = samples.length
  if (!n) return 0
  let sum = 0
  for (let i = 0; i < n; i++) sum += samples[i]
  const mean = sum / n
  let sq = 0
  for (let i = 0; i < n; i++) { const d = samples[i] - mean; sq += d * d }
  return Math.sqrt(sq / n)
}

export interface ToneLockOptions {
  /** Consecutive frames the pitch must hold before it is accepted (a frame is about 0.19 s). */
  frames?: number
  /** Allowed pitch wobble inside the window, as a fraction of the pitch (0.02 = 2%). */
  tolerance?: number
  /** Loudest / quietest frame in the window must stay within this ratio (speech pulses, a motor does not). */
  levelRatio?: number
  /** Frames without a matching pitch that a lock survives (a short dropout) before it is released. */
  maxMisses?: number
}

/**
 * Accepts a pitch only when it is a steady machine tone: the same pitch (within `tolerance`) at a steady loudness
 * for `frames` frames in a row. Voices glide in pitch and pulse in loudness, so they never lock; room noise has no
 * pitch at all. Once locked, a short dropout is tolerated, then the lock is released and the reading goes to zero.
 */
export class ToneLock {
  private readonly frames: number
  private readonly tolerance: number
  private readonly levelRatio: number
  private readonly maxMisses: number
  private hist: { hz: number; level: number }[] = []
  private lockedHz: number | null = null
  private misses = 0

  constructor(o: ToneLockOptions = {}) {
    this.frames = o.frames ?? 4
    this.tolerance = o.tolerance ?? 0.02
    this.levelRatio = o.levelRatio ?? 2.2
    this.maxMisses = o.maxMisses ?? 2
  }

  get locked(): boolean { return this.lockedHz !== null }

  clear() { this.hist = []; this.lockedHz = null; this.misses = 0 }

  private median(): number {
    const v = this.hist.map(h => h.hz).sort((a, b) => a - b)
    return v[Math.trunc(v.length / 2)]
  }

  private miss(): number | null {
    if (this.lockedHz === null) { this.hist = []; return null }
    if (++this.misses > this.maxMisses) { this.clear(); return null }
    return this.lockedHz
  }

  /** `hz` is 0 when the frame had no usable pitch. Returns the locked pitch in Hz, or null. */
  push(hz: number, level: number): number | null {
    if (!(hz > 0)) return this.miss()

    if (this.lockedHz !== null) {
      // Follow a slowly changing motor, but a sudden jump (a voice, an octave flip) counts as a miss.
      if (Math.abs(hz - this.lockedHz) > this.lockedHz * this.tolerance * 2) return this.miss()
      this.misses = 0
      this.hist.push({ hz, level })
      while (this.hist.length > this.frames) this.hist.shift()
      this.lockedHz = this.median()
      return this.lockedHz
    }

    if (this.hist.length && Math.abs(hz - this.median()) > this.median() * this.tolerance) this.hist = []
    this.hist.push({ hz, level })
    if (this.hist.length < this.frames) return null
    while (this.hist.length > this.frames) this.hist.shift()

    const levels = this.hist.map(h => h.level)
    const lo = Math.min(...levels)
    const hi = Math.max(...levels)
    if (!(lo > 0) || hi / lo > this.levelRatio) { this.hist.shift(); return null }
    this.lockedHz = this.median()
    this.misses = 0
    return this.lockedHz
  }
}

/** Frequency (Hz) of the clipper motor -> RPM, as the Kotlin did: (hz * 60) truncated. */
export const clipperRpm = (hz: number) => Math.trunc(hz * 60)
/** Dryer: fan blade frequency -> RPM. */
export const dryerRpm = (hz: number, bladeCount: number) => Math.trunc((hz * 60) / bladeCount)

export type ClipperHealth =
  | 'Waiting' | 'CLEAN SIGNAL' | 'GOOD SIGNAL' | 'WEAK SIGNAL' | 'TOO NOISY' | 'HOLD STEADY'
  | 'CHECKING ROOM NOISE: KEEP THE TOOL OFF' | 'CHECKING ROOM NOISE: KEEP THE DRYER OFF' | 'TURN THE TOOL ON' | 'TURN THE DRYER ON'
export type ClipperQuality = 'None' | 'Strong' | 'Medium' | 'Weak'

/** processClipperData: strength and health labels from the SNR (dB) of a detected pitch; `steady` = stable() returned a value. */
export function clipperLabels(snrDb: number, steady: boolean): { health: ClipperHealth; strength: ClipperQuality } {
  const strength: ClipperQuality = snrDb >= 20 ? 'Strong' : snrDb >= 12 ? 'Medium' : 'Weak'
  const health: ClipperHealth = !steady ? 'HOLD STEADY' : snrDb >= 20 ? 'CLEAN SIGNAL' : snrDb >= 12 ? 'GOOD SIGNAL' : 'WEAK SIGNAL'
  return { health, strength }
}
