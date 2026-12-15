import { describe, it, expect } from 'vitest'
import type { Accessory } from '../src/data/accessory'
import {
  DRYER_MOTORS, bladeCountFromRpm, bladeProfile, cutterOrMaterial, isValidBladeCount, keyForBladeCount, motorPlan, motorStyleForKey, shortName, spinDegPerSec,
} from '../src/data/blades'

const acc = (name: string, over: Partial<Accessory> = {}): Accessory => ({
  id: name, brand: 'Stylecraft', name, type: 'BLADE', model: null, material: null, size: null, color: null, features: [], fits: [], fitsText: null,
  priceUsd: null, buyUrl: null, imageUrl: null, upc: [], sourceUrl: null, ...over,
})

describe('bladeProfile', () => {
  it('foil and shaver cutters', () => {
    const p = bladeProfile(acc('Foil Head'))
    expect(p.tag).toBe('FOIL'); expect(p.tagColor).toBe('#FF80AB')
    expect([p.bulk, p.fade, p.detail]).toEqual([0.1, 0.95, 0.6])
    expect(bladeProfile(acc('Cutters for Shaver X')).tag).toBe('FOIL')
    expect(bladeProfile(acc('Pro Blade', { features: ['shaver compatible'] })).tag).toBe('FOIL')
  })
  it('trimmer widths', () => {
    const t1 = bladeProfile(acc('T-Blade Precision'))
    expect(t1.tag).toBe('TRIMMER'); expect([t1.bulk, t1.fade, t1.detail]).toEqual([0.2, 0.5, 1])
    const t2 = bladeProfile(acc('Trimmer Blade', { size: '41 mm' }))
    expect([t2.bulk, t2.fade, t2.detail]).toEqual([0.55, 0.55, 0.7])
    const t3 = bladeProfile(acc('Outliner Blade'))
    expect([t3.bulk, t3.fade, t3.detail]).toEqual([0.35, 0.5, 0.85])
  })
  it('faper, fade, taper, diamond cut, echo, standard', () => {
    expect(bladeProfile(acc('Faper Blade'))).toMatchObject({ tag: 'FAPER', tagColor: '#B388FF', bulk: 0.65, fade: 0.8, detail: 0.5 })
    expect(bladeProfile(acc('Fade Blade'))).toMatchObject({ tag: 'FADE', tagColor: '#69F0AE', bulk: 0.45, fade: 0.95, detail: 0.6 })
    expect(bladeProfile(acc('Blade 000')).tag).toBe('FADE')
    expect(bladeProfile(acc('Clipper Blade', { features: ['balding'] })).tag).toBe('FADE')
    expect(bladeProfile(acc('Taper Blade'))).toMatchObject({ tag: 'TAPER', tagColor: '#82B1FF', bulk: 0.8, fade: 0.55, detail: 0.4 })
    expect(bladeProfile(acc('Diamond Cut Blade'))).toMatchObject({ tag: 'DIAMOND CUT', tagColor: '#00E5FF', bulk: 0.85, fade: 0.5, detail: 0.4 })
    expect(bladeProfile(acc('Echo Blade'))).toMatchObject({ tag: 'ECHO', bulk: 0.65, fade: 0.7, detail: 0.5 })
    expect(bladeProfile(acc('Plain Blade'))).toMatchObject({ tag: 'STANDARD', tagColor: '#CCCCCC', bulk: 0.6, fade: 0.6, detail: 0.5 })
  })
  it('tooth of the cutter after "&" adjusts the scores and everything stays in 0.05..1', () => {
    const slim = bladeProfile(acc('Plain Blade & Slim Deep Tooth Cutter'))
    expect(slim.bulk).toBeCloseTo(0.68, 5)
    const deep = bladeProfile(acc('Plain Blade & Deep Tooth Cutter'))
    expect(deep.bulk).toBeCloseTo(0.72, 5); expect(deep.fade).toBeCloseTo(0.55, 5)
    const shallow = bladeProfile(acc('Plain Blade & Shallow Cutter'))
    expect(shallow.fade).toBeCloseTo(0.65, 5); expect(shallow.detail).toBeCloseTo(0.55, 5)
    const top = bladeProfile(acc('Precision Trimmer & Shallow Cutter'))
    expect(top.detail).toBe(1)
    const low = bladeProfile(acc('Foil Head & Slim Deep Tooth'))
    expect(low.bulk).toBeCloseTo(0.18, 5)
  })
})

describe('names', () => {
  it('shortName drops the cutter and generic words', () => {
    expect(shortName(acc('Fade Clipper Blade & Deep Tooth Cutter'))).toBe('Fade')
    expect(shortName(acc('GTX Trimmer Blade'))).toBe('GTX')
    expect(shortName(acc('Plain Blade'))).toBe('Plain')
  })
  it('cutterOrMaterial falls back to material, then size', () => {
    expect(cutterOrMaterial(acc('Fade Blade & Deep Tooth "Cutter"'))).toBe('Stylecraft · Deep Tooth')
    expect(cutterOrMaterial(acc('Fade Blade', { material: 'Steel', size: '1' }))).toBe('Stylecraft · Steel')
    expect(cutterOrMaterial(acc('Fade Blade', { size: '1' }))).toBe('Stylecraft · 1')
    expect(cutterOrMaterial(acc('Fade Blade'))).toBe('Stylecraft · ')
  })
})

describe('motor data and maths', () => {
  it('DRYER_MOTORS', () => {
    expect(DRYER_MOTORS.map(m => [m.key, m.label, m.blades, m.style])).toEqual([
      ['bldc29', 'BLDC 29 mm', 13, 'BLDC'], ['bldc32', 'BLDC 32 mm', 15, 'BLDC'], ['acdc7', 'AC / DC', 7, 'CLASSIC'], ['acdc9', 'AC / DC', 9, 'CLASSIC'],
    ])
    expect(motorStyleForKey('acdc9')).toBe('CLASSIC'); expect(motorStyleForKey('other')).toBe('BLDC')
  })
  it('blade count from rpm', () => {
    expect(bladeCountFromRpm('3000', 650)).toBe(13)
    expect(bladeCountFromRpm('30 00', 650)).toBe(13)
    expect(bladeCountFromRpm('', 650)).toBeNull(); expect(bladeCountFromRpm('0', 650)).toBeNull(); expect(bladeCountFromRpm('3000', 0)).toBeNull()
    expect(isValidBladeCount(1)).toBe(false); expect(isValidBladeCount(2)).toBe(true); expect(isValidBladeCount(40)).toBe(true); expect(isValidBladeCount(41)).toBe(false)
    expect(keyForBladeCount(15)).toBe('bldc32'); expect(keyForBladeCount(11)).toBe('other')
  })
  it('spin speed', () => {
    expect(spinDegPerSec(false, 5000)).toBe(0); expect(spinDegPerSec(true, 0)).toBe(40)
    expect(spinDegPerSec(true, 3000)).toBe(60); expect(spinDegPerSec(true, 120000)).toBe(1100); expect(spinDegPerSec(true, 9000)).toBe(150)
  })
  it('motorPlan shapes', () => {
    const b = motorPlan('BLDC', 13); expect(b.blades).toHaveLength(13); expect(b.rings).toHaveLength(2)
    expect(motorPlan('CLASSIC', 7).blades).toHaveLength(7); expect(motorPlan('CLASSIC', 99).blades).toHaveLength(40); expect(motorPlan('CLASSIC', 0).blades).toHaveLength(2)
    const r = motorPlan('ROTOR', 3); expect(r.spokes).toHaveLength(6); expect(r.arcs).toHaveLength(2); expect(r.blades).toHaveLength(0)
  })
})
