/*
 * Leichter Teil der Klötzchen-Figur (#1587) ohne three.js: WebGL-Prüfung und Wahl der Qualität. Die Web-App lädt nur
 * diesen Teil sofort; `FigureStage` (mit three.js) kommt erst über `React.lazy`.
 */

/** Hart (Handy, nur Umriss) oder rund (starke Geräte), wie im Konzept entschieden. */
import { DEMO_STYLE_IDS, isDemoStyle, type DemoStyleId } from './demo/stile';

export { DEMO_STYLES, DEMO_STYLE_IDS, isDemoStyle, type DemoStyleId } from './demo/stile';
export type Figure3dQuality = 'einfach' | 'schoen';

let webglSupport: boolean | undefined;

/** WebGL verfügbar? Sonst bleibt die 2D-Figur. Geprüft wird nur einmal: Jede Probe kostet einen der wenigen WebGL-Kontexte des Browsers. */
export function canUseWebGL(): boolean {
  if (webglSupport !== undefined) return webglSupport;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    webglSupport = !!gl;
    // Den Probe-Kontext gleich wieder freigeben.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

/** Rund nur mit feinem Zeiger, breitem Fenster und mindestens sechs Kernen; sonst hart. */
export function figure3dQuality(): Figure3dQuality {
  if (typeof window === 'undefined') return 'einfach';
  const fine = window.matchMedia?.('(pointer: fine)').matches === true;
  const wide = window.innerWidth >= 900;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? 2 : 2;
  return fine && wide && cores >= 6 ? 'schoen' : 'einfach';
}

/*
 * Figurstil (#1851): Die Klötzchen-Figur bleibt Standard; wählbar sind stattdessen die 16 Kenney „Mini Characters“
 * (CC0, Paket `mini-characters` im Kenney-Baukasten). Welche der 16 es ist, folgt allein aus dem Figurtext des Passes
 * (`kenneyFigureFor`), damit jeder überall gleich aussieht. Der Stil gilt je Gerät (Adresse `?figurstil=kenney` vor
 * dem gespeicherten Wert unter `brett-und-blatt:figurstil`) und wird nur von der Web-App über `initFigureStyle`
 * eingeschaltet; die VR-App und alle anderen Nutzer von `buildFigure3d` bleiben bei den Klötzchen.
 *
 * „Klötzchen 2.0“ (`kloetzchen2`, von Cornelius am 28.12.2026 gewählt) ist zunächst nur über die Adresse
 * `?figurstil=kloetzchen2` zu sehen: derselbe Bauplan und dieselbe gespeicherte Figur, feiner gezeichnet (Tuschekontur,
 * Gesicht mit 32 × 32 Bildpunkten) und mittelalterlich gekleidet.
 */
export type FigureStyle = 'kloetzchen' | 'kloetzchen2' | 'kenney' | DemoStyleId;

export const FIGURE_STYLE_KEY = 'brett-und-blatt:figurstil';
export const FIGURE_STYLES: readonly FigureStyle[] = ['kloetzchen', 'kloetzchen2', 'kenney', ...DEMO_STYLE_IDS];

/** Die 16 Modelle des Pakets `mini-characters` (Reihenfolge fest: sie bestimmt die Zuordnung aus dem Figurtext). */
export const KENNEY_FIGURE_IDS = [
  'female-a',
  'female-b',
  'female-c',
  'female-d',
  'female-e',
  'female-f',
  'male-a',
  'male-b',
  'male-c',
  'male-d',
  'male-e',
  'male-f',
  'male-g',
  'knight',
  'worker',
  'robot',
] as const;
export type KenneyFigureId = (typeof KENNEY_FIGURE_IDS)[number];

/** Liest einen Stilwert (`kenney`, `kloetzchen`, `kloetzchen2`; auch ohne Umlaut-Schreibweise); sonst `null`. */
export function parseFigureStyle(value: unknown): FigureStyle | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  if (isDemoStyle(v)) return v;
  if (v === 'kenney') return 'kenney';
  if (v === 'kloetzchen2' || v === 'klötzchen2') return 'kloetzchen2';
  if (v === 'kloetzchen' || v === 'klotzchen' || v === 'klötzchen' || v === 'kloetzchenfigur') return 'kloetzchen';
  return null;
}

/** Stil aus Adresse (Suchteil, dann Hash-Teil) vor dem gespeicherten Wert; Standard Klötzchen. Rein, ohne Browser. */
export function resolveFigureStyle(loc: { search?: string; hash?: string } | undefined, stored?: string | null): FigureStyle {
  const pick = (s: string | undefined): string | null => {
    if (!s) return null;
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('figurstil');
  };
  const fromUrl = loc ? parseFigureStyle(pick(loc.search) ?? pick(loc.hash)) : null;
  return fromUrl ?? parseFigureStyle(stored ?? null) ?? 'kloetzchen';
}

let currentStyle: FigureStyle = 'kloetzchen';

/** Stil, den `buildFigure3d` ohne eigene Angabe nimmt. */
export function figureStyle(): FigureStyle {
  return currentStyle;
}

export function setFigureStyle(style: FigureStyle): void {
  currentStyle = style;
}

/** Liest Adresse und Speicher dieses Geräts und stellt den Stil ein (einmal beim Start der Web-App). */
export function initFigureStyle(): FigureStyle {
  let stored: string | null = null;
  try {
    stored = typeof localStorage !== 'undefined' ? localStorage.getItem(FIGURE_STYLE_KEY) : null;
  } catch {
    stored = null;
  }
  currentStyle = resolveFigureStyle(typeof window !== 'undefined' ? window.location : undefined, stored);
  return currentStyle;
}

/** Speichert die Wahl dieses Geräts (`kloetzchen` löscht den Eintrag) und stellt sie ein. */
export function saveFigureStyle(style: FigureStyle): void {
  currentStyle = style;
  try {
    if (style === 'kloetzchen') localStorage.removeItem(FIGURE_STYLE_KEY);
    else localStorage.setItem(FIGURE_STYLE_KEY, style);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
}

/** Feste Kenney-Figur aus dem Figurtext (FNV-1a): gleicher Text, gleiche Figur, auf jedem Gerät. */
export function kenneyFigureFor(figureText: string): KenneyFigureId {
  let h = 2166136261;
  for (let i = 0; i < figureText.length; i += 1) h = Math.imul(h ^ figureText.charCodeAt(i), 16777619);
  return KENNEY_FIGURE_IDS[(h >>> 0) % KENNEY_FIGURE_IDS.length]!;
}
