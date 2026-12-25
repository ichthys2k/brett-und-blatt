/* Gewählte Grafikstufe (je Gerät), die Stufe der Automatik und die Bildraten-Anzeige. */
import { useSyncExternalStore } from 'react';
import { GRAFIK_WAHLEN, STUFEN, dprFuer, liesWahl, naechsteWahl, neuerRegler, zielFuer, type Geraet, type GrafikWahl, type Regler, type Stufe, type Ziel } from './stufen';

const SCHLUESSEL = 'brett-und-blatt:grafik';
const STUFE_SCHLUESSEL = 'brett-und-blatt:grafik-stufe';
const ANZEIGE_SCHLUESSEL = 'brett-und-blatt:grafik-bildrate';

const adresse = (): string => (typeof window === 'undefined' ? '' : window.location.hash);
/** `?grafik=…` übersteuert die Einstellung (Messungen und Fehlersuche). */
const ausAdresse = (): string | null => /[?&]grafik=(auto|sparsam|voll)\b/.exec(adresse())?.[1] ?? null;

function lies(schluessel: string): string | null {
  try {
    return localStorage.getItem(schluessel);
  } catch {
    return null;
  }
}

function merke(schluessel: string, wert: string): void {
  try {
    localStorage.setItem(schluessel, wert);
  } catch {
    // Ohne Speicher gilt die Wahl nur für diese Sitzung.
  }
}

function geraet(): Geraet {
  if (typeof window === 'undefined') return { handy: false, schwach: false };
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    handy: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    schwach: (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4,
  };
}

/** Ferngesteuerte Browser (Proben, Bildschirmfotos) rechnen ohne Grafikkarte: dort bleibt „Automatisch“ fest auf Stufe 2. */
const ferngesteuert = (): boolean => ausAdresse() !== 'auto' && typeof navigator !== 'undefined' && Boolean(navigator.webdriver);

export const ZIEL: Ziel = zielFuer(geraet());

function ersterRegler(): Regler {
  const gemerkt = Number(lies(STUFE_SCHLUESSEL) ?? NaN);
  const r = neuerRegler(ZIEL, Number.isInteger(gemerkt) && STUFEN[gemerkt] ? (gemerkt as Stufe) : null);
  if (ferngesteuert()) r.stufe = 2;
  return r;
}

export const regler: Regler = ersterRegler();
export const darfSelbstSchalten = (): boolean => !ferngesteuert();

export interface GrafikStand {
  wahl: GrafikWahl;
  /** Stufe, die gerade gilt. */
  stufe: Stufe;
  anzeige: boolean;
}

const gilt = (wahl: GrafikWahl): Stufe => (wahl === 'sparsam' ? 0 : wahl === 'voll' ? ZIEL.max : regler.stufe);

const ersteWahl = liesWahl(ausAdresse() ?? lies(SCHLUESSEL));
let stand: GrafikStand = { wahl: ersteWahl, stufe: gilt(ersteWahl), anzeige: /[?&]fps=1\b/.test(adresse()) || lies(ANZEIGE_SCHLUESSEL) === '1' };
const horcher = new Set<() => void>();

function setze(neu: Partial<GrafikStand>): void {
  stand = { ...stand, ...neu };
  for (const h of horcher) h();
}

export const grafikStand = (): GrafikStand => stand;

export function setzeGrafikWahl(wahl: GrafikWahl): void {
  merke(SCHLUESSEL, wahl);
  setze({ wahl, stufe: gilt(wahl) });
}

export function setzeAnzeige(anzeige: boolean): void {
  merke(ANZEIGE_SCHLUESSEL, anzeige ? '1' : '0');
  setze({ anzeige });
}

/** Die Automatik hat die Stufe geändert. */
export function meldeStufe(): void {
  merke(STUFE_SCHLUESSEL, String(regler.stufe));
  if (stand.wahl === 'auto') setze({ stufe: regler.stufe });
}

export function useGrafik(): GrafikStand & { sparsam: boolean; weite: number } {
  const s = useSyncExternalStore(
    (h) => {
      horcher.add(h);
      return () => void horcher.delete(h);
    },
    () => stand,
  );
  return { ...s, sparsam: s.stufe === 0, weite: STUFEN[s.stufe]!.weite };
}

/** Pixeldichte für `<Canvas dpr={…}>`. */
export function useGrafikDpr(): number {
  return dprFuer(useGrafik().stufe, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
}

const NAMEN: Record<GrafikWahl, string> = { auto: 'Automatisch', sparsam: 'Sparsam', voll: 'Voll' };

/** Die zwei Einträge fürs Weltmenü (Abschnitt „Ansicht“). */
export function useGrafikMenue() {
  const { wahl, stufe, anzeige } = useGrafik();
  return [
    {
      id: 'grafik',
      label: `Grafik: ${NAMEN[wahl]}`,
      hint:
        wahl === 'auto'
          ? `Passt die Details ans Gerät an (gerade Stufe ${stufe + 1} von ${ZIEL.max + 1})`
          : wahl === 'sparsam'
            ? 'Kürzere Sicht und weniger Bildpunkte, für einfache Geräte'
            : 'Höchste Details, auch wenn es ruckelt',
      onSelect: () => setzeGrafikWahl(naechsteWahl(wahl)),
      stay: true,
      attrs: { 'data-option': 'grafik' },
    },
    {
      id: 'bildrate',
      label: 'Bildrate anzeigen',
      pressed: anzeige,
      onSelect: () => setzeAnzeige(!anzeige),
      stay: true,
      attrs: { 'data-option': 'bildrate' },
    },
  ];
}

export { GRAFIK_WAHLEN };
