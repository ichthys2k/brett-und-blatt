/**
 * Vollbild und Maus-Fang (Pointer Lock) für die 3D-Welt (#1676).
 * Rückfall: `?maus=0` (oder gespeichert `0` unter `brett-und-blatt:maus`) blendet beide Knöpfe aus.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { MausFang, type FangZustand } from './mausFang';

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
 * Standard beim Start einer 3D-Welt: Vollbild und Maus-Fang, ausgelöst durch die erste Geste (Klick oder Taste).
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

export interface VollbildMaus {
  vollbild: boolean;
  /** Vollbild ohne native API (z. B. iPhone): die Welt muss sich selbst über die Seite legen. */
  rueckfall: boolean;
  maus: boolean;
  /** Genauer Zustand des Maus-Fangs für die Statusanzeige. */
  mausZustand: FangZustand;
  mausMeldung: string;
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
    const onLock = () => fang.lockGeaendert();
    const onError = () => fang.fehlgeschlagen();
    const onFocusIn = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) fang.unterbrechen();
    };
    const onHidden = () => {
      if (document.hidden) fang.unterbrechen();
    };
    // Standard (Cornelius 19.12.2026): Die erste Geste in der Welt schaltet Vollbild ein und fängt die Maus.
    // Nur Geräte mit feinem Zeiger; der erste Klick aufs Spielfeld zählt dann nicht als Abbauen/Setzen.
    const feinerZeiger = typeof matchMedia !== 'function' || matchMedia('(pointer: fine)').matches;
    const autoMaus = feinerZeiger && vollbildMausEnabled() && mausfangStandard();
    const autoVollbild = feinerZeiger && vollbildMausEnabled() && vollbildStandard();
    if (autoMaus && erlaubtRef.current) fang.bereitStellen();
    // Fang und Vollbild in derselben Geste: erst fangen, dann Vollbild (umgekehrt lehnt Chrome den Fang ab, weil die Geste verbraucht ist).
    const ersteGeste = (): Promise<void> | null => {
      if (startFertig.current) return null;
      startFertig.current = true;
      if (!autoVollbild || !shellRef.current || fsElement()) return null;
      const el = seite();
      try {
        return Promise.resolve(el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.()).catch(() => undefined);
      } catch {
        return null; // Browser verweigert: bleibt im Fenster
      }
    };
    // Klick aufs Spielfeld nach Verlust fängt neu und zählt nicht als Abbauen/Setzen.
    const onDown = (e: Event) => {
      const c = canvas();
      if (c && e.target === c && erlaubtRef.current && fang.klickAufsFeld()) e.stopPropagation();
      void ersteGeste();
    };
    // Der angeklickte Knopf behält den Fokus: Leertaste (Springen) würde ihn sonst „drücken“ und die Maus wieder freigeben.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') void ersteGeste();
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      if (fang.zustand !== 'gefangen' && fang.zustand !== 'angefragt') return;
      const a = document.activeElement as HTMLElement | null;
      if (a && shell?.contains(a) && (a.tagName === 'BUTTON' || a.tagName === 'A')) {
        a.blur();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerlockchange', onLock);
    document.addEventListener('pointerlockerror', onError);
    document.addEventListener('visibilitychange', onHidden);
    const onBlur = () => fang.unterbrechen();
    window.addEventListener('blur', onBlur);
    shell?.addEventListener('focusin', onFocusIn);
    shell?.addEventListener('pointerdown', onDown, true);
    return () => {
      unsub();
      document.removeEventListener('pointerlockchange', onLock);
      document.removeEventListener('pointerlockerror', onError);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown, true);
      shell?.removeEventListener('focusin', onFocusIn);
      shell?.removeEventListener('pointerdown', onDown, true);
      fang.dispose();
    };
  }, [fang, shellRef, canvas]);

  // Wechselt die Welt in eine Zeiger-Ansicht, wird die Maus freigegeben; kehrt sie zurück, fängt der nächste Klick wieder.
  useEffect(() => {
    if (!fangErlaubt) fang.freigeben();
    else if (vollbildMausEnabled() && mausfangStandard()) fang.bereitStellen();
  }, [fang, fangErlaubt]);

  useEffect(() => {
    const sync = () => {
      setNativ(fsElement() === seite());
    };
    sync();
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, sync);
    return () => {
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
      const res = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.();
      if (res === undefined && !el.requestFullscreen) setRueckfall(true);
      else void Promise.resolve(res).catch(() => setRueckfall(true));
    } catch {
      setRueckfall(true);
    }
  }, [shellRef, nativ, rueckfall]);

  const toggleMaus = useCallback(() => {
    if (!erlaubtRef.current) return;
    if (fang.zustand === 'gefangen' || fang.zustand === 'angefragt') {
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

  const mausMoeglich =
    typeof document !== 'undefined' &&
    'pointerLockElement' in document &&
    fangErlaubt &&
    (typeof matchMedia !== 'function' || matchMedia('(pointer: fine)').matches);
  return { vollbild: nativ || rueckfall, rueckfall, maus: fang.zustand === 'gefangen', mausZustand: fang.zustand, mausMeldung: fang.meldung, mausMoeglich, toggleVollbild, toggleMaus };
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
  const items: ImmersionMenuItem[] = [{ id: 'vollbild', label: 'Vollbild', checked: vm.vollbild, onToggle: () => vm.toggleVollbild(), attrs: { 'data-vollbild': '' } }];
  if (vm.mausMoeglich) {
    items.push({
      id: 'maus',
      label: vm.mausZustand === 'gefangen' ? 'Maus freigeben (Esc)' : vm.mausZustand === 'angefragt' ? 'Maus wird gefangen …' : 'Maus fangen',
      hint:
        vm.mausZustand === 'bereit' || vm.mausZustand === 'fehler'
          ? vm.mausMeldung || 'Maus frei – Klick ins Spiel fängt sie wieder.'
          : `${mausHinweis}. Esc gibt sie frei, ein Klick ins Spiel fängt sie wieder.`,
      onSelect: () => vm.toggleMaus(),
      attrs: { 'data-maus-fangen': '', 'data-maus-zustand': vm.mausZustand },
    });
  }
  return items;
}
