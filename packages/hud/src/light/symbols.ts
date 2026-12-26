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
  kreuz: '<path d="M6 6l12 12M18 6L6 18"/>',
  lupe: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>',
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
  /** Strategie-Spiele (21.12.2026): Vorräte, Gebäude, Figuren, Fähigkeiten, Ausrüstung, Teamzeichen. */
  farbe: '<path d="M12 3c3.5 4.6 6 8 6 11.2a6 6 0 0 1-12 0C6 11 8.5 7.6 12 3z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>',
  holz: '<ellipse cx="6.5" cy="12" rx="3" ry="5"/><path d="M6.5 7H18c1.7 0 3 2.2 3 5s-1.3 5-3 5H6.5"/><path d="M6.5 10.5v3M13 11h4"/>',
  plaetze: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><circle cx="12" cy="12.5" r="2"/><path d="M8.5 20c.3-2.7 1.6-3.8 3.5-3.8s3.2 1.100 3.5 3.8"/>',
  uhr: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  trocken: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.100 2.100M16.6 16.6l2.100 2.100M5.3 18.7l2.100-2.100M16.6 7.400l2.100-2.100"/>',
  nass: '<path d="M8 3c2.2 3 4 5.2 4 7.2a4 4 0 0 1-8 0C4 8.2 5.8 6 8 3z"/><path d="M16.5 11c1.900 2.6 3.5 4.5 3.5 6.3a3.5 3.5 0 0 1-7 0c0-1.8 1.6-3.7 3.5-6.3z"/>',
  pinsel: '<path d="M20 3l-9 9"/><path d="M9.5 11l3.5 3.5-2 2c-1 1-2.5 1-3.5 0s-1-2.5 0-3.5z"/><path d="M7.5 16.5C6 19 5 20 3 20.5c1-1.5 1-3 2-4.5"/>',
  muehle: '<path d="M9 21l1.5-10h3L15 21z"/><path d="M12 9.5L5 4M12 9.5L19 4M12 9.5L18 15M12 9.5L6 15"/><circle cx="12" cy="9.5" r="1.5"/>',
  huette: '<path d="M3 20L12 5l9 15z"/><path d="M10 20v-4a2 2 0 0 1 4 0v4M12 5V3"/>',
  werkstatt: '<path d="M13 4l7 7-3 3-7-7z"/><path d="M11.5 10.5L4 18a1.8 1.8 0 0 0 2.5 2.5l7.5-7.5"/>',
  brunnen: '<path d="M4 14h16l-2 6H6z"/><path d="M12 14V6M12 6C9 3 6 5 6 10M12 6c3-3 6-1 6 4"/>',
  burg: '<path d="M5 21V4h3v3h2.5V4h3v3H16V4h3v17z"/><path d="M10 21v-4a2 2 0 0 1 4 0v4M9 11h.01M15 11h.01"/>',
  bauer: '<circle cx="12" cy="7" r="3.5"/><path d="M9.5 11h5M10.5 11c0 4-1.5 5.5-3 7h9c-1.5-1.5-3-3-3-7M6 21h12"/>',
  laeufer: '<circle cx="12" cy="3.5" r="1"/><path d="M12 5c3.5 2.5 5 5 5 7.5 0 2-1.5 3.5-3 4h-4c-1.5-.5-3-2-3-4C7 10 8.5 7.5 12 5z"/><path d="M13.5 8.5l-3 4M6 21h12M8.5 18.5h7"/>',
  bube: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M14 8v6.5a2.5 2.5 0 0 1-5 0M11.5 8h5"/>',
  springer: '<path d="M7 21h11M8 18h9c0-6-1-12-7-14l-.5-1.5L8 5 4 11l1.5 2.5L10 12c0 2.5-2 3.5-2 6z"/><path d="M10 8h.01"/>',
  turm: '<path d="M6 8V4h3v2h2V4h2v2h2V4h3v4l-2 2v7l2 2v2H6v-2l2-2v-7z"/><path d="M8 10h8M8 17h8"/>',
  dame: '<path d="M5 18L3.5 8l4.5 4 4-7 4 7 4.5-4L19 18z"/><path d="M5 21h14"/><path d="M3.5 6.5h.01M12 3h.01M20.5 6.5h.01"/>',
  keks: '<path d="M12 3a9 9 0 1 0 9 9 3.5 3.5 0 0 1-4-4 3.5 3.5 0 0 1-5-5z"/><path d="M8.5 9h.01M9 15h.01M14 13h.01M14.5 17h.01"/>',
  bude: '<path d="M4 4h16l1 5a2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0z"/><path d="M5 11.5V21h14v-9.5M5 16h14"/>',
  formen: '<circle cx="10" cy="14" r="7"/><path d="M18 3v8M14 7h8"/>',
  schneeball: '<circle cx="13" cy="11" r="7.5"/><path d="M10 9a3.5 3.5 0 0 1 3-2.5M3 17h4M4 20.5h6M2.5 13.5h2"/>',
  schild: '<path d="M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  herz: '<path d="M12 20C5 15.5 3 12 3 8.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.8c0 3.2-2 6.7-9 11.2z"/>',
  konfetti: '<path d="M4 20l5-11 6 6z"/><path d="M13 5l1 2M18 4l-1.5 3M20 11l-3 .5M19 17h2M11 3h.01M21 7h.01M7 4h.01"/>',
  wuerfel: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"/>',
  wetter: '<circle cx="9" cy="8" r="3"/><path d="M9 2v1.5M3 8h1.5M4.8 3.8l1 1M13.2 3.8l-1 1"/><path d="M8 20h9a3.5 3.5 0 0 0 .5-7 5 5 0 0 0-9.5 1.5A2.8 2.8 0 0 0 8 20z"/>',
  sonne: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  sonnenaufgang: '<path d="M7 17a5 5 0 0 1 10 0M2 17h3M19 17h3M5.5 10.5l2 2M18.5 10.5l-2 2M4 21h16M12 10V3M9 6l3-3 3 3"/>',
  sonnenuntergang: '<path d="M7 17a5 5 0 0 1 10 0M2 17h3M19 17h3M5.5 10.5l2 2M18.5 10.5l-2 2M4 21h16M12 3v7M9 7l3 3 3-3"/>',
  mond: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  wolke: '<path d="M7 18h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 18z"/>',
  nebel: '<path d="M4 7h13M7 11h14M3 15h13M8 19h11"/>',
  regen: '<path d="M7 14h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 14z"/><path d="M8 17l-1.5 4M13 17l-1.5 4M18 17l-1.5 4"/>',
  flocke: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  schmetterling: '<path d="M12 8v11M12 9C9 3 2 4 3.500 10c.8 3 4 3 6 2.500-4 .5-5 5-2 6.500s4-2 4.500-5M12 9c3-6 10-5 8.500 1-.8 3-4 3-6 2.500 4 .5 5 5 2 6.500s-4-2-4.500-5M10 4l2 3 2-3"/>',
  rauch: '<path d="M8 21c-3-3 3-5 0-9s2-6 1-9M15 21c-3-3 3-5 0-9s2-6 1-9"/>',
  vogel: '<path d="M16 7h.01M3 20l9-9a5 5 0 0 1 8.500-4L22 8l-2 1.500c0 6-4 9.500-9 9.500H5zM13 19v3M9 19v3"/>',
  note: '<circle cx="7" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path d="M10 18V5l10-2v13"/>',
  frosch: '<circle cx="7.500" cy="8" r="3"/><circle cx="16.500" cy="8" r="3"/><path d="M4.500 9C1 14 4 20 12 20s11-6 7.500-11M8 15c2.500 2 5.500 2 8 0"/>',
  pfote: '<circle cx="6.500" cy="10" r="2"/><circle cx="10" cy="6" r="2"/><circle cx="14" cy="6" r="2"/><circle cx="17.500" cy="10" r="2"/><path d="M12 11c-3 0-6 4-5.500 6.500S10 19 12 19s5 1 5.500-1.500S15 11 12 11z"/>',
  welle: '<path d="M2 9c2.5-3 5-3 7.5 0s5 3 7.5 0c1.5-1.8 3-2.3 5-1.5M2 16c2.5-3 5-3 7.5 0s5 3 7.5 0c1.5-1.8 3-2.3 5-1.5"/>',
  rutsche: '<path d="M4 4c3 0 4 2 6 6s4 8 10 8M4 4v17M4 10h6M4 15h8M3 21h18"/>',
  tarnung: '<circle cx="12" cy="7" r="3.5" stroke-dasharray="2.2 2.8"/><path d="M5 21c0-5 3-8 7-8s7 3 7 8" stroke-dasharray="2.8 2.8"/>',
  sprung: '<path d="M4 18C5 8 15 5 19 15"/><path d="M14.5 14l4.8 2.2 1.7-5"/><path d="M3 21h4M17 21h4"/>',
  rochade: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
  mauer: '<path d="M3 6h18v12H3zM3 10h18M3 14h18M9 6v4M15 6v4M6 10v4M12 10v4M18 10v4M9 14v4M15 14v4"/>',
  karten: '<rect x="9" y="4" width="10" height="15" rx="2" transform="rotate(10 14 11.5)"/><path d="M8.5 6L5 7a1.5 1.5 0 0 0-1 2l3.5 11a1.5 1.5 0 0 0 2 1l3.5-1"/><path d="M14 9l2 2.5-2 2.5-2-2.5z"/>',
  fahne: '<path d="M6 21V3M6 4h13l-3.5 4.5L19 13H6M3 21h6"/>',
  schneemann: '<circle cx="12" cy="16" r="5"/><circle cx="12" cy="7.5" r="3.5"/><path d="M8.5 5h7M10 5V2.5h4V5M12 14.5h.01M12 17.5h.01M7.5 13L3 11M16.5 13L21 11"/>',
  ping: '<path d="M12 21c-4-5-6-8-6-11a6 6 0 0 1 12 0c0 3-2 6-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
  sprechblase: '<path d="M4 5h16v11h-9l-5 4v-4H4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/>',
  sammelpunkt: '<path d="M7 21V3M7 4h11l-3 4 3 4H7"/><path d="M21 17h-9M15 14l-3 3 3 3"/>',
  formation: '<circle cx="12" cy="5" r="2"/><circle cx="7" cy="12" r="2"/><circle cx="17" cy="12" r="2"/><circle cx="3.5" cy="19" r="2"/><circle cx="12" cy="19" r="2"/><circle cx="20.5" cy="19" r="2"/>',
  held: '<circle cx="12" cy="9" r="4"/><path d="M5 21c0-4.5 3-6.5 7-6.5s7 2 7 6.5"/><path d="M8 4l1.5 1.5L12 2.5l2.5 3L16 4"/>',
  fernrohr: '<path d="M3 11l12-6 3 6-12 6z"/><path d="M15 5l4-1.5 3 6-4 1.5M10 15l-3 6M11 15l3 6"/>',
  schuhe: '<path d="M7 4v8l-2.5 3V19h15a2.5 2.5 0 0 0-2.5-4l-4-1-1-3V4z"/><path d="M4.5 19v2h15v-2M7 8h3"/>',
  muetze: '<path d="M5 17v-4a7 7 0 0 1 14 0v4"/><rect x="4" y="16" width="16" height="4" rx="2"/><circle cx="12" cy="4" r="2"/>',
  handschuh: '<path d="M7 17V7a3.5 3.5 0 0 1 3.5-3.5h1A3.5 3.5 0 0 1 15 7v4l1.5-1.5a2 2 0 0 1 3 3L16 17z"/><path d="M7 17h9v4H7z"/>',
  tee: '<path d="M5 10h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 12h2a2.5 2.5 0 0 1 0 5h-2.5M8 3c-1 1.5 1 2.5 0 4M12 3c-1 1.5 1 2.5 0 4"/>',
  schal: '<path d="M6 5c2 3 10 3 12 0l1 4c-2 4-12 4-14 0z"/><path d="M13 12v9h5l-1-9.5M13 18h5"/>',
  laterne: '<path d="M9 7h6l2 10H7zM8 20h8M9 17l-1 3M15 17l1 3M10 7a2 3 0 0 1 4 0M12 4V2.5"/><path d="M12 10c1.5 1.8 1.5 4 0 4s-1.5-2.2 0-4z"/>',
  schlitten: '<path d="M4 10h13v3H4zM6 13v4M15 13v4"/><path d="M3 18h14c3 0 4-2 4-4s-2-3-3-1.5"/>',
  karo: '<path d="M12 3l8 9-8 9-8-9z"/><path d="M12 8l3.5 4-3.5 4-3.5-4z"/>',
  /** Welt-Editor (22.12.2026): Auswahl bearbeiten, Menü, Teilen. */
  glaetten: '<path d="M3 14c3-6 6-6 9 0s6 6 9 0"/><path d="M3 20h18"/>',
  einebnen: '<path d="M3 15h18M3 19h18"/><path d="M12 4v7M8 8l4 4 4-4"/>',
  rampe: '<path d="M3 19h18V7z"/>',
  boden: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 12c4-3 6 3 10 0s4-1 6 0"/>',
  hoeher: '<path d="M12 20V6M6 12l6-6 6 6"/><path d="M5 21h14"/>',
  tiefer: '<path d="M12 4v14M6 12l6 6 6-6"/><path d="M5 3h14"/>',
  groesser: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5M11 8v6M8 11h6"/>',
  kleiner: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5M8 11h6"/>',
  dach: '<path d="M2.5 15L12 6l9.5 9"/><path d="M5.5 12.500L12 6.500l6.500 6"/>',
  entgruppieren: '<circle cx="7" cy="9" r="2.5"/><circle cx="17" cy="9" r="2.5"/><path d="M3 19c0-3 2-5 4-5M17 14c2 0 4 2 4 5M10 20l4-4"/>',
  original: '<path d="M4 12a8 8 0 1 0 2.5-5.800"/><path d="M4 4v4h4"/><circle cx="12" cy="12" r="1.500"/>',
  vollbild: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  menue: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  teilen: '<circle cx="6" cy="12" r="2.500"/><circle cx="18" cy="6" r="2.500"/><circle cx="18" cy="18" r="2.500"/><path d="M8.200 10.800l7.600-3.600M8.200 13.200l7.600 3.600"/>',
  laden: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M4 20h16"/>',
  speichern: '<path d="M12 15V4M7 9l5-5 5 5"/><path d="M4 20h16"/>',
  hilfe: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 1-1 1.700M12 17h.01"/>',
  teile: '<path d="M4 8l8-4 8 4v9l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v9"/>',
  stadt: '<path d="M4 20V9l5-3v14M9 20V4l6 3v13M15 20v-9l5 2v7M3 20h18"/>',
  ausprobieren: '<path d="M7 4l13 8-13 8z"/>',
  blatt: '<path d="M5 19C3.5 10 9 4 20 4c.5 10-5 16-15 15z"/><path d="M4 20c3-5 7-8.5 11-11"/>',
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

/** Farbe und Fläche je Symbol im Aussehen „Sticker“; ohne Eintrag wird die Linie selbst farbig. */
const STICKER: Readonly<Record<string, readonly [string, string]>> = {
  formen: ['#dff1fb', '<circle cx="10" cy="14" r="7"/>'],
  sprung: ['#f0b429', ''],
  schneeball: ['#dff1fb', '<circle cx="13" cy="11" r="7.5"/>'],
  schild: ['#4caf6a', '<path d="M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/>'],
  lager: ['#c98d54', '<path d="M4 8l8-4 8 4v11H4z"/>'],
  sprechblase: ['#5b93e0', '<path d="M4 5h16v11h-9l-5 4v-4H4z"/>'],
  ping: ['#e8862e', '<path d="M12 21c-4-5-6-8-6-11a6 6 0 0 1 12 0c0 3-2 6-6 11z"/>'],
  karte: ['#fbf0d6', '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/>'],
};

/** Teile eines Symbols für die Sticker-Fassung: Farbe, Flächen, Linien. */
export function symbolSticker(name: string): readonly [string, string, string] | null {
  const lines = P[name];
  if (!lines) return null;
  const [color, fills] = STICKER[name] ?? ['#f0b429', ''];
  return [color, fills, lines];
}

/** Symbol als `HudIcon` (Bild aus Datenadresse, ohne Netz), als Maske: Es nimmt die Textfarbe der Umgebung an. */
export function symbolIcon(name: string): HudIcon {
  return { kind: 'image', mask: true, symbol: name, src: `data:image/svg+xml;utf8,${encodeURIComponent(symbolSvg(name))}` };
}
