/* Gewählte Grafikstufe (je Gerät), die Stufe der Automatik und die Bildraten-Anzeige. */
import { useSyncExternalStore } from 'react';
import { BENCH } from './bench';
import { matteStoffe } from './matt';
import { GRAFIK_WAHLEN, STUFEN, dprFuer, istSparGeraet, liesWahl, naechsteWahl, neuerRegler, taktFuer, zielFuer, type Geraet, type GrafikWahl, type Regler, type Stufe, type Ziel } from './stufen';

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
    sparen: istSparGeraet(nav.userAgent, nav.deviceMemory),
  };
}

/** Ferngesteuerte Browser (Proben, Bildschirmfotos) rechnen ohne Grafikkarte: dort bleibt „Automatisch“ fest auf Stufe 2. */
const ferngesteuert = (): boolean => ausAdresse() !== 'auto' && typeof navigator !== 'undefined' && Boolean(navigator.webdriver);

const GERAET = geraet();
// `?glanz=1` lässt den Glanz zum Vergleichen an.
if (GERAET.sparen && !/[?&]glanz=1\b/.test(adresse())) matteStoffe();
export const ZIEL: Ziel = zielFuer(GERAET);
/** Einfaches Tablet oder Handy (`istSparGeraet`): Dort werden Figuren einfacher gebaut. */
export const sparGeraet = (): boolean => Boolean(GERAET.sparen);

/** `?takt=30` oder `?takt=frei` übersteuert die Grenze der Bildrate (Vergleich auf echten Geräten). */
const TAKT_ADRESSE = /[?&]takt=(\d{1,3}|frei)\b/.exec(adresse())?.[1];
const taktGilt = (wahl: GrafikWahl): number =>
  TAKT_ADRESSE !== undefined ? (TAKT_ADRESSE === 'frei' ? 0 : Number(TAKT_ADRESSE)) : BENCH || ferngesteuert() ? 0 : taktFuer(wahl, GERAET, ZIEL, regler.gedrosselt);

function ersterRegler(): Regler {
  if (BENCH) return neuerRegler(ZIEL);
  const gemerkt = Number(lies(STUFE_SCHLUESSEL) ?? NaN);
  const r = neuerRegler(ZIEL, Number.isInteger(gemerkt) && STUFEN[gemerkt] ? (gemerkt as Stufe) : null);
  if (ferngesteuert()) r.stufe = 2;
  return r;
}

export const regler: Regler = ersterRegler();
export const darfSelbstSchalten = (): boolean => !BENCH && !ferngesteuert();

export interface GrafikStand {
  wahl: GrafikWahl;
  /** Stufe, die gerade gilt. */
  stufe: Stufe;
  /** Höchste Bildrate, die gerade gilt (0 = keine Grenze). */
  takt: number;
  anzeige: boolean;
}

const gilt = (wahl: GrafikWahl): Stufe => (wahl === 'sparsam' ? 0 : wahl === 'voll' ? ZIEL.max : regler.stufe);

const ersteWahl = liesWahl(ausAdresse() ?? (BENCH ? 'auto' : lies(SCHLUESSEL)));
let stand: GrafikStand = { wahl: ersteWahl, stufe: gilt(ersteWahl), takt: taktGilt(ersteWahl), anzeige: /[?&]fps=1\b/.test(adresse()) || lies(ANZEIGE_SCHLUESSEL) === '1' };
const horcher = new Set<() => void>();

function setze(neu: Partial<GrafikStand>): void {
  stand = { ...stand, ...neu };
  for (const h of horcher) h();
}

export const grafikStand = (): GrafikStand => stand;

export function setzeGrafikWahl(wahl: GrafikWahl): void {
  merke(SCHLUESSEL, wahl);
  setze({ wahl, stufe: gilt(wahl), takt: taktGilt(wahl) });
}

export function setzeAnzeige(anzeige: boolean): void {
  merke(ANZEIGE_SCHLUESSEL, anzeige ? '1' : '0');
  setze({ anzeige });
}

/** Die Automatik hat die Stufe oder die Drosselung geändert. */
export function meldeStufe(): void {
  merke(STUFE_SCHLUESSEL, String(regler.stufe));
  if (stand.wahl === 'auto') setze({ stufe: regler.stufe, takt: taktGilt('auto') });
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
export function useGrafikDpr(scharf = false): number {
  const { stufe, wahl } = useGrafik();
  return dprFuer(stufe, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, !scharf && wahl !== 'voll' && Boolean(GERAET.sparen));
}

const NAMEN: Record<GrafikWahl, string> = { auto: 'Automatisch', sparsam: 'Sparsam', voll: 'Voll' };

/** Die zwei Einträge fürs Weltmenü (Abschnitt „Ansicht“). */
export function useGrafikMenue() {
  const { wahl, stufe, takt, anzeige } = useGrafik();
  return [
    {
      id: 'grafik',
      label: `Grafik: ${NAMEN[wahl]}`,
      hint:
        wahl === 'auto'
          ? `Passt die Details ans Gerät an (gerade Stufe ${stufe + 1} von ${ZIEL.max + 1}${takt ? `, höchstens ${takt} Bilder je Sekunde` : ''})`
          : wahl === 'sparsam'
            ? takt
            ? 'Kürzere Sicht, weniger Bildpunkte und höchstens 30 Bilder je Sekunde, damit das Gerät kühl bleibt'
            : 'Kürzere Sicht und weniger Bildpunkte, für einfache Geräte'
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
