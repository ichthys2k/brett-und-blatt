import type { BuildingDef, BuildingKind, UnitDef, UnitKind, UpgradeDef, UpgradeId } from './types';

/* Werte von Farbenland. Ausgewogen über Bot-Runden (tests, docs/spiele/strategie-spiele.md). */

export const UNITS: Readonly<Record<UnitKind, UnitDef>> = {
  bauer: { name: 'Bauer', plural: 'Bauern', text: 'Sammelt Farbe und Holz, baut und bessert aus.', color: 40, wood: 0, supply: 1, train: 8, speed: 3.4, dry: 40, r: 0.42, height: 1.3, sight: 7, paint: 0, splash: null, recolor: 1.5 },
  laeufer: { name: 'Läufer', plural: 'Läufer', text: 'Schnell, sieht weit und zieht eine dünne Farbspur.', color: 50, wood: 0, supply: 1, train: 9, speed: 5.6, dry: 45, r: 0.4, height: 1.6, sight: 11, paint: 0.5, splash: null, recolor: 2 },
  bube: { name: 'Pinselbube', plural: 'Pinselbuben', text: 'Färbt breit und färbt fremde Gebäude um.', color: 60, wood: 10, supply: 1, train: 11, speed: 3.6, dry: 70, r: 0.45, height: 1.6, sight: 8, paint: 1.6, splash: { power: 4, every: 1.2, range: 1.5, radius: 0 }, recolor: 8 },
  springer: { name: 'Springer', plural: 'Springer', text: 'Wirft Wasserbälle und springt über Hindernisse.', color: 70, wood: 30, supply: 2, train: 14, speed: 4.8, dry: 90, r: 0.5, height: 1.7, sight: 9, paint: 0.5, splash: { power: 14, every: 1.4, range: 6, radius: 0 }, recolor: 2 },
  turmwagen: { name: 'Turmwagen', plural: 'Turmwagen', text: 'Langsam und standfest, färbt eine breite Bahn und schwappt Wasser.', color: 90, wood: 90, supply: 3, train: 20, speed: 2.3, dry: 200, r: 0.8, height: 1.9, sight: 8, paint: 2.6, splash: { power: 12, every: 2, range: 7.5, radius: 2.2 }, recolor: 6 },
  dame: { name: 'Dame', plural: 'Damen', text: 'Trocknet Freunde in der Nähe und lässt Farbe regnen. Nur eine je Team.', color: 150, wood: 100, supply: 4, train: 30, speed: 3.8, dry: 220, r: 0.55, height: 2, sight: 10, paint: 1.2, splash: { power: 16, every: 1.5, range: 5, radius: 0 }, recolor: 6, max: 1 },
};

export const BUILDINGS: Readonly<Record<BuildingKind, BuildingDef>> = {
  haus: { name: 'Haus', text: 'Hier wohnen alle, hier wird getrocknet und abgegeben. Lässt sich nicht umfärben.', color: 0, wood: 0, build: 0, cells: 4, height: 3.4, hold: 1000, sight: 10, supply: 8, trains: ['bauer', 'laeufer'], dropOff: true },
  huette: { name: 'Hütte', text: 'Sechs Plätze mehr für Figuren.', color: 0, wood: 30, build: 10, cells: 2, height: 1.9, hold: 120, sight: 5, supply: 6, trains: [], dropOff: false },
  muehle: { name: 'Farbmühle', text: 'Färbt ihr Umland, bringt Farbe und nimmt Lasten an.', color: 0, wood: 60, build: 15, cells: 3, height: 3.2, hold: 160, sight: 7, supply: 0, trains: [], dropOff: true },
  werkstatt: { name: 'Werkstatt', text: 'Hier entstehen Pinselbuben und Springer.', color: 40, wood: 80, build: 18, cells: 3, height: 2.6, hold: 220, sight: 7, supply: 0, trains: ['bube', 'springer'], dropOff: false },
  brunnen: { name: 'Brunnen', text: 'Spritzt fremde Figuren nass und trocknet eigene.', color: 20, wood: 70, build: 14, cells: 2, height: 1.8, hold: 200, sight: 9, supply: 0, trains: [], dropOff: false },
  burg: { name: 'Burg', text: 'Turmwagen, Dame und Verbesserungen. Braucht eine Werkstatt.', color: 120, wood: 120, build: 26, cells: 4, height: 4.6, hold: 320, sight: 9, supply: 0, trains: ['turmwagen', 'dame'], needs: 'werkstatt', dropOff: false },
};

export const UPGRADE_DEFS: Readonly<Record<UpgradeId, UpgradeDef>> = {
  pinsel: { name: 'Größere Pinsel', text: 'Alle Farbspuren werden breiter.', color: 100, wood: 60, time: 30 },
  schuhe: { name: 'Flinke Schuhe', text: 'Alle Figuren laufen 12 % schneller.', color: 80, wood: 80, time: 30 },
  handtuch: { name: 'Dicke Handtücher', text: 'Figuren vertragen ein Viertel mehr Wasser.', color: 80, wood: 100, time: 30 },
};

export const WELL = { power: 9, every: 1.1, range: 8, dries: 6, dryRange: 5 } as const;
export const QUEEN = { dries: 6, dryRange: 5, rainRadius: 5, rainRange: 10, rainCooldown: 35, rainSeconds: 4 } as const;
export const JUMP = { range: 5, cooldown: 10 } as const;
export const GATHER = { carry: 6, seconds: 3, bloom: 180, tree: 150 } as const;
export const MILL = { radius: 6, colorPerSecond: 0.5 } as const;
export const START = { color: 100, wood: 60, bauern: 5 } as const;
export const SUPPLY_MAX = 60;
export const QUEUE_MAX = 5;
export const LEAD = { share: 0.7, seconds: 20 } as const;
/** Bodenwirkung aufs Tempo. */
export const TERRAIN_SPEED = { own: 1.15, foe: 0.9 } as const;
