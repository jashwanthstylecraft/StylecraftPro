import { describe, expect, it } from 'vitest'
import {
  AudioAnalyzer, Biquad, FRAME_SIZE, FftAnalyzer, StableReading, ToneLock, clipperLabels, clipperRpm, dryerRpm, micLevelOf, rmsOf, toPcm16Scale,
} from '../src/audio/dsp'

// Synthetic sound: a sine wave (optionally with noise) as one analysis frame.
function rng(seed = 7) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 - 0.5 }
}
function tone(hz: number, sampleRate: number, amp: number, noiseAmp = 0, seed = 7) {
  const rand = rng(seed)
  const f = new Float32Array(FRAME_SIZE)
  for (let i = 0; i < FRAME_SIZE; i++) f[i] = amp * Math.sin(2 * Math.PI * hz * i / sampleRate) + noiseAmp * rand()
  return toPcm16Scale(f)
}
function noise(sampleRate: number, amp: number, seed = 3) {
  return tone(0, sampleRate, 0, amp * 2, seed)
}

describe('Biquad', () => {
  const sr = 44100
  const gain = (f: Biquad, hz: number) => {
    let peak = 0
    for (let i = 0; i < 20000; i++) {
      const y = f.process(Math.sin(2 * Math.PI * hz * i / sr))
      if (i > 10000) peak = Math.max(peak, Math.abs(y))
    }
    return peak
  }
  it('high-pass at 45 Hz blocks hum below it and passes the motor band', () => {
    expect(gain(Biquad.highPass(45, sr), 10)).toBeLessThan(0.1)
    expect(gain(Biquad.highPass(45, sr), 150)).toBeGreaterThan(0.95)
  })
  it('low-pass at 1200 Hz blocks hiss above it and passes the motor band', () => {
    expect(gain(Biquad.lowPass(1200, sr), 8000)).toBeLessThan(0.05)
    expect(gain(Biquad.lowPass(1200, sr), 150)).toBeGreaterThan(0.95)
  })
})

describe('clipper speed (AudioAnalyzer)', () => {
  for (const sr of [44100, 48000]) {
    for (const hz of [100, 125, 150, 200, 250]) {
      it(`${hz} Hz at ${sr} Hz sampling gives ${hz * 60} RPM (within 1%)`, () => {
        const a = new AudioAnalyzer(sr)
        const r = a.estimateFrequency(tone(hz, sr, 0.3, 0.02))
        expect(r.noisy).toBe(false)
        expect(Math.abs(clipperRpm(r.frequency) - hz * 60)).toBeLessThanOrEqual(hz * 60 * 0.01)
        expect(r.snrDb).toBeGreaterThanOrEqual(8)
      })
    }
  }

  it('reports nothing (and not noisy) for silence below the 5 rms floor', () => {
    const r = new AudioAnalyzer(44100).estimateFrequency(tone(150, 44100, 0.0001))
    expect(r.frequency).toBe(0)
    expect(r.noisy).toBe(false)
  })

  it('rejects broadband noise as TOO NOISY', () => {
    const r = new AudioAnalyzer(44100).estimateFrequency(noise(44100, 0.2))
    expect(r.frequency).toBe(0)
    expect(r.noisy).toBe(true)
  })

  it('learned room noise: a quiet room is not flagged as a running tool', () => {
    const a = new AudioAnalyzer(44100)
    expect(a.hasNoiseProfile).toBe(false)
    const looksOn = a.learnNoise(noise(44100, 0.05))
    expect(looksOn).toBe(false)
    expect(a.hasNoiseProfile).toBe(true)
    a.resetNoise()
    expect(a.hasNoiseProfile).toBe(false)
  })

  it('learnNoise flags a running tool (loud single peak) so the caller can discard the profile', () => {
    expect(new AudioAnalyzer(44100).learnNoise(tone(150, 44100, 0.3))).toBe(true)
  })

  it('subtracts a steady room hum so a weaker motor tone is still found', () => {
    const sr = 44100
    const mix = (motorAmp: number) => {
      const hum = tone(100, sr, 0.3)
      const motor = tone(190, sr, motorAmp, 0.01)
      return hum.map((v, i) => v + motor[i])
    }
    const a = new AudioAnalyzer(sr)
    for (let i = 0; i < 4; i++) a.learnNoise(tone(100, sr, 0.3, 0.01, i + 1))
    const r = a.estimateFrequency(mix(0.15))
    expect(Math.abs(r.frequency - 190)).toBeLessThan(2)
  })
})

describe('dryer speed (FftAnalyzer)', () => {
  for (const blades of [7, 11, 13, 15]) {
    for (const rpm of [20000, 40000, 60000]) {
      it(`${rpm} RPM with ${blades} blades`, () => {
        const hz = (rpm / 60) * blades
        const [freq, q] = new FftAnalyzer(48000).findPrincipalFrequency(tone(hz, 48000, 0.3, 0.01))
        expect(q).toBeGreaterThan(0)
        expect(Math.abs(dryerRpm(freq, blades) - rpm)).toBeLessThanOrEqual(rpm * 0.005)
      })
    }
  }

  it('returns nothing for silence', () => {
    expect(new FftAnalyzer(48000).findPrincipalFrequency(new Float64Array(FRAME_SIZE))).toEqual([0, 0])
  })

  it('only looks above 200 Hz: a 120 Hz hum is never reported as the fan tone', () => {
    const [hz] = new FftAnalyzer(48000).findPrincipalFrequency(tone(120, 48000, 0.3))
    expect(hz === 0 || hz >= 200).toBe(true)
  })

  it('learned noise: a fan tone buried under steady noise is still found', () => {
    const f = new FftAnalyzer(48000)
    for (let i = 0; i < 4; i++) f.learnNoise(noise(48000, 0.1, i + 1))
    const bg = noise(48000, 0.1, 9)
    const sig = tone(2600, 48000, 0.05).map((v, i) => v + bg[i])
    const [hz] = f.findPrincipalFrequency(sig)
    expect(Math.abs(hz - 2600)).toBeLessThan(10)
  })
})

describe('stable() / labels / mic level', () => {
  it('needs 3 of the last 5 readings within 4% of the median before showing a value', () => {
    const s = new StableReading()
    expect(s.push(9000)).toBeNull()
    expect(s.push(9010)).toBeNull()
    expect(s.push(9005)).toBe(9005)
    expect(s.push(20000)).toBe(9005)
  })
  it('a jumping pitch never becomes steady', () => {
    const s = new StableReading()
    const out = [6000, 12000, 7000, 15000, 9000, 18000].map(v => s.push(v))
    expect(out.every(v => v === null)).toBe(true)
  })
  it('forgetOne drops the oldest reading', () => {
    const s = new StableReading()
    s.push(9000); s.push(9000); s.forgetOne()
    expect(s.push(9000)).toBeNull()
  })
  it('labels the signal from the SNR in dB', () => {
    expect(clipperLabels(25, true)).toEqual({ health: 'CLEAN SIGNAL', strength: 'Strong' })
    expect(clipperLabels(15, true)).toEqual({ health: 'GOOD SIGNAL', strength: 'Medium' })
    expect(clipperLabels(9, true)).toEqual({ health: 'WEAK SIGNAL', strength: 'Weak' })
    expect(clipperLabels(25, false).health).toBe('HOLD STEADY')
  })
  it('mic level runs from 0 (silence) to 1 (full scale) on a -70..-10 dBFS scale', () => {
    expect(micLevelOf(new Float64Array(FRAME_SIZE))).toBe(0)
    const loud = Float64Array.from({ length: FRAME_SIZE }, (_, i) => (i % 2 ? 32767 : -32767))
    expect(micLevelOf(loud)).toBe(1)
    const mid = tone(150, 44100, 0.01) // about -37 dBFS rms
    expect(micLevelOf(mid)).toBeGreaterThan(0.4)
    expect(micLevelOf(mid)).toBeLessThan(0.7)
  })
})


// ---- Only the product's motor counts: voices, talking and room noise must never show a speed ----

/** A motor: steady fundamental plus harmonics, slightly different phase every frame. */
function motorFrame(hz: number, sr: number, k: number, amp = 0.2) {
  const rand = rng(100 + k)
  const f = new Float32Array(FRAME_SIZE)
  const t0 = k * FRAME_SIZE
  for (let i = 0; i < FRAME_SIZE; i++) {
    const t = (t0 + i) / sr
    f[i] = amp * (Math.sin(2 * Math.PI * hz * t) + 0.5 * Math.sin(2 * Math.PI * 2 * hz * t) + 0.25 * Math.sin(2 * Math.PI * 3 * hz * t)) + 0.01 * rand()
  }
  return toPcm16Scale(f)
}
/** Speech-like: a pitch that glides from word to word, harmonics, and a loudness that pulses like syllables. */
function voiceFrame(k: number, sr: number) {
  const rand = rng(500 + k)
  const f = new Float32Array(FRAME_SIZE)
  const base = 105 + 22 * Math.sin(k * 1.3) + 9 * k % 17
  const level = [0.25, 0.04, 0.2, 0.02, 0.3, 0.05, 0.22, 0.03][k % 8]
  let phase = 0
  for (let i = 0; i < FRAME_SIZE; i++) {
    const t = i / sr
    const hz = base * (1 + 0.12 * Math.sin(2 * Math.PI * 3 * t + k))
    phase += (2 * Math.PI * hz) / sr
    f[i] = level * (Math.sin(phase) + 0.6 * Math.sin(2 * phase) + 0.4 * Math.sin(3 * phase) + 0.3 * Math.sin(5 * phase)) + 0.01 * rand()
  }
  return toPcm16Scale(f)
}

/** Runs frames through the analyzer + lock exactly like the engine and returns the locked pitch per frame. */
function run(frames: Float64Array[], sr: number, opts = {}) {
  const a = new AudioAnalyzer(sr)
  const lock = new ToneLock(opts)
  return frames.map(fr => {
    const r = a.estimateFrequency(fr)
    return lock.push(r.frequency, r.rms)
  })
}

describe('steady-tone lock (ToneLock)', () => {
  const sr = 44100

  it('a steady 120 Hz motor locks within about 4 frames and reads 7200 RPM', () => {
    const out = run(Array.from({ length: 10 }, (_, k) => motorFrame(120, sr, k)), sr)
    expect(out.slice(0, 3).every(v => v === null)).toBe(true)
    const last = out[out.length - 1]!
    expect(clipperRpm(last)).toBeGreaterThan(7200 * 0.99)
    expect(clipperRpm(last)).toBeLessThan(7200 * 1.01)
  })

  it('talking never produces a reading', () => {
    const out = run(Array.from({ length: 40 }, (_, k) => voiceFrame(k, sr)), sr)
    expect(out.every(v => v === null)).toBe(true)
  })

  it('silence and plain room noise never produce a reading', () => {
    const quiet = run(Array.from({ length: 12 }, () => tone(0, sr, 0, 0.002)), sr)
    const hiss = run(Array.from({ length: 12 }, (_, k) => noise(sr, 0.1, 10 + k)), sr)
    expect(quiet.every(v => v === null)).toBe(true)
    expect(hiss.every(v => v === null)).toBe(true)
  })

  it('a motor is still read when someone talks over it only briefly, and released once it stops', () => {
    const frames = [
      ...Array.from({ length: 8 }, (_, k) => motorFrame(150, sr, k)),
      ...Array.from({ length: 8 }, () => tone(0, sr, 0, 0.002)),
    ]
    const out = run(frames, sr)
    expect(out[7]).not.toBeNull()
    expect(out[15]).toBeNull()
  })

  it('does not lock onto a pitch that keeps moving, even if every frame has a clear tone', () => {
    const lock = new ToneLock()
    const seq = [100, 110, 121, 133, 146, 160, 176, 190]
    expect(seq.map(hz => lock.push(hz, 100)).every(v => v === null)).toBe(true)
  })

  it('does not lock when the loudness pulses like syllables, even at one pitch', () => {
    const lock = new ToneLock()
    const levels = [100, 20, 90, 15, 110, 25, 95, 18]
    expect(levels.map(l => lock.push(130, l)).every(v => v === null)).toBe(true)
  })

  it('survives a short dropout, then releases the lock', () => {
    const lock = new ToneLock()
    for (let i = 0; i < 4; i++) lock.push(140, 100)
    expect(lock.push(0, 0)).toBe(140)
    expect(lock.push(0, 0)).toBe(140)
    expect(lock.push(0, 0)).toBeNull()
    expect(lock.locked).toBe(false)
  })

  it('rmsOf measures the level of a frame without its DC offset', () => {
    expect(rmsOf(new Float64Array(100).fill(500))).toBe(0)
    expect(rmsOf(new Float64Array([100, -100, 100, -100]))).toBeCloseTo(100)
  })
})
