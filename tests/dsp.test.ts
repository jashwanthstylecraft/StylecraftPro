import { describe, expect, it } from 'vitest'
import {
  AudioAnalyzer, Biquad, FRAME_SIZE, FftAnalyzer, StableReading, clipperLabels, clipperRpm, dryerRpm, micLevelOf, toPcm16Scale,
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
