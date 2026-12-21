import type { BotLevel, Formation, PingKind } from '@brett-und-blatt/strategie/light';

/*
 * Farbenland (RTS): Arten, Befehle und Rahmen. Vertrag zwischen den Regeln (`sim.ts`, `game.ts`) und der Ansicht (`ui/`).
 * Reine Daten, keine Logik. Regeln in Worten: docs/spiele/strategie-spiele.md.
 */

export const MAP_SIZE = 64;
export const UNIT_KINDS = ['bauer', 'laeufer', 'bube', 'springer', 'turmwagen', 'dame'] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];
export const BUILDING_KINDS = ['haus', 'huette', 'muehle', 'werkstatt', 'brunnen', 'burg'] as const;
export type BuildingKind = (typeof BUILDING_KINDS)[number];
export const RESOURCE_KINDS = ['farbblume', 'baum'] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];
/** `ActorRow.kind` ist der Index in dieser Liste. */
export const ACTOR_KINDS = [...UNIT_KINDS, ...BUILDING_KINDS, ...RESOURCE_KINDS] as const;
export type LandActorKind = (typeof ACTOR_KINDS)[number];

export const UPGRADES = ['pinsel', 'schuhe', 'handtuch'] as const;
export type UpgradeId = (typeof UPGRADES)[number];

export interface UnitDef {
  name: string;
  plural: string;
  /** Ein Satz für den Hinweis am Knopf. */
  text: string;
  color: number;
  wood: number;
  supply: number;
  /** Sekunden in der Reihe. */
  train: number;
  /** Meter je Sekunde. */
  speed: number;
  /** Trockenheit. */
  dry: number;
  r: number;
  height: number;
  sight: number;
  /** Farbspur beim Gehen (Halbmesser, 0 = keine). */
  paint: number;
  /** Wasserwurf: Menge, Sekunden zwischen zwei Würfen, Reichweite, Halbmesser des Platschers. */
  splash: { power: number; every: number; range: number; radius: number } | null;
  /** Farbkraft je Sekunde beim Umfärben fremder Gebäude. */
  recolor: number;
  /** Höchstzahl je Team. */
  max?: number;
}

export interface BuildingDef {
  name: string;
  text: string;
  color: number;
  wood: number;
  /** Sekunden mit einem Bauern (mehr Bauern bauen schneller). */
  build: number;
  /** Felder je Kante. */
  cells: number;
  height: number;
  /** Farbkraft: Bei null wechselt das Gebäude das Team. */
  hold: number;
  sight: number;
  supply: number;
  trains: readonly UnitKind[];
  needs?: BuildingKind;
  /** Bauern geben hier ab. */
  dropOff: boolean;
}

export interface UpgradeDef {
  name: string;
  text: string;
  color: number;
  wood: number;
  time: number;
}

export type LandTheme = 'wiese' | 'herbst' | 'strand';
export interface LandOptions {
  /** Rundenlänge in Minuten. */
  minutes: 6 | 12;
  bots: BotLevel;
  land: LandTheme;
}

export type LandAbility =
  /** Springer: Satz über Hindernisse. */
  | 'sprung'
  /** Dame: Farbregen an einem Ort. */
  | 'farbregen';

/** `u` = Nummern der Figuren (höchstens 80), `q` hängt den Befehl an die Kette an. */
export type LandCommand =
  | { c: 'go'; u: number[]; x: number; z: number; q?: boolean; f?: Formation }
  /** Hinlaufen und unterwegs alles Fremde nass machen bzw. umfärben („Vorrücken“). */
  | { c: 'advance'; u: number[]; x: number; z: number; q?: boolean; f?: Formation }
  /**
   * Ziel mit Bedeutung: fremde Figur = nass machen, fremdes Gebäude = umfärben, eigenes unfertiges oder angeknabbertes Gebäude
   * = bauen/reparieren, Rohstoff = sammeln, eigenes Haus/Mühle mit Last = abgeben, eigener Brunnen/Dame = folgen und trocknen.
   */
  | { c: 'use'; u: number[]; id: number; q?: boolean }
  /** Hin und her zwischen hier und dort, unterwegs färben. */
  | { c: 'patrol'; u: number[]; x: number; z: number }
  | { c: 'stop'; u: number[] }
  /** Stehen bleiben und nur in Reichweite werfen. */
  | { c: 'hold'; u: number[] }
  /** Heim zum Trocknen. */
  | { c: 'home'; u: number[] }
  /** Bauern suchen selbst den nächsten Rohstoff (fehlt `k`: was knapper ist). */
  | { c: 'gather'; u: number[]; k?: ResourceKind }
  | { c: 'ability'; u: number[]; a: LandAbility; x: number; z: number }
  /** `x`, `z` = Mitte des Gebäudes; gerade Kantenlängen liegen auf Feldgrenzen (`snapBuilding`). */
  | { c: 'build'; u: number[]; b: BuildingKind; x: number; z: number; q?: boolean }
  | { c: 'train'; id: number; k: UnitKind; n?: number }
  | { c: 'upgrade'; id: number; k: UpgradeId }
  /** Letzten bzw. n-ten Auftrag der Reihe streichen (Vorräte kommen zurück); an einer Baustelle den Bau. */
  | { c: 'cancel'; id: number; n?: number }
  | { c: 'rally'; id: number; x: number; z: number; t?: number }
  | { c: 'ping'; k: PingKind; x: number; z: number }
  | { c: 'phrase'; i: number };

/** Was eine eigene Figur gerade tut (Anzeige, untätige Bauern). */
export const DUTIES = ['frei', 'gehen', 'vor', 'sammeln', 'abgeben', 'bauen', 'nass', 'faerben', 'heim', 'halten', 'streife'] as const;
export type Duty = (typeof DUTIES)[number];

export type LandWin = 'flaeche' | 'vorsprung' | 'gleich';

export interface LandFrame {
  /** Rahmennummer. */
  n: number;
  /** Spielzeit und Länge in Sekunden. */
  t: number;
  len: number;
  /** Eigenes Team. */
  team: 1 | 2;
  /** `packActors`: alles Sichtbare; fremde Gebäude und Rohstoffe auch aus der Erinnerung. */
  a: string;
  /**
   * Zusatz je eigener Figur, die von `frei` abweicht: [id, Duty-Index, Last 0–6, Art der Last 0/1 (Farbe/Holz), Abklingzeit in s].
   */
  u: number[][];
  /** Eigene Gebäude mit Reihe: [id, Fortschritt 0–100, …Reihe (Einheiten 0–5, Verbesserungen 10–12)]. */
  q: number[][];
  /** Sammelpunkte eigener Gebäude: [id, x·10, z·10]. */
  r: number[][];
  /** Farbe, Holz, belegte Plätze, Plätze, Farbe je Minute. */
  v: [number, number, number, number, number];
  /** Fertige Verbesserungen (Index in `UPGRADES`). */
  up: number[];
  /** Fläche in Promille der färbbaren Felder: Brett, Blatt. */
  s: [number, number];
  /** Sekunden, die ein Team schon 70 % hält: [Team oder 0, Sekunden]. */
  k: [number, number];
  /** Bodenfarbe: Teil `i` von `GROUND_PARTS` (Zeilenblock) als `packGrid`. */
  g: { i: number; d: string };
  /** Nebel des Teams, jeder dritte Rahmen, halbe Auflösung 32 × 32 (`packGrid`). */
  f?: string;
  /** Wirkungen der letzten 0,8 s, laufende Nummer zuerst (siehe `LAND_FX`); nur Sichtbares. */
  fx: number[][];
  /** Meldungen des Teams der letzten 2 s: [Nummer, Art (`LAND_NEWS`), x·10, z·10, Zusatz]. */
  m: number[][];
  /** Zeichen und Sätze des Teams: [Nummer, Art, x·10, z·10, Platz in der Aufstellung] bzw. [Nummer, Satz, Platz]. */
  p: number[][];
  h: number[][];
  /** Unerledigte Befehlsketten eigener Figuren in Auswahlgröße: [id, x·10, z·10, x·10, z·10 …] (höchstens 30 Figuren, 6 Punkte). */
  w: number[][];
  over: { winner: 0 | 1 | 2; why: LandWin } | null;
}

export const GROUND_PARTS = 4;

/** Wirkungen: [n, Code, …]; Orte ×10. */
export const LAND_FX = {
  /** x, z, tx, tz, Dauer·100, Team, Größe·10 */
  wurf: 0,
  /** x, z, Halbmesser·10, Team */
  platsch: 1,
  /** x, z, Halbmesser·10, Team: Farbe spritzt */
  farbe: 2,
  /** x, z, tx, tz, Team: Springer setzt über */
  sprung: 3,
  /** x, z, Halbmesser·10, Dauer·10, Team: Farbregen */
  regen: 4,
  /** x, z, Team: Gebäude fertig oder umgefärbt */
  fertig: 5,
  /** x, z: trocken geworden */
  trocken: 6,
} as const;

/** Meldungen; Texte macht die Ansicht (`newsText`). */
export const LAND_NEWS = {
  /** Eigene Figuren werden nass gemacht. */
  figuren: 0,
  /** Eigenes Gebäude wird umgefärbt; Zusatz = Gebäudeart. */
  gebaeude: 1,
  /** Eigenes Gebäude verloren; Zusatz = Art. */
  verloren: 2,
  /** Fremdes Gebäude gewonnen; Zusatz = Art. */
  gewonnen: 3,
  /** Gebäude fertig; Zusatz = Art. */
  gebaut: 4,
  /** Figur fertig; Zusatz = Art. */
  figur: 5,
  /** Verbesserung fertig; Zusatz = Index. */
  besser: 6,
  /** Plätze reichen nicht. */
  plaetze: 7,
  /** Zusatz: 0 Farbe, 1 Holz fehlt. */
  vorrat: 8,
  /** Rohstoff in der Nähe erschöpft; Zusatz 0 Blumen, 1 Bäume. */
  leer: 9,
  /** Letzte Minute. */
  minute: 10,
  /** Ein Team hält 70 %; Zusatz = Team. */
  vorsprung: 11,
  /** Bau hier nicht möglich. */
  bauplatz: 12,
} as const;
