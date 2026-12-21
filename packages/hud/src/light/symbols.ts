/*
 * Symbolsatz „Befehle“ (Strategie-UI S1 #2127): Strichsymbole für Fußleiste und Schnellring, 24 × 24, Strichstärke 2,
 * gerundete Enden, ohne Schrift. Später kommen dieselben Namen als Aufkleber (Comic-Satz) dazu; die Namen bleiben.
 * Gewaltfrei: keine Waffen, kein Schlagen, kein Zerstören – „entfernen“ ist ein Besen.
 */
import type { HudIcon } from './items';

const P: Readonly<Record<string, string>> = {
  /** Zeiger / Auswählen */
  auswaehlen: '<path d="M6 3l12 9-5.5 1 3 6-2.5 1.2-3-6L6 18z"/>',
  /** Hinbewegen */
  gehen: '<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>',
  anhalten: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  sammeln: '<path d="M5 10h14l-1.5 9h-11z"/><path d="M9 10a3 3 0 0 1 6 0"/>',
  bauen: '<path d="M4 20h16M7 20V10l5-5 5 5v10"/><path d="M10 20v-5h4v5"/>',
  reparieren: '<path d="M14 6a4 4 0 0 0 4 4l-9 9a2 2 0 0 1-3-3l9-9a4 4 0 0 0-1-1z"/>',
  /** Haus, Straße, Gelände, Vorlage */
  haus: '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
  strasse: '<path d="M8 3L5 21M16 3l3 18"/><path d="M12 5v3M12 11v3M12 17v3"/>',
  flaeche: '<rect x="4" y="5" width="16" height="14" rx="1.5" stroke-dasharray="3 2.5"/><path d="M9 12h6M12 9v6"/>',
  gelaende: '<path d="M3 19l6-9 4 5 3-4 5 8z"/><circle cx="17" cy="6" r="1.8"/>',
  vorlage: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4v-1h6v1M8.5 10h7M8.5 14h7"/>',
  /** Fabrik */
  foerderband: '<rect x="3" y="9" width="18" height="6" rx="3"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
  maschine: '<rect x="4" y="8" width="16" height="11" rx="2"/><path d="M8 8V5h4v3M16 12v3"/>',
  lager: '<path d="M4 8l8-4 8 4v11H4z"/><path d="M9 19v-6h6v6"/>',
  /** Allgemein */
  loeschen: '<path d="M4 20l7-7M9 6l9 9-3 3H9L5 14z"/>',
  zurueck: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 8"/>',
  vor: '<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0 0 8"/>',
  drehen: '<path d="M19 12a7 7 0 1 1-2.5-5.4"/><path d="M19 4v4h-4"/>',
  kopieren: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  pipette: '<path d="M14 5l5 5M16.5 2.5l5 5-3 3-5-5z"/><path d="M13 8l-8 8v3h3l8-8"/>',
  karte: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  ebenen: '<path d="M12 4l9 5-9 5-9-5z"/><path d="M3 14l9 5 9-5"/>',
  ruf: '<path d="M5 17V9l8-4v12z"/><path d="M13 8h6M13 14h6M13 11h7"/>',
  stern: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.2 6L12 16.7 6.5 19.6l1.2-6L3.2 9.4l6.1-.8z"/>',
  gruppe: '<circle cx="8" cy="9" r="2.5"/><circle cx="16" cy="9" r="2.5"/><path d="M3 19c0-3 2-5 5-5s5 2 5 5M13 14c3 0 6 1 6 5"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
};

/** Alle Namen des Satzes. */
export const SYMBOL_NAMES = Object.keys(P) as readonly string[];
export type SymbolName = keyof typeof P;

/** Das Strichsymbol als SVG-Text (Strichfarbe `color`). */
export function symbolSvg(name: string, color = '#000'): string {
  const body = P[name];
  if (!body) throw new Error(`Unbekanntes Befehlssymbol „${name}“`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

/** Symbol als `HudIcon` (Bild aus Datenadresse, ohne Netz), als Maske: Es nimmt die Textfarbe der Umgebung an. */
export function symbolIcon(name: string): HudIcon {
  return { kind: 'image', mask: true, src: `data:image/svg+xml;utf8,${encodeURIComponent(symbolSvg(name))}` };
}
