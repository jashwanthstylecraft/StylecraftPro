import { Store, useStore } from './store'

/**
 * RepPrep.kt: presenter mode that adds the rivals' talking points to the battle card.
 * In memory only (never saved): it is off every time the app starts. Unlocked with a PIN from Settings.
 * NOTE: the PIN is a fixed value in the Android app too (it only gates a practice view, not data).
 */
const PIN = '1234'
const _on = new Store<boolean>(false)

export const RepPrep = {
  on: _on,
  lock() { _on.set(false) },
  /** Turns the mode on when [pin] (trimmed) matches; returns whether it is on afterwards. */
  unlock(pin: string): boolean {
    if (pin.trim() === PIN) _on.set(true)
    return _on.get()
  },
}

export const useRepPrep = (): boolean => useStore(_on)
