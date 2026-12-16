import { describe, it, expect, vi } from 'vitest'

const mem = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(),
})

const { LeadStore, newLead } = await import('../src/data/leads')
const { AppPrefs } = await import('../src/data/prefs')

const signIn = (u: string) => AppPrefs.setSession(u, 'tok-' + u, false)
const names = () => LeadStore.all.get().map(l => l.name).sort()

describe('leads belong to the signed-in account', () => {
  it('each account sees only its own leads, also on a shared phone', () => {
    signIn('Sales Rep 1'); LeadStore.save(newLead({ name: 'Barber 1' }))
    signIn('Sales Rep 2'); expect(names()).toEqual([]); LeadStore.save(newLead({ name: 'Barber 2' }))
    signIn('Sales Rep 1'); expect(names()).toEqual(['Barber 1'])
    AppPrefs.clearSession(); expect(names()).toEqual([])
    signIn('sales rep 2'); expect(names()).toEqual(['Barber 2'])   // user names are not case sensitive
  })

  it('leads saved before accounts existed go to the first account that signs in', () => {
    AppPrefs.clearSession()
    mem.set('leads', JSON.stringify([{ id: 'old1', name: 'Old lead' }]))
    signIn('legacy.user@stylecraftus.com')
    expect(names()).toEqual(['Old lead'])
    expect(mem.has('leads')).toBe(false)
    signIn('someone.else@stylecraftus.com'); expect(names()).toEqual([])
  })
})

describe('restoreFromSheet', () => {
  it('adds the leads missing on this device, keeps local ones, and never brings back a deleted lead', async () => {
    signIn('restore@stylecraftus.com')
    const keep = newLead({ name: 'Local' }); LeadStore.save(keep)
    const gone = newLead({ name: 'Deleted here' }); LeadStore.save(gone); LeadStore.remove(gone)
    const remote = [{ ...keep, sent: true }, { ...gone, sent: true }, { ...newLead({ name: 'From sheet' }), sent: true }]
    expect(await LeadStore.restoreFromSheet(async () => remote)).toBe(1)
    expect(names()).toEqual(['From sheet', 'Local'])
    expect(await LeadStore.restoreFromSheet(async () => remote)).toBe(0)
    // persisted for this account only
    signIn('other@stylecraftus.com'); expect(names()).toEqual([])
    signIn('restore@stylecraftus.com'); expect(names()).toEqual(['From sheet', 'Local'])
  })

  it('ignores a late answer after the rep signed out or switched account, and a failed fetch', async () => {
    signIn('late@stylecraftus.com')
    const late = LeadStore.restoreFromSheet(async () => { signIn('another@stylecraftus.com'); return [newLead({ name: 'X' })] })
    expect(await late).toBe(0)
    expect(names()).toEqual([])
    expect(await LeadStore.restoreFromSheet(async () => null)).toBe(0)
  })
})
