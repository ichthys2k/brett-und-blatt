import type { FreezeState } from './frost';
import type { CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import type { RngState } from '@brett-und-blatt/engine';
import type { Area, Box, MapSpec } from './map';
import type { ItemType, Rarity } from './items';
import type { ModeId } from './tuning';

/* Spielstand als reines JSON; `stepRound` ändert ihn an Ort und Stelle. */

/** 8 gibt es nur in der Arena: zwei Teams mit 16 Plätzen. */
export type SquadSize = 1 | 2 | 4 | 8;
export type BotLevelId = 'leicht' | 'mittel' | 'schwer';
export type Phase = 'lobby' | 'flight' | 'play' | 'over';
export type FigureState = 'ship' | 'gliding' | 'up' | 'snowed' | 'out';
/** Feste Zeig-Zeichen; es gibt keinen Freitext. */
export type PingKind = 'hier' | 'dahin' | 'gesehen' | 'hilfe';
export const PING_KINDS: readonly PingKind[] = ['hier', 'dahin', 'gesehen', 'hilfe'];
/** Feste Sätze fürs eigene Squad (`FigureInput.say` ist die Nummer). Es gibt keinen Freitext. */
export const PHRASES: readonly string[] = ['Hierhin!', 'Ich brauche Kakao.', 'Vorsicht!', 'Tau mich auf!', 'Danke!'];

export interface Vec2 {
  x: number;
  z: number;
}

export interface ThrowInput {
  /** Gierwinkel: 0 = nach -z, positiv = nach rechts (+x). */
  yaw: number;
  pitch: number;
  /** 0..1. */
  power: number;
}

/** Eingabe einer Figur für genau einen Schritt. `move`, `pack` und `thaw` gelten, solange sie geschickt werden. */
export interface FigureInput {
  move?: Vec2;
  /** Rennen, solange gehalten. */
  sprint?: boolean;
  /** Ducken, solange gehalten. */
  duck?: boolean;
  /** Zähler der Sprünge: Jeder neue Wert ist ein Tastendruck (bleibt stehen, damit auch eine verlorene Nachricht ihn nicht verschluckt). */
  hop?: number;
  /** Zähler der Hechtsprünge, wie `hop`; beim Hängen und auf der Leiter lässt er los. */
  dive?: number;
  /** Sprungtaste noch gehalten: Wer früh loslässt, springt flacher. */
  jumpHeld?: boolean;
  look?: number;
  throw?: ThrowInput;
  catch?: boolean;
  pack?: boolean;
  /** Platz der Leiste (0–5). */
  use?: number;
  /** Diesen Platz der Leiste (0–5) auf den Boden legen. */
  drop?: number;
  /** Voller Beutel: den Fund in Griffweite gegen den einfachsten Gegenstand tauschen. Aufheben selbst geht von allein. */
  swap?: boolean;
  /** Helfen: eingeschneites Mitglied auftauen oder am Lagerfeuer eine Mütze einlösen. */
  thaw?: boolean;
  /** Auf den Schlitten in Reichweite steigen oder von ihm herunter. */
  ride?: boolean;
  /** Absprung aus dem Luftschiff mit Zielpunkt; im Gleitflug ein neuer Zielpunkt (Lenken). */
  jump?: Vec2;
  ping?: Vec2 & { kind: PingKind };
  /** Fester Satz aus `PHRASES`. */
  say?: number;
}

export type Inputs = Readonly<Record<number, FigureInput | undefined>>;

export interface Slot {
  type: ItemType;
  rarity: Rarity;
  /** Stückzahl; beim Regenschirm die Treffer, die er noch abhält. */
  count: number;
}

/** Laufender Schwung einer Figur (Bewegungskern wie in den 3D-Welten); fehlt, solange sie ruhig steht. */
export interface Motion {
  vx: number;
  vy: number;
  vz: number;
  air?: boolean;
  /** Restzeit in ms, in der ein Sprung trotz verlassener Kante noch zählt bzw. ein zu früher gemerkt bleibt. */
  coyote?: number;
  buffer?: number;
  /** Sprung schon abgekürzt (Taste losgelassen). */
  cut?: boolean;
  /** Kante, Leiter, Hecht, Rolle und Bauchrutschen; fehlt, solange nichts davon läuft. */
  k?: Kletter;
}

/** Teilzustände des Bewegungskerns, die von Schritt zu Schritt gelten. */
export type Kletter = Pick<CharacterMotionState, 'dive' | 'ledge' | 'ladder' | 'crouch' | 'wall' | 'glide'> & { slide?: boolean };

/** Sichtbare Haltung, die die übrigen Geräte sehen müssen; die Reihenfolge ist Teil des Netzformats. */
export const POSES = ['hang', 'mantle', 'ladder', 'dive', 'roll', 'slide', 'chute'] as const;
export type Pose = (typeof POSES)[number];

export interface Figure {
  id: number;
  /** Kennung des Menschen oder leer (Bot). */
  by: string;
  squad: number;
  state: FigureState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  motion?: Motion;
  duck?: boolean;
  pose?: Pose;
  /** Zuletzt verbrauchter Hechtzähler (`FigureInput.dive`). */
  dived?: number;
  /** Zuletzt verbrauchter Sprungzähler (`FigureInput.hop`). */
  hop?: number;
  warmth: number;
  /** Treffer, die die Kleidung noch abfängt. */
  clothing: number;
  balls: number;
  bar: (Slot | null)[];
  /** Platz des gewählten Wurfgeräts bzw. der Ballart; -1 = Hand bzw. normaler Schneeball. */
  gear: number;
  ammo: number;
  /** Platz des aufgespannten Regenschirms; -1 = keiner. */
  shield: number;
  cooldown: number;
  packT: number;
  catchT: number;
  catchCooldown: number;
  using: { slot: number; t: number } | null;
  slowT: number;
  springT: number;
  /** Restzeit, bis eine eingeschneite Figur ausscheidet. */
  snowT: number;
  thaw: { by: number; t: number } | null;
  redeemT: number;
  /** Mützen ausgeschiedener Mitglieder (Figuren-Nummern), die diese Figur trägt. */
  caps: number[];
  coldT: number;
  /** Gleitflug von `f…` nach `t…` (Höhen absolut), Zeit, Dauer, Tempo und übrige Gleitweite. */
  glide: { fx: number; fy: number; fz: number; tx: number; ty: number; tz: number; t: number; d: number; v: number; left: number } | null;
  /** Restzeit, bis der Gleitschirm wieder trägt. */
  gliderT: number;
  pingT: number;
  /** Schlitten, auf dem die Figur sitzt; -1 = keiner. Ihr Zustand bleibt dabei `up`. */
  sled: number;
  /** Restzeit der Benommenheit nach einem Rempler (kostet keine Wärme). */
  dazeT: number;
  /** Eigene Werte; es wird nirgends festgehalten, wer wen getroffen hat. */
  hits: number;
  thawed: number;
  /** Nur in der Arena: wie oft diese Figur jemanden eingeschneit hat, und Restzeit ihres Schutzes nach der Rückkehr. */
  score?: number;
  guardT?: number;
}

export type SledKind = 'rodel' | 'hoerner';

export interface Sled {
  id: number;
  kind: SledKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Tempo in Fahrtrichtung (m/s). */
  v: number;
  /** Figuren auf dem Schlitten; die erste lenkt. */
  riders: number[];
}

export interface Squad {
  id: number;
  /** Platzierung, 0 = noch dabei. */
  place: number;
}

export interface GroundItem {
  id: number;
  /** `cap` ist die Mütze eines ausgeschiedenen Mitglieds. */
  type: ItemType | 'cap';
  rarity: Rarity;
  count: number;
  x: number;
  z: number;
  /** Höhe, wenn der Gegenstand nicht auf dem Gelände liegt (im Haus, auf dem Turm). */
  y?: number;
  /** Abgelegt von dieser Figur und noch in ihrer Nähe: Sie hebt es nicht von selbst wieder auf. */
  left?: number;
  /** Nur bei Mützen: Figur, der sie gehört. */
  owner?: number;
}

export interface Ball {
  id: number;
  squad: number;
  thrower: number;
  kind: 'snow' | 'ice' | 'slush' | 'powder';
  splash: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  steps: number;
  /** Völkerball: aus dem Außenstreifen geworfen. */
  outer?: true;
}

export interface Storm {
  /** Index in den Sturmschritten der Spielart (`modeTune(mode).storm`); gleich der Länge, wenn alles zugezogen ist. */
  step: number;
  stage: 'wait' | 'shrink' | 'done';
  /** Restzeit der Stufe. */
  t: number;
  x: number;
  z: number;
  r: number;
  /** Faktor auf alle Warte- und Zuziehzeiten (größere Karten: mehr Zeit). */
  k: number;
  from: { x: number; z: number; r: number };
  next: { x: number; z: number; r: number };
}

export interface Drop {
  id: number;
  x: number;
  z: number;
  /** Zeitpunkt (Spielphase), ab dem der Ballon sinkt. */
  at: number;
  state: 'planned' | 'falling' | 'landed';
  t: number;
}

export interface Cloud {
  x: number;
  z: number;
  /** Fußhöhe, wenn sie nicht auf dem Gelände liegt (Obergeschoss, Dach). */
  y?: number;
  t: number;
}

export interface Ping {
  squad: number;
  by: number;
  x: number;
  z: number;
  kind: PingKind;
  t: number;
}

export interface Say {
  squad: number;
  by: number;
  phrase: number;
  t: number;
}

/** Geräuschmarke eines Glöckchens: lockt Bots und ist in Hörweite auf der Karte zu sehen. */
export interface Bell {
  squad: number;
  x: number;
  z: number;
  t: number;
}

export interface RoundStats {
  /** Ausgeschiedene nach Ursache der letzten verlorenen Wärme. */
  outByStorm: number;
  outBySnow: number;
  returns: number;
}

export interface RoundState {
  seed: string;
  rng: RngState;
  map: MapSpec;
  /** Teil der Karte, in dem gespielt wird; außerhalb herrscht von Anfang an Sturm. */
  area: Area;
  squadSize: SquadSize;
  mode: ModeId;
  /** Gemeinsam gegen Bots: Die ersten so vielen Squads sind ein Team. Sonst 0. */
  allies: number;
  /** Nur „Einfrieren und Auftauen“: Stand der Durchgänge. */
  freeze?: FreezeState;
  botLevel: BotLevelId;
  tick: number;
  phase: Phase;
  /** Sekunden in der aktuellen Phase. */
  phaseT: number;
  ship: { fx: number; fz: number; tx: number; tz: number; x: number; y: number; z: number };
  storm: Storm;
  figures: Figure[];
  squads: Squad[];
  items: GroundItem[];
  balls: Ball[];
  sleds: Sled[];
  walls: Box[];
  clouds: Cloud[];
  drops: Drop[];
  pings: Ping[];
  says: Say[];
  bells: Bell[];
  nextId: number;
  /** Sieger-Squad; `null` während der Runde und wenn das Team gegen die Bots verloren hat. */
  winner: number | null;
  stats: RoundStats;
}
