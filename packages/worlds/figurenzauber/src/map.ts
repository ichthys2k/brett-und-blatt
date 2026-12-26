import type { Vec3 } from './types';

/** Fester Kasten: Mitte (`x`, `z`), Unterkante `y`, Breite `w`, Höhe `h`, Tiefe `d` (Meter). */
export interface FzBox {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** Aussehen (nur Client), etwa `mauer`, `fels`, `holz`. */
  look?: string;
  /** Wandverhalten der Bewegung (nur Client): Wandlauf, kein Wandsprung, keine Kante. */
  wall?: { run?: boolean; noJump?: boolean; noLedge?: boolean };
  /** Trampolin: Absprunggeschwindigkeit (m/s), sobald man daraufsteigt (nur Client). */
  bounce?: number;
}

/** Leiter; `n` zeigt waagerecht von der Leiterwand weg (fehlt: aus dem anliegenden Kasten gerechnet). */
export interface FzLadder extends FzBox {
  n?: Vec3;
}

export interface FzSpot {
  pos: Vec3;
  radius: number;
}

/** Tür oder Tor, das geschlossen die Sicht versperrt. Ohne `plate` und `timer` bleibt es zu. */
export interface FzDoor {
  id: string;
  box: FzBox;
  /** Offen, solange eine lebende Figur auf der Platte steht. */
  plate?: FzSpot;
  /** Zweite Platte auf der anderen Seite, wirkt wie `plate`. */
  back?: FzSpot;
  /** Zeitschalter: Nach dem Verlassen der Platte bleibt die Tür noch so lange offen. */
  holdMs?: number;
  /** Geht im Takt auf und zu, gerechnet ab Serverzeit 0. */
  timer?: { openMs: number; closedMs: number };
  /** Fährt beim Öffnen nach oben (Fallgatter) statt in den Boden. */
  lift?: boolean;
}

/** Winde mit Trittplatte: Nach allen Siegeln öffnet das Ausgangstor, solange alle Winden zugleich besetzt sind. */
export interface FzWinch extends FzSpot {
  id: string;
  name: string;
}

/** Stromschalter: legt den Strom vom Licht auf den Aufzug (dämmrig, zeitlich begrenzt) und wieder zurück. */
export interface FzPower extends FzSpot {
  darkMs: number;
  /** Pause, bevor der Schalter nach dem Zurückspringen wieder greift. */
  cooldownMs: number;
}

/** Aufzug: eine Plattform, die nur bei umgelegtem Schalter zwischen `box` (unten) und `top` (Unterkante oben) pendelt. */
export interface FzLift {
  id: string;
  box: FzBox;
  top: number;
  /** Ein Umlauf: halb oben, halb unten. */
  periodMs: number;
}

/** Geheimweg nur für Verwandler: von einem Ende zum anderen, an beiden Enden hörbar. */
export interface FzSecret {
  id: string;
  a: Vec3;
  b: Vec3;
}

export type FzNoise = 'duct' | 'spring' | 'tiles' | 'secret';

/** Bereich, dessen Betreten man hört (Spur). */
export interface FzTrace {
  id: string;
  box: FzBox;
  noise: FzNoise;
}

export interface FzMap {
  id: string;
  name: string;
  bounds: { min: Vec3; max: Vec3 };
  /** Boden, Wände, Podeste: versperren die Sicht; der Client nutzt sie auch als Kollision. */
  solids: readonly FzBox[];
  spawns: readonly Vec3[];
  seals: readonly { id: string; pos: Vec3 }[];
  exit: FzSpot & { gate: FzBox; lift?: boolean };
  winches?: readonly FzWinch[];
  /** Kletterbereiche (nur für den Client). */
  ladders?: readonly FzLadder[];
  /** Unsichtbare Grenzen gegen Abstürze: nur Kollision im Client, sie versperren keine Sicht. */
  barriers?: readonly FzBox[];
  /** Kriechgänge samt Vorraum (nur Client): Mit Finger bedient duckt sich die Figur dort von selbst. */
  crawls?: readonly FzBox[];
  /** Rundendauer, falls länger als üblich. */
  playMs?: number;
  doors?: readonly FzDoor[];
  power?: FzPower;
  lifts?: readonly FzLift[];
  secrets?: readonly FzSecret[];
  traces?: readonly FzTrace[];
}
