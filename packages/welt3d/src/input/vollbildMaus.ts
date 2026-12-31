/**
 * Vollbild und Maus-Fang (Pointer Lock) für die 3D-Welt (#1676).
 * Rückfall: `?maus=0` (oder gespeichert `0` unter `brett-und-blatt:maus`) blendet beide Knöpfe aus.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { MausFang, type FangZustand } from './mausFang';
import { mouseInverted, setMouseInverted, subscribeMouseInverted } from './mouseInvert';

export function vollbildMausEnabled(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const i = search.lastIndexOf('?');
  const q = i < 0 ? null : new URLSearchParams(search.slice(i)).get('maus');
  if (q === '0' || q === 'aus') return false;
  if (q === '1') return true;
  try {
    return globalThis.localStorage?.getItem('brett-und-blatt:maus') !== '0';
  } catch {
    return true;
  }
}

const KEY_VOLLBILD = 'brett-und-blatt:vollbild';
const KEY_MAUSFANG = 'brett-und-blatt:mausfang';

function lies(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function schreibe(key: string, wert: '0' | null): void {
  try {
    if (wert === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, wert);
  } catch {
    /* ohne Speicher gilt der Standard */
  }
}

/**
 * Standard beim Start einer 3D-Welt: Vollbild auf jedem Gerät (auch Handy und Tablet, Cornelius 24.12.2026), Maus-Fang nur mit
 * feinem Zeiger. Ausgelöst durch den Klick, der die Ansicht geöffnet hat, sonst durch die erste Geste (Klick, Tipp oder Taste).
 * Aus mit `?vollbild=0` bzw. `?mausfang=0`; wer Vollbild oder Maus über das Weltmenü selbst abschaltet, behält das je Gerät.
 */
export function vollbildStandard(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const i = search.lastIndexOf('?');
  const q = i < 0 ? null : new URLSearchParams(search.slice(i)).get('vollbild');
  if (q === '0' || q === 'aus') return false;
  if (q === '1') return true;
  return lies(KEY_VOLLBILD) !== '0';
}
export function mausfangStandard(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const i = search.lastIndexOf('?');
  const q = i < 0 ? null : new URLSearchParams(search.slice(i)).get('mausfang');
  if (q === '0' || q === 'aus') return false;
  if (q === '1') return true;
  return lies(KEY_MAUSFANG) !== '0';
}

/** Bedient man das Gerät vor allem mit der Maus (oder einem anderen feinen Zeiger)? */
const feinerZeiger = (): boolean => typeof matchMedia !== 'function' || matchMedia('(pointer: fine)').matches;

/**
 * Darf dieser Zeiger die Maus fangen? Nie der Finger: Manche Browser (Android) gewähren den Fang auch dann, und danach landet
 * jede Berührung auf dem Spielfeld statt auf Sticks und Knöpfen, der Blick läuft weg und Springen geht nicht (22.12.2026).
 */
export function zeigerDarfFangen(pointerType: string | undefined, fein: boolean): boolean {
  return fein && pointerType !== 'touch';
}

interface WebkitEl extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}
interface WebkitDoc extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

/*
 * Ins Vollbild geht die ganze Seite, nicht nur die Bühne: Fenster, Banner, Hinweise und Portale an `body` (Rathaus, Turniertafel,
 * Turnier-Band, Dialoge) lägen sonst außerhalb und wären unsichtbar. Die Leisten der Seite blendet `data-welt-vollbild` aus.
 */
const seite = (): WebkitEl => document.documentElement as WebkitEl;

const fsElement = (): Element | null => {
  const d = document as WebkitDoc;
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
};

/** Merkmal an `<html>`: Im Vollbild gehört ein kurzer Druck auf Esc der Welt; Esc lang beendet das Vollbild (Weltmenü liest es). */
export const ESC_IM_SPIEL = 'data-esc-im-spiel';

interface TastaturSperre {
  lock?: (keys: string[]) => Promise<void>;
  unlock?: () => void;
}
const tastatur = (): TastaturSperre | undefined => (navigator as Navigator & { keyboard?: TastaturSperre }).keyboard;

/** Kennt der Browser `requestFullscreen({ keyboardLock })` (Firefox ab 151, Safari ab 26.4)? Zeigt sich daran, dass er den Wert liest. */
let sperreGelesen = false;

/**
 * Vollbild mit Esc-Sperre (#2211). Firefox und Safari nehmen sie als Option, Chrome und Edge überlesen die Option und bekommen sie danach
 * über `navigator.keyboard.lock` (`onVollbild`). Kennt ein Browser nur den Wert nicht, geht es ohne Sperre weiter.
 */
function vollbildAnfordern(el: WebkitEl): Promise<void> | undefined {
  if (!el.requestFullscreen) return el.webkitRequestFullscreen ? Promise.resolve(el.webkitRequestFullscreen()) : undefined;
  sperreGelesen = false;
  const optionen = {
    get keyboardLock() {
      sperreGelesen = true;
      return 'browser';
    },
  };
  return Promise.resolve(el.requestFullscreen(optionen as FullscreenOptions)).catch((e: unknown) => {
    if (!sperreGelesen) throw e;
    sperreGelesen = false;
    return el.requestFullscreen();
  });
}

/**
 * Alles, was man mit dem Zeiger bedient und deshalb die Maus braucht: Fenster (`aria-modal`), die Ergebniskarte am Ende einer Runde
 * oder eines Levels (`data-hud-result`) und eigene Tafeln einer Welt, die sich mit `data-maus-frei` melden.
 */
const FENSTER = '[aria-modal="true"], [data-hud-result], [data-maus-frei]';
/** Ein solches Fenster liegt sichtbar über der Welt. */
const fensterOffen = (): boolean => [...document.querySelectorAll<HTMLElement>(FENSTER)].some((el) => el.getClientRects().length > 0);
/** Takt, in dem Fenster nach Änderungen an der Seite geprüft werden; auch so lange muss sie ohne Fenster sein, bevor die Maus zurückkommt. */
const PRUEF_MS = 80;

export interface VollbildMaus {
  vollbild: boolean;
  /** Vollbild ohne native API (z. B. iPhone): die Welt muss sich selbst über die Seite legen. */
  rueckfall: boolean;
  maus: boolean;
  /** Genauer Zustand des Maus-Fangs für die Statusanzeige. */
  mausZustand: FangZustand;
  mausMeldung: string;
  /** Ein Fenster hat die Maus freigegeben; sie kommt nach dem Schließen von selbst zurück. */
  mausKehrtZurueck: boolean;
  mausMoeglich: boolean;
  toggleVollbild: () => void;
  toggleMaus: () => void;
}

export interface VollbildMausOptions {
  /**
   * Darf die Maus gefangen werden? Standard ja. Eine Welt mit Zeiger-Ansicht (Bauen von oben, Karte, Editor) setzt es dort auf
   * `false`: dann fängt kein Klick die Maus, ein vorhandener Fang wird gelöst, und der Menüeintrag entfällt.
   */
  fangErlaubt?: boolean;
}

export function useVollbildMaus(shellRef: RefObject<HTMLElement | null>, options: VollbildMausOptions = {}): VollbildMaus {
  const fangErlaubt = options.fangErlaubt ?? true;
  const erlaubtRef = useRef(fangErlaubt);
  erlaubtRef.current = fangErlaubt;
  const [nativ, setNativ] = useState(false);
  const [rueckfall, setRueckfall] = useState(false);
  const [, setTick] = useState(0);

  const startFertig = useRef(false);
  const canvas = useCallback(() => shellRef.current?.querySelector('canvas') ?? null, [shellRef]);
  const fang = useMemo(
    () =>
      new MausFang({
        doc: document,
        canvas: () => (shellRef.current?.querySelector('canvas') as (HTMLCanvasElement & object) | null) ?? null,
      }),
    [shellRef],
  );

  useEffect(() => {
    const unsub = fang.subscribe(() => setTick((t) => t + 1));
    const shell = shellRef.current;
    // Geht ein Fenster oder eine Ergebniskarte auf, gibt die Welt die Maus frei; ist alles wieder zu, kommt sie zurück.
    let warten: ReturnType<typeof setTimeout> | null = null;
    const pruefen = () => {
      warten = null;
      if (fang.zustand === 'gefangen' || fang.zustand === 'angefragt') {
        if (fensterOffen()) fang.unterbrechen();
        return;
      }
      if (!fang.kehrtZurueck || fensterOffen()) return;
      const a = document.activeElement as HTMLElement | null;
      const tippt = Boolean(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable));
      if (!erlaubtRef.current || tippt || document.hidden || !document.hasFocus()) {
        fang.kehrtZurueck = false;
        return;
      }
      fang.zurueckholen();
    };
    const spaeterPruefen = () => {
      if (warten === null && (fang.zustand === 'gefangen' || fang.zustand === 'angefragt' || fang.kehrtZurueck)) warten = setTimeout(pruefen, PRUEF_MS);
    };
    const wache = new MutationObserver(spaeterPruefen);
    wache.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'data-maus-frei'] });
    const onLock = () => {
      fang.lockGeaendert(fensterOffen());
      spaeterPruefen();
    };
    const onError = () => fang.fehlgeschlagen();
    const onFocusIn = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) fang.unterbrechen();
    };
    const onHidden = () => {
      if (document.hidden) fang.unterbrechen();
    };
    // Standard (Cornelius 19.12. und 24.12.2026): Die erste Geste in der Welt schaltet Vollbild ein, auf jedem Gerät. Die Maus
    // wird nur mit feinem Zeiger gefangen; der erste Klick aufs Spielfeld zählt dann nicht als Abbauen/Setzen.
    const autoMaus = feinerZeiger() && vollbildMausEnabled() && mausfangStandard();
    const autoVollbild = vollbildMausEnabled() && vollbildStandard();
    if (autoMaus && erlaubtRef.current) fang.bereitStellen();
    // Fang und Vollbild in derselben Geste: erst fangen, dann Vollbild (umgekehrt lehnt Chrome den Fang ab, weil die Geste verbraucht ist).
    const ersteGeste = (): Promise<void> | null => {
      if (startFertig.current) return null;
      startFertig.current = true;
      if (!autoVollbild || !shellRef.current || fsElement()) return null;
      // Abgelehnt (keine Nutzergeste mehr): die nächste Geste versucht es wieder.
      const nochmal = () => {
        startFertig.current = false;
      };
      try {
        const res = vollbildAnfordern(seite());
        if (res === undefined) {
          setRueckfall(true); // ohne Vollbild-API (iPhone): die Welt legt sich über die Seite
          return null;
        }
        return Promise.resolve(res).catch(nochmal);
      } catch {
        nochmal();
        return null;
      }
    };
    // Finger und Stift zählen dem Browser erst beim Loslassen als Nutzergeste, die Maus schon beim Drücken.
    const onUp = (e: Event) => {
      if (e.isTrusted !== false && (e as PointerEvent).pointerType !== 'mouse') void ersteGeste();
    };
    // Klick aufs Spielfeld nach Verlust fängt neu und zählt nicht als Abbauen/Setzen.
    const onDown = (e: Event) => {
      // Der Controller-Zeiger klickt ohne Nutzergeste: weder Maus fangen noch Vollbild.
      if (e.isTrusted === false) return;
      const c = canvas();
      const zeiger = (e as PointerEvent).pointerType;
      // Wer am Gerät mit Maus und Touchscreen zum Finger wechselt, bekommt die Maus zurück.
      if (zeiger === 'touch') fang.unterbrechen();
      else if (c && e.target === c && erlaubtRef.current && zeigerDarfFangen(zeiger, feinerZeiger()) && !fensterOffen() && fang.klickAufsFeld()) e.stopPropagation();
      if (!zeiger || zeiger === 'mouse') void ersteGeste();
    };
    // Der angeklickte Knopf behält den Fokus: Leertaste (Springen) würde ihn sonst „drücken“ und die Maus wieder freigeben.
    const onKeyDown = (e: KeyboardEvent) => {
      // Alt halten gibt die Maus frei, loslassen fängt sie wieder (#2577). Nicht Alt Gr (rechts).
      if (e.code === 'AltLeft') {
        if (e.repeat ? fang.zustand === 'bereit' : fang.halten()) e.preventDefault();
        return;
      }
      if (e.code !== 'Escape') void ersteGeste();
      // Steam Deck im Desktop-Modus (A sendet Enter, B sendet Esc und löst damit die Maus): Enter fängt sie wieder.
      if (e.code === 'Enter' && e.isTrusted !== false && erlaubtRef.current && !fensterOffen() && fang.zustand === 'bereit') {
        const f = document.activeElement;
        if (!f || f === document.body || f === canvas()) fang.fangen();
      }
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      if (fang.zustand !== 'gefangen' && fang.zustand !== 'angefragt') return;
      const a = document.activeElement as HTMLElement | null;
      if (a && shell?.contains(a) && (a.tagName === 'BUTTON' || a.tagName === 'A')) {
        a.blur();
        e.preventDefault();
      }
    };
    // Ohne `preventDefault` öffnet Alt unter Windows und in Firefox die Menüleiste.
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'AltLeft') return;
      if (fang.zustand === 'gefangen' || fang.zustand === 'bereit') e.preventDefault();
      fang.loslassen(fensterOffen());
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    document.addEventListener('pointerlockchange', onLock);
    document.addEventListener('pointerlockerror', onError);
    document.addEventListener('visibilitychange', onHidden);
    const onBlur = () => fang.unterbrechen();
    window.addEventListener('blur', onBlur);
    shell?.addEventListener('focusin', onFocusIn);
    shell?.addEventListener('pointerdown', onDown, true);
    shell?.addEventListener('pointerup', onUp, true);
    // Der Klick, der die Ansicht geöffnet hat („Spiel starten“, „3D“), gilt meist noch: dann gleich ins Vollbild.
    if ((navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive) void ersteGeste();
    return () => {
      unsub();
      wache.disconnect();
      if (warten !== null) clearTimeout(warten);
      document.removeEventListener('pointerlockchange', onLock);
      document.removeEventListener('pointerlockerror', onError);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      shell?.removeEventListener('focusin', onFocusIn);
      shell?.removeEventListener('pointerdown', onDown, true);
      shell?.removeEventListener('pointerup', onUp, true);
      fang.dispose();
    };
  }, [fang, shellRef, canvas]);

  // Wechselt die Welt in eine Zeiger-Ansicht, wird die Maus freigegeben; kehrt sie zurück, fängt der nächste Klick wieder.
  useEffect(() => {
    if (!fangErlaubt) fang.freigeben();
    else if (feinerZeiger() && vollbildMausEnabled() && mausfangStandard()) fang.bereitStellen();
  }, [fang, fangErlaubt]);

  useEffect(() => {
    const sync = () => {
      const an = fsElement() === seite();
      setNativ(an);
      const html = document.documentElement;
      if (!an) {
        html.removeAttribute(ESC_IM_SPIEL);
        tastatur()?.unlock?.();
      } else if (sperreGelesen) html.setAttribute(ESC_IM_SPIEL, '');
      else
        void tastatur()
          ?.lock?.(['Escape'])
          .then(() => {
            if (fsElement() === seite()) html.setAttribute(ESC_IM_SPIEL, '');
          })
          .catch(() => undefined);
    };
    // Safari (und nach der Empfehlung von MDN jeder Browser mit `keyboardLock`) verlässt das Vollbild bei Esc, wenn die Seite die Taste
    // nicht abfängt. Abgefangen wird ganz zuletzt, damit Fenster, die auf `defaultPrevented` achten, Esc vorher bekommen.
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !document.documentElement.hasAttribute(ESC_IM_SPIEL)) return;
      const zuletzt = (x: KeyboardEvent) => {
        if (x === e) x.preventDefault();
      };
      window.addEventListener('keydown', zuletzt);
      setTimeout(() => window.removeEventListener('keydown', zuletzt), 0);
    };
    sync();
    window.addEventListener('keydown', onEsc, true);
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, sync);
    return () => {
      window.removeEventListener('keydown', onEsc, true);
      document.documentElement.removeAttribute(ESC_IM_SPIEL);
      tastatur()?.unlock?.();
      for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.removeEventListener(ev, sync);
    };
  }, []);

  // Welt im Vollbild (echt oder Rückfall): Kopfleiste und Reiter der Seite weichen der Welt.
  useEffect(() => {
    if (!nativ && !rueckfall) return;
    const html = document.documentElement;
    html.setAttribute('data-welt-vollbild', '');
    return () => html.removeAttribute('data-welt-vollbild');
  }, [nativ, rueckfall]);

  useEffect(() => {
    if (!rueckfall) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRueckfall(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rueckfall]);

  const toggleVollbild = useCallback(() => {
    if (!shellRef.current) return;
    const el = seite();
    if (nativ || rueckfall) {
      setRueckfall(false);
      schreibe(KEY_VOLLBILD, '0');
      if (fsElement() === el) {
        const d = document as WebkitDoc;
        void Promise.resolve(document.exitFullscreen ? document.exitFullscreen() : d.webkitExitFullscreen?.()).catch(() => undefined);
      }
      return;
    }
    schreibe(KEY_VOLLBILD, null);
    try {
      const res = vollbildAnfordern(el);
      if (res === undefined) setRueckfall(true);
      else void Promise.resolve(res).catch(() => setRueckfall(true));
    } catch {
      setRueckfall(true);
    }
  }, [shellRef, nativ, rueckfall]);

  const toggleMaus = useCallback(() => {
    if (!erlaubtRef.current) return;
    if (fang.zustand === 'gefangen' || fang.zustand === 'angefragt' || fang.kehrtZurueck) {
      schreibe(KEY_MAUSFANG, '0');
      fang.freigeben();
    } else {
      schreibe(KEY_MAUSFANG, null);
      fang.fangen();
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
  }, [fang]);

  // Beim Verlassen des Bildschirms das Vollbild beenden (die Maus gibt `fang.dispose` frei).
  useEffect(
    () => () => {
      if (fsElement()) void Promise.resolve(document.exitFullscreen?.()).catch(() => undefined);
    },
    [],
  );

  // Damit der Haken im Weltmenü nach dem Umschalten stimmt.
  useSyncExternalStore(subscribeMouseInverted, mouseInverted, () => false);

  const mausMoeglich =
    typeof document !== 'undefined' &&
    'pointerLockElement' in document &&
    fangErlaubt &&
    feinerZeiger();
  return { vollbild: nativ || rueckfall, rueckfall, maus: fang.zustand === 'gefangen', mausZustand: fang.zustand, mausMeldung: fang.meldung, mausKehrtZurueck: fang.kehrtZurueck, mausMoeglich, toggleVollbild, toggleMaus };
}

/** Eintrag für das Weltmenü (strukturgleich zu `WorldMenuItem` aus dem HUD-Paket, das dieses Paket nicht kennt). */
export interface ImmersionMenuItem {
  id: string;
  label: string;
  hint?: string;
  checked?: boolean;
  onToggle?: () => void;
  onSelect?: () => void;
  attrs: Record<string, string>;
}

/**
 * Die zwei Einträge „Vollbild“ und „Maus fangen“ fürs Weltmenü, in allen 3D-Welten gleich (Cornelius 22.12.2026: eine Bedienung
 * aus einem Guss). `mausHinweis` ergänzt, was die Maus in der jeweiligen Welt tut (z. B. „links abbauen, rechts setzen“).
 */
export function immersionMenuItems(vm: VollbildMaus, mausHinweis = 'Blick mit der Maus'): ImmersionMenuItem[] {
  if (!vollbildMausEnabled()) return [];
  const items: ImmersionMenuItem[] = [{ id: 'vollbild', label: 'Vollbild', ...(vm.vollbild && !vm.rueckfall ? { hint: 'Esc lang drücken beendet es auch.' } : {}), checked: vm.vollbild, onToggle: () => vm.toggleVollbild(), attrs: { 'data-vollbild': '' } }];
  if (vm.mausMoeglich) {
    items.push({
      id: 'maus',
      label: vm.mausZustand === 'gefangen' || vm.mausKehrtZurueck ? 'Maus freigeben' : vm.mausZustand === 'angefragt' ? 'Maus wird gefangen …' : 'Maus fangen',
      hint:
        vm.mausKehrtZurueck
          ? `${mausHinweis}. Nach dem Menü ist sie wieder gefangen.`
          : vm.mausZustand === 'bereit' || vm.mausZustand === 'fehler'
            ? vm.mausMeldung || 'Maus frei – Klick ins Spiel fängt sie wieder.'
            : `${mausHinweis}. Fenster und Menü geben sie frei, Alt halten auch.`,
      onSelect: () => vm.toggleMaus(),
      attrs: { 'data-maus-fangen': '', 'data-maus-zustand': vm.mausZustand },
    });
    items.push({ id: 'maus-umkehren', label: 'Maus umkehren', hint: 'Maus nach vorn schaut nach unten.', checked: mouseInverted(), onToggle: () => setMouseInverted(!mouseInverted()), attrs: { 'data-maus-umkehren': '' } });
  }
  return items;
}
