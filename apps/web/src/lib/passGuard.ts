import { ACTIVE_PASS_KEY, SCOPED_KEYS, SCOPED_PREFIXES } from './passes';
import { rawStorage } from './rawStorage';

/*
 * Ein Passwechsel räumt die Daten im Speicher um. Ein anderes Fenster (zweiter Reiter, installierte App neben dem Browser)
 * hält aber noch Name, Rettungscode und Stände des vorigen Passes im Arbeitsspeicher und liest unter denselben Schlüsseln
 * schon die Kennung des neuen. So konnte ein Name in Klasse und Turnier auf den anderen Pass übergehen und beide Sicherungen
 * verschmelzen. Darum lädt ein veraltetes Fenster sofort neu und sieht bis dahin keine Daten eines Passes: Lesen liefert
 * nichts (als Kennung eine Wegwerf-Kennung), Schreiben entfällt. Dasselbe gilt im wechselnden Fenster bis zum Neuladen.
 */

const DEVICE_TOKEN_KEY = 'brett-und-blatt:geraet';
const scoped = (key: string): boolean => (SCOPED_KEYS as readonly string[]).includes(key) || SCOPED_PREFIXES.some((prefix) => key.startsWith(prefix));

let installed = false;
/** Pass, mit dem dieses Fenster gestartet ist; `null`, solange es noch keinen gab. */
let ownPass: string | null = null;
let stale = false;
let reload: () => void = () => undefined;

/** Hat der Pass gewechselt, seit dieses Fenster geladen wurde? Dann lädt es neu. */
export function tabStale(): boolean {
  if (!installed || stale) return stale;
  const active = rawStorage.get(ACTIVE_PASS_KEY);
  if (ownPass === null) ownPass = active;
  else if (active !== ownPass) {
    stale = true;
    setTimeout(reload, 0);
  }
  return stale;
}

/** Einmal beim Start, vor allem anderen. */
export function installPassGuard(win: Window & typeof globalThis = window): void {
  if (installed) return;
  try {
    const storage = win.localStorage;
    const proto = win.Storage.prototype;
    const { getItem, setItem, removeItem } = proto;
    rawStorage.get = (key) => getItem.call(storage, key);
    rawStorage.set = (key, value) => {
      setItem.call(storage, key, value);
      // Der erste Pass dieses Geräts entsteht in diesem Fenster: Er ist seiner.
      if (key === ACTIVE_PASS_KEY) ownPass ??= value;
    };
    rawStorage.remove = (key) => removeItem.call(storage, key);
    ownPass = rawStorage.get(ACTIVE_PASS_KEY);
    const throwaway = JSON.stringify(Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
    const blocked = (area: Storage, key: string) => area === storage && scoped(key) && tabStale();
    proto.getItem = function (this: Storage, key: string) {
      if (blocked(this, key)) return key === DEVICE_TOKEN_KEY ? throwaway : null;
      return getItem.call(this, key);
    };
    proto.setItem = function (this: Storage, key: string, value: string) {
      if (!blocked(this, key)) setItem.call(this, key, value);
    };
    proto.removeItem = function (this: Storage, key: string) {
      if (!blocked(this, key)) removeItem.call(this, key);
    };
    reload = () => win.location.reload();
    installed = true;
    // Andere Fenster erfahren den Wechsel sofort.
    win.addEventListener('storage', (event) => {
      if (event.key === ACTIVE_PASS_KEY || event.key === null) tabStale();
    });
  } catch {
    // Ohne Speicher gibt es keine Pässe.
  }
}

if (typeof window !== 'undefined' && typeof window.Storage === 'function') installPassGuard();
