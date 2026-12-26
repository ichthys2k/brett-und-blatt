import type { AbilityDef, HeroDef, HeroStatsBase } from '../heroKit';
import type { Area, AreaKind, ArenaKindId, ArenaState, Hero, HeroStats, Leap, Shot, Thing, Unit } from '../types';

/*
 * Vertrag einer Figur mit eigener Datei: Daten, Symbole, Wirkung, Bot und die Haken der stillen Fähigkeit. Alles bis auf
 * `def`, `icons`, `cast`, `bot` und `crowd` ist freiwillig. Die Regeln bleiben frei von three.js und React.
 */

export type SlotIndex = 0 | 1 | 2 | 3;

/** Aussehen fliegender Dinge (Nummer in `THROW_LOOKS`). */
export const LOOK = { schnee: 0, wasser: 1, karte: 2, wuerfel: 3, herz: 4, brezel: 5 } as const;

export interface CastAim {
  x?: number;
  z?: number;
  id?: number;
}

/** Was ein Wurf aus freier Hand zusätzlich kann. */
export interface LineOptions {
  pierce?: boolean;
  push?: number;
  slow?: number;
  slowT?: number;
  weich?: number;
  /** So lange steht der Getroffene fest (s). */
  fest?: number;
  /** Drehung gegen die Zielrichtung (Radiant). */
  yaw?: number;
  r?: number;
  size?: number;
  /** Flugweite (sonst die Reichweite der Fähigkeit). */
  left?: number;
}

export interface CastContext {
  s: ArenaState;
  h: Hero;
  slot: SlotIndex;
  rank: number;
  def: AbilityDef;
  aim: CastAim;
  /** Zielpunkt und Einheitsrichtung dorthin. */
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** Zahl der Fähigkeit mit Geschick (siehe `power`). */
  P: (key: string) => number;
  line: (look: number, speed: number, amt: number, over?: LineOptions) => Shot;
}

export interface BotContext {
  s: ArenaState;
  h: Hero;
  /** Gegnerischer Held im Visier oder `null`; `d` ist der Abstand zu ihm. */
  t: Hero | null;
  d: number;
  foes: readonly Hero[];
  pals: readonly Hero[];
  /** Gerade auf dem Rückzug. */
  back: boolean;
  /** Der nasseste aus Figur und Freunden in 8 m. */
  weak: Hero;
  home: readonly [number, number];
  can: (slot: SlotIndex) => boolean;
  cast: (slot: SlotIndex, aim?: CastAim) => boolean;
  /** Gegner im Umkreis. */
  inside: (r: number) => number;
  aimAt: (t: Hero, delay: number) => { x: number; z: number };
}

/** Flächenwirkung je Schritt; `false` entfernt die Fläche (`a.t` ist schon heruntergezählt). */
export type AreaStep = (s: ArenaState, a: Area, dt: number, src: Hero | null) => boolean;

export interface HeroModule {
  def: HeroDef & { base: HeroStatsBase };
  /** Symbole für Q, W, E, R: Zeichenpfade (24 × 24, Strichstärke 2). */
  icons: readonly [string, string, string, string];
  cast: (c: CastContext) => void;
  bot: (b: BotContext) => void;
  /** Welche Fähigkeit der Bot auf eine dichte Helfergruppe wirft. */
  crowd: SlotIndex | null;
  /** Geht die Fähigkeit hier gerade nicht? */
  blocked?: (s: ArenaState, h: Hero, slot: number) => boolean;
  /** Diese Fähigkeit macht nicht wieder sichtbar. */
  quiet?: readonly SlotIndex[];
  land?: (s: ArenaState, h: Hero, leap: Leap) => void;
  step?: (s: ArenaState, h: Hero, dt: number) => void;
  stats?: (h: Hero, out: HeroStats & { guard: number }) => void;
  /** Jemand aus dem Team (auch die Figur selbst) hat eine Fähigkeit eingesetzt. */
  teamCast?: (s: ArenaState, me: Hero, caster: Hero, slot: number) => void;
  /** Anteil (0 bis 1), um den Bremsen und Schieben schwächer wirken. */
  resist?: (h: Hero) => number;
  /** Diese Fähigkeit erfährt das andere Team nicht (kein Ereignis). */
  secret?: readonly SlotIndex[];
  /** Spürt Gegner in diesem Umkreis (m), auch versteckte. */
  senses?: number;
  /** Anteil der Nässe, der bei diesem Werfer ankommt (Schutz von einer Seite). */
  guardFrom?: (s: ArenaState, me: Hero, src: Unit) => number;
  /** Gerade so sehen alle die Figur (auf dem Turm, unter der Erde). */
  look?: (h: Hero) => ArenaKindId | null;
  /** Der Bot bleibt stehen, wo er ist. */
  holds?: (s: ArenaState, h: Hero) => boolean;
  /** Die Figur wirft gerade einen Schneeball; Rückgabe: Faktor für seine Nässe. */
  threw?: (s: ArenaState, h: Hero, target: Unit) => number;
  /** Die Figur macht eine gegnerische Figur nass; Rückgabe: Faktor für die Nässe. */
  dealt?: (s: ArenaState, h: Hero, target: Hero) => number;
  /** Irgendwer hat eine Fähigkeit eingesetzt, die diese Figur mitbekommt. */
  anyCast?: (s: ArenaState, me: Hero, caster: Hero, slot: number) => void;
  /** Ein eigener Ball trifft auf ein Hindernis; `true`: Er fliegt weiter. `step` = zuletzt geflogene Strecke. */
  bounce?: (s: ArenaState, shot: Shot, step: number) => boolean;
  /** Die anderen sehen den Stand der Trockenheit nicht. */
  veiled?: boolean;
  areas?: Partial<Record<AreaKind, AreaStep>>;
  /** Ein Schritt eines eigenen Dings (Lebenszeit ist schon heruntergezählt); `false` räumt es ab. */
  thing?: (s: ArenaState, thing: Thing, owner: Hero, dt: number) => boolean;
}
