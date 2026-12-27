import { symbolIcon, type HudIcon } from '@brett-und-blatt/hud/light';

import { HERO_MODULES } from '../helden';
import type { HeroId } from '../heroes';

/* Strichsymbole für Fähigkeiten, Ausrüstung und Zustände (24 × 24, Strichstärke 2, wie der Satz „Befehle“ im HUD). */

const draw = (body: string): HudIcon => ({
  kind: 'image',
  mask: true,
  src: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`)}`,
});

const OWN = {
  spritzer: draw('<path d="M4 20c1-4 3-6 6-7M4 20l-1-4M4 20h4"/><circle cx="13.5" cy="10" r="1.6"/><circle cx="18" cy="13" r="1.8"/><circle cx="17" cy="6" r="2"/><circle cx="10.5" cy="5.5" r="1.4"/><circle cx="20.5" cy="9" r=".8"/>'),
  galopp: draw('<path d="M7 5a5 5 0 0 0-2.500 4.500V14a7.500 7.500 0 0 0 15 0V9.500A5 5 0 0 0 17 5M7 5v3.500M17 5v3.500"/><path d="M8.200 13h.01M9.500 17h.01M14.500 17h.01M15.800 13h.01"/>'),
  dreisprung: draw('<path d="M2.500 17c1-7 5-7 6 0 1-7 5-7 6 0 .8-6 4-7 5.500-2.500"/><path d="M17.300 13.300l3.200 2 1.300-3.600"/><path d="M2 20.500h20"/>'),
  stampfer: draw('<path d="M12 3v9M8 8.500l4 4 4-4"/><path d="M4 16c2-1.500 4-1.500 5.500 0M14.500 16c1.500-1.500 3.500-1.500 5.500 0"/><path d="M2.500 20.500c3-2 6-2 9.500 0 3.500-2 6.500-2 9.500 0"/>'),
  faecher: draw('<path d="M12 21L4.500 8.500 8 6.500z"/><path d="M12 21L9.500 5h5z"/><path d="M12 21l7.500-12.500-3.500-2z"/>'),
  teppich: draw('<path d="M4 8h13v9H4zM17 8a2.500 2.500 0 0 1 0 9"/><path d="M4 8L2.500 6.500M4 12.500H2M4 17l-1.500 1.500M8 11.500h5M8 14h5"/>'),
  herzregen: draw('<path d="M7.500 11C4.500 9 3.500 7.500 3.500 6a2 2 0 0 1 4-.8 2 2 0 0 1 4 .8c0 1.500-1 3-4 5z"/><path d="M16.500 15c-3-2-4-3.500-4-5a2 2 0 0 1 4-.8 2 2 0 0 1 4 .8c0 1.500-1 3-4 5z"/><path d="M6 15v3M10 18v3M15 19v2"/>'),
  doppelwurf: draw('<rect x="3" y="9" width="10" height="10" rx="2.500"/><rect x="13" y="3" width="8" height="8" rx="2"/><path d="M6 12h.01M10 16h.01M17 7h.01"/>'),
  becher: draw('<path d="M5 6l2 15h10l2-15z"/><path d="M4 6h16M8 12h8"/><path d="M9 2.500h.01M14.500 3h.01"/>'),
  riesenwuerfel: draw('<path d="M12 2.500l8.500 4.700v9.600L12 21.500l-8.500-4.700V7.200z"/><path d="M3.500 7.200L12 12l8.500-4.800M12 12v9.500"/><path d="M12 7.200h.01M7.500 14h.01M16.500 13h.01M16.500 16.500h.01"/>'),
  platscher: draw('<path d="M12 3c2.500 3 3.500 4.500 3.500 6a3.500 3.500 0 0 1-7 0c0-1.500 1-3 3.500-6z"/><path d="M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0M6 14.500L4 12.500M18 14.500l2-2"/>'),
  grossewelle: draw('<path d="M2 19c4 0 4-14 12-14 4 0 6 2.500 6 5 0-1.500-1.500-2.500-3-2.500-2.500 0-4 2-4 4.500 0 4 4 7 9 7z"/><path d="M6 21.500h14"/>'),
  kessel: draw('<path d="M4 10h16l-1.500 9a2 2 0 0 1-2 1.500h-9a2 2 0 0 1-2-1.500z"/><path d="M3 10h18M9 3c-1 1.500 1 2.500 0 4M14 3c-1 1.500 1 2.500 0 4"/>'),
  pudelmuetze: draw('<path d="M5 17v-3a7 7 0 0 1 14 0v3"/><rect x="3.500" y="16" width="17" height="5" rx="2.500"/><circle cx="12" cy="4.500" r="2.500"/><path d="M8 16v5M12 16v5M16 16v5M8 11.500l2 2 2-2 2 2 2-2"/>'),
  wurfarm: draw('<path d="M5 20l5-5a4 4 0 0 0 1-3l-.5-4.500a2 2 0 0 1 4-.5l.5 3"/><circle cx="17" cy="6" r="3"/><path d="M9 20.500h8a3 3 0 0 0 3-3v-3a2 2 0 0 0-4 0"/>'),
  keksdose: draw('<rect x="5" y="9" width="14" height="12" rx="2"/><path d="M4 9h16V6H4zM9.500 6V4h5v2"/><circle cx="12" cy="15" r="3.200"/><path d="M11 14.500h.01M13 16h.01"/>'),
  langsam: draw('<path d="M4 17h13a3 3 0 0 0 3-3V9"/><path d="M6 17a5 5 0 1 1 9-3M10.500 12.500a1.500 1.500 0 1 0 1 2.500M20 9V6M20 9l-2-2.500"/>'),
  kamera: draw('<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4"/><circle cx="12" cy="12" r="3.500"/>'),
} as const;

const S = symbolIcon;
type FourIcons = readonly [HudIcon, HudIcon, HudIcon, HudIcon];
export const ABILITY_ICONS: Readonly<Record<HeroId, FourIcons>> = {
  // Figuren mit eigener Datei bringen ihre Zeichenpfade selbst mit.
  ...(Object.fromEntries(Object.entries(HERO_MODULES).map(([id, m]) => [id, m.icons.map(draw)])) as unknown as Record<keyof typeof HERO_MODULES, FourIcons>),
  roessel: [S('springer'), OWN.spritzer, OWN.galopp, OWN.dreisprung],
  bruno: [OWN.stampfer, S('mauer'), S('rochade'), S('burg')],
  herzeline: [S('herz'), OWN.faecher, OWN.teppich, OWN.herzregen],
  joker: [S('konfetti'), S('karten'), S('tarnung'), S('drehen')],
  wuerfel: [S('wuerfel'), OWN.becher, OWN.doppelwurf, OWN.riesenwuerfel],
  ente: [S('welle'), S('rutsche'), OWN.platscher, OWN.grossewelle],
};

export const ITEM_ICONS: Readonly<Record<string, HudIcon>> = {
  muetze: S('muetze'),
  pudelmuetze: OWN.pudelmuetze,
  handschuhe: S('handschuh'),
  wurfarm: OWN.wurfarm,
  schal: S('schal'),
  schuhe: S('schuhe'),
  schlitten: S('schlitten'),
  thermos: S('tee'),
  kessel: OWN.kessel,
  laterne: S('laterne'),
  keksdose: OWN.keksdose,
};

/** Zustände in der Reihenfolge von `BUFF_KINDS`. */
export const BUFF_ICONS: readonly HudIcon[] = [OWN.langsam, OWN.galopp, S('schild'), S('tarnung'), S('drehen'), S('burg'), S('tee'), S('tee'), S('keks'), S('stern'), S('tarnung'), S('ruf'), S('karten'), S('stern'), S('drehen'), OWN.galopp, S('schneemann'), S('tarnung'), S('burg'), S('mauer'), S('burg'), OWN.galopp, S('schneeball'), S('schild'), S('karten'), S('tarnung'), S('karten'), OWN.platscher, S('schneeball'), OWN.galopp, S('trocken'), S('schild'), S('schneemann')];
/** Zustände, die einen bremsen oder stören (rot umrandet). */
export const BUFF_BAD: readonly number[] = [0, 4, 11, 14, 17, 24, 25, 26, 27];

export const KAMERA_ICON = OWN.kamera;
export const ICON = {
  ball: S('schneeball'),
  keks: S('keks'),
  bude: S('bude'),
  haus: S('haus'),
  ruf: S('sprechblase'),
  team: S('gruppe'),
  fahne: S('fahne'),
  schneemann: S('schneemann'),
  trocken: S('trocken'),
  nass: S('nass'),
  stern: S('stern'),
} as const;
export const PING_ICONS: Readonly<Record<string, HudIcon>> = { hierhin: S('gehen'), achtung: S('ruf'), hilfe: S('trocken'), danke: S('herz') };
