/*
 * Klötzchen-Wesen (#2230, Etappe 1): Datentabelle, Gangarten, Verhalten und Netzform – ohne three, React und DOM.
 *
 * Ein Wesen ist ein Datensatz aus Quadern; ein neues kommt als Eintrag in `MOBS` dazu. Gerechnet wird nur auf dem Gerät,
 * das die Welt führt (`authority`), die anderen gleiten zu den zuletzt gemeldeten Lagen. Wechselt die Führung, rechnet das
 * nächste Gerät mit genau diesen Lagen weiter. Wesen ändern nie Blöcke und erzeugen nie Chunks. Ohne `MobNight` sind sie
 * friedlich (Etappe 1). Mit `MobNight` (Überlebensmodus, Etappe 2) entstehen sie nur im Dunkeln, laufen auf Personen im Dunkeln
 * zu, holen sichtbar aus und schubsen; ins Licht gehen sie nicht. Getroffen verlieren sie Mut und zerfallen zu Klötzchen.
 * Höhlenwesen (`cave`, Etappe 5) gibt es nur unter der Erde tiefer Welten (Generator-Version 3), dort auch bei Tag.
 */
import {
  BLOCK_ORE, BLOCK_WATER, LazyVoxelNavGrid, createNavAgent, gen2Column, getVoxelBlockDef, hashVoxelSeed, setNavMode, stepNavAgent, terrainHeightFor, waterLevelFor,
  type NavAgent, type Vec3, type VoxelBiome, type VoxelWorldGrid,
} from '@brett-und-blatt/welt3d/light';
import type { ItemKey } from './hud';
import { activeNest } from './nest';
import { hashText, hashUnit } from './tiere';

/** Ein Quader: Mitte (Füße des Wesens = 0, vorn = +Z), Größe in Blöcken, Farbe. */
export interface MobPart {
  at: readonly [number, number, number];
  size: readonly [number, number, number];
  color: string;
}

/** Gangart: eine Funktion bewegt alle Quader eines Wesens (`mobPartPose`). */
export type MobGait = 'huepfen' | 'dehnen' | 'schweben' | 'wippen' | 'watscheln' | 'blubbern' | 'flattern' | 'kullern' | 'graben' | 'glimmen';

/** Eigenart im Überlebensmodus (Etappe 4): ohne Angabe rempelt ein Wesen nur an. */
export type MobTrick =
  /** Bleibt kleben: wer angerempelt wird, geht kurz langsamer. */
  | 'kleben'
  /** Pustet weiter weg als ein gewöhnlicher Schubser. */
  | 'pusten'
  /** Steht getarnt und rollt aus einigen Blöcken Abstand geradeaus los. */
  | 'rollen'
  /** Wirft aus der Ferne (`wuerfe.ts`): Schneeball oder Schlamm. */
  | 'schneeball'
  | 'schlamm'
  /** Flattert über den Köpfen und stürzt im Bogen herab. */
  | 'stuerzen'
  /** Kullert los; die Punkte oben sind die Treffer, die noch fehlen. */
  | 'wuerfel'
  /** Wühlt sich als Erdhügel heran und taucht daneben auf; friedlich zeigt es zum nächsten Erz. */
  | 'graben'
  /** Lässt sich nur schubsen; nur Wasser löscht ihn. */
  | 'glut';

export interface MobDef {
  id: string;
  name: string;
  biomes: readonly VoxelBiome[];
  /** Lebt nur in den Höhlen tiefer Welten; mit Zahl nur bis zu dieser Höhe. */
  cave?: true | number;
  gait: MobGait;
  /** Tempo in Blöcken je Sekunde. */
  speed: number;
  /** Körper für die Wegfindung. */
  radius: number;
  height: number;
  /** So viele erscheinen zusammen (kleinste, größte Gruppe). */
  group: readonly [number, number];
  wanderRadius: number;
  /** Pause zwischen zwei Wegen in Sekunden. */
  pause: readonly [number, number];
  /** Mut des Wesens in Punkten; bei 0 zerfällt es zu Bröseln. */
  courage: number;
  /** Bis zu dieser Helligkeit (0–15) erscheint es im Überlebensmodus; 15 = auch bei Tag, Lampen und Feuer halten es trotzdem fern. */
  maxLight: number;
  trick?: MobTrick;
  /** So weit bemerkt es jemanden (sonst `MOB_HUNT_RANGE`). */
  notice?: number;
  /** Fund beim Auflösen: immer derselbe, kein Zufall. */
  drops: readonly { item: ItemKey; count: number }[];
  parts: readonly MobPart[];
}

const p = (x: number, y: number, z: number, w: number, h: number, d: number, color: string): MobPart => ({ at: [x, y, z], size: [w, h, d], color });
/** Freundliches Gesicht: zwei Augen und ein Lächeln auf der Vorderseite bei `z`. */
const face = (y: number, z: number, gap: number, s: number, ink = '#2e2622'): MobPart[] => [
  p(-gap, y, z, s, s * 1.4, 0.03, ink),
  p(gap, y, z, s, s * 1.4, 0.03, ink),
  p(0, y - s * 1.9, z, gap * 1.3, s * 0.55, 0.03, ink),
];

/**
 * Alle Wesen. Die Stelle in der Liste ist die Nummer im Netz: neue nur **anhängen**, nie umsortieren.
 * Höchstens `MOB_PARTS_MAX` Quader je Wesen (ein gemeinsames Netz für alle).
 */
export const MOBS: readonly MobDef[] = [
  {
    id: 'kruemling', name: 'Krümling', biomes: ['wiese'], gait: 'huepfen', speed: 1.5, radius: 0.3, height: 0.8, group: [2, 4], wanderRadius: 7, pause: [0.8, 3], courage: 4, maxLight: 7, drops: [{ item: 'broesel', count: 1 }],
    parts: [
      p(0, 0.3, 0, 0.5, 0.44, 0.44, '#e8bd78'), p(-0.27, 0.42, -0.04, 0.2, 0.22, 0.24, '#d9a55b'), p(0.27, 0.22, 0.04, 0.22, 0.2, 0.26, '#f0cd92'),
      p(0.15, 0.58, -0.08, 0.2, 0.16, 0.2, '#f3d7a4'), p(-0.12, 0.6, 0.06, 0.12, 0.12, 0.12, '#cf9648'), p(-0.14, 0.05, 0, 0.14, 0.1, 0.18, '#cf9648'), p(0.13, 0.05, 0, 0.14, 0.1, 0.18, '#cf9648'), ...face(0.38, 0.23, 0.1, 0.06),
    ],
  },
  {
    id: 'teigling', name: 'Teigling', biomes: ['wald', 'wiese'], gait: 'dehnen', speed: 0.9, radius: 0.35, height: 0.95, group: [1, 2], wanderRadius: 6, pause: [1.5, 5], courage: 8, maxLight: 7, trick: 'kleben', drops: [{ item: 'broesel', count: 2 }],
    parts: [
      p(0, 0.36, 0, 0.7, 0.72, 0.62, '#f0dfc0'), p(0, 0.79, 0, 0.5, 0.14, 0.44, '#f7ead2'), p(-0.4, 0.34, 0.04, 0.14, 0.26, 0.2, '#e6d0a9'),
      p(0.4, 0.34, 0.04, 0.14, 0.26, 0.2, '#e6d0a9'), p(-0.23, 0.36, 0.315, 0.1, 0.07, 0.02, '#eba99a'), p(0.23, 0.36, 0.315, 0.1, 0.07, 0.02, '#eba99a'), ...face(0.5, 0.32, 0.14, 0.08),
    ],
  },
  {
    id: 'mehlwolke', name: 'Mehlwolke', biomes: ['wiese', 'wald'], gait: 'schweben', speed: 1.2, radius: 0.35, height: 1.3, group: [1, 1], wanderRadius: 9, pause: [0.5, 2.5], courage: 5, maxLight: 7, trick: 'pusten', drops: [{ item: 'broesel', count: 1 }],
    parts: [
      p(0, 0.85, 0, 0.44, 0.38, 0.4, '#fbf8f1'), p(-0.3, 0.8, 0.02, 0.26, 0.24, 0.26, '#efe9dc'), p(0.3, 0.83, -0.02, 0.28, 0.26, 0.28, '#f4efe4'),
      p(0.08, 1.12, -0.04, 0.26, 0.2, 0.26, '#ffffff'), p(-0.14, 0.58, -0.06, 0.18, 0.14, 0.18, '#e8e1d2'), p(0.16, 0.5, 0, 0.12, 0.1, 0.12, '#efe9dc'), ...face(0.9, 0.21, 0.1, 0.06),
    ],
  },
  {
    id: 'frostling', name: 'Frostling', biomes: ['schnee'], gait: 'wippen', speed: 1.1, radius: 0.35, height: 1.25, group: [1, 3], wanderRadius: 7, pause: [1, 4], courage: 8, maxLight: 5, trick: 'schneeball', drops: [{ item: 'schnee', count: 2 }, { item: 'broesel', count: 1 }],
    parts: [
      p(0, 0.24, 0, 0.62, 0.48, 0.58, '#e9f4fb'), p(0, 0.65, 0, 0.48, 0.36, 0.46, '#d8ecf8'), p(0, 0.99, 0, 0.38, 0.32, 0.36, '#f3fafe'),
      p(0, 0.95, 0.27, 0.08, 0.08, 0.2, '#8fd0ee'), p(-0.12, 1.2, 0, 0.07, 0.14, 0.07, '#a9dcf3'), p(0.1, 1.21, -0.03, 0.08, 0.16, 0.08, '#8fd0ee'),
      p(-0.09, 1.05, 0.19, 0.05, 0.07, 0.03, '#27405a'), p(0.09, 1.05, 0.19, 0.05, 0.07, 0.03, '#27405a'), p(0, 0.86, 0.19, 0.13, 0.03, 0.03, '#27405a'),
    ],
  },
  {
    // Steht zwischen den Kakteen und fällt nicht auf, bis jemand nah kommt; dann rollt es los.
    id: 'kaktusigel', name: 'Kaktusigel', biomes: ['wueste'], gait: 'watscheln', speed: 1.1, radius: 0.35, height: 0.95, group: [1, 2], wanderRadius: 5, pause: [4, 10], courage: 7, maxLight: 15, trick: 'rollen', notice: 7,
    drops: [{ item: 'kaktus', count: 1 }, { item: 'broesel', count: 1 }],
    parts: [
      p(0, 0.42, 0, 0.6, 0.6, 0.6, '#8cc76f'), p(0, 0.42, 0, 0.7, 0.34, 0.44, '#a0d983'), p(0, 0.42, -0.02, 0.44, 0.74, 0.44, '#78b45c'),
      p(0, 0.86, -0.02, 0.18, 0.14, 0.18, '#e88bb0'), p(-0.38, 0.5, 0.06, 0.1, 0.07, 0.07, '#f3e7c4'), p(0.38, 0.5, 0.06, 0.1, 0.07, 0.07, '#f3e7c4'),
      p(-0.18, 0.62, -0.33, 0.07, 0.07, 0.1, '#f3e7c4'), p(0.18, 0.32, -0.33, 0.07, 0.07, 0.1, '#f3e7c4'), p(-0.2, 0.75, 0.1, 0.07, 0.1, 0.07, '#f3e7c4'), p(0.2, 0.75, 0.1, 0.07, 0.1, 0.07, '#f3e7c4'),
      ...face(0.5, 0.31, 0.12, 0.07),
    ],
  },
  {
    // Liegt bis zu den Augen im Morast und taucht auf, wenn jemand kommt.
    id: 'moorblubb', name: 'Moorblubb', biomes: ['sumpf'], gait: 'blubbern', speed: 0.8, radius: 0.4, height: 0.75, group: [1, 2], wanderRadius: 5, pause: [3, 8], courage: 9, maxLight: 15, trick: 'schlamm', notice: 9,
    drops: [{ item: 'gluehpilz', count: 1 }, { item: 'broesel', count: 1 }],
    parts: [
      p(0, 0.19, 0, 0.84, 0.38, 0.7, '#a39d5a'), p(0, 0.4, -0.04, 0.6, 0.12, 0.5, '#b8b56c'), p(-0.44, 0.1, 0.12, 0.18, 0.14, 0.3, '#8a854a'), p(0.44, 0.1, 0.12, 0.18, 0.14, 0.3, '#8a854a'),
      p(-0.2, 0.54, 0.16, 0.24, 0.24, 0.22, '#f4f1dc'), p(0.2, 0.54, 0.16, 0.24, 0.24, 0.22, '#f4f1dc'), p(-0.18, 0.54, 0.28, 0.11, 0.14, 0.03, '#2e2622'), p(0.18, 0.54, 0.28, 0.11, 0.14, 0.03, '#2e2622'),
      p(0, 0.2, 0.36, 0.36, 0.05, 0.03, '#2e2622'), p(-0.24, 0.24, 0.355, 0.1, 0.06, 0.02, '#d3c987'), p(0.24, 0.24, 0.355, 0.1, 0.06, 0.02, '#d3c987'), p(0.12, 0.48, -0.2, 0.14, 0.1, 0.14, '#8fd3f4'),
    ],
  },
  {
    // Unterwegs sieht man nur den Erdhügel (erster Quader); vor dem Schubser und beim Ausruhen schaut es heraus.
    id: 'stollenwuehler', name: 'Stollenwühler', biomes: [], cave: true, gait: 'graben', speed: 1.5, radius: 0.35, height: 0.95, group: [1, 2], wanderRadius: 7, pause: [2, 6], courage: 8, maxLight: 7, trick: 'graben',
    drops: [{ item: 'erz', count: 1 }, { item: 'broesel', count: 1 }],
    parts: [
      p(0, 0.09, 0, 0.8, 0.18, 0.72, '#7d6a55'), p(0, 0.42, 0, 0.5, 0.66, 0.46, '#8a7f8f'), p(0, 0.8, 0, 0.36, 0.16, 0.34, '#978c9c'), p(0, 0.46, 0.29, 0.22, 0.16, 0.18, '#eaa9a4'), p(0, 0.5, 0.39, 0.09, 0.08, 0.05, '#c9706f'),
      p(-0.34, 0.34, 0.14, 0.2, 0.3, 0.1, '#d9dde0'), p(0.34, 0.34, 0.14, 0.2, 0.3, 0.1, '#d9dde0'), p(-0.12, 0.66, 0.24, 0.06, 0.08, 0.03, '#2e2622'), p(0.12, 0.66, 0.24, 0.06, 0.08, 0.03, '#2e2622'), p(0, 0.32, 0.24, 0.14, 0.03, 0.03, '#2e2622'),
    ],
  },
  {
    // Zwei Spielkarten als Flügel (Quader 1 und 2), hoch über dem Boden.
    id: 'flatterkarte', name: 'Flatterkarte', biomes: [], cave: true, gait: 'flattern', speed: 1.7, radius: 0.3, height: 1.7, group: [1, 3], wanderRadius: 9, pause: [0.3, 1.5], courage: 4, maxLight: 7, trick: 'stuerzen',
    drops: [{ item: 'broesel', count: 2 }],
    parts: [
      p(0, 1.35, 0, 0.26, 0.28, 0.3, '#5c5470'), p(-0.4, 1.38, 0, 0.52, 0.04, 0.36, '#fbf7ec'), p(0.4, 1.38, 0, 0.52, 0.04, 0.36, '#fbf7ec'), p(-0.4, 1.38, 0, 0.16, 0.06, 0.16, '#cf4b4b'), p(0.4, 1.38, 0, 0.16, 0.06, 0.16, '#3a3550'),
      p(-0.09, 1.54, 0, 0.08, 0.12, 0.06, '#5c5470'), p(0.09, 1.54, 0, 0.08, 0.12, 0.06, '#5c5470'), ...face(1.4, 0.16, 0.07, 0.05, '#fff6d8'),
    ],
  },
  {
    // Quader 1 bis 6 sind die Punkte oben (`dicePose`).
    id: 'rollwuerfel', name: 'Rollwürfel', biomes: [], cave: true, gait: 'kullern', speed: 1.2, radius: 0.35, height: 0.8, group: [1, 2], wanderRadius: 7, pause: [1, 4], courage: 6, maxLight: 7, trick: 'wuerfel',
    drops: [{ item: 'pflaster', count: 2 }, { item: 'broesel', count: 1 }],
    parts: [
      p(0, 0.36, 0, 0.72, 0.72, 0.72, '#f6f1e4'), ...Array.from({ length: 6 }, () => p(0, 0.725, 0, 0.13, 0.03, 0.13, '#b23a3a')), ...face(0.46, 0.365, 0.14, 0.08),
      p(-0.365, 0.36, 0, 0.03, 0.13, 0.13, '#b23a3a'), p(0.365, 0.52, 0.16, 0.03, 0.13, 0.13, '#b23a3a'), p(0.365, 0.2, -0.16, 0.03, 0.13, 0.13, '#b23a3a'), p(0, 0.36, -0.365, 0.13, 0.13, 0.03, '#b23a3a'),
    ],
  },
  {
    // Kohlestück mit glühenden Fugen; die Farben ab Quader 2 leuchten (`glowOf`), ohne dass ein Licht dazukommt.
    id: 'glutling', name: 'Glutling', biomes: [], cave: 9, gait: 'glimmen', speed: 1, radius: 0.35, height: 0.95, group: [1, 1], wanderRadius: 6, pause: [1.5, 5], courage: 8, maxLight: 15, trick: 'glut',
    drops: [{ item: 'leuchtstein', count: 1 }, { item: 'broesel', count: 1 }],
    parts: [
      p(0, 0.38, 0, 0.62, 0.58, 0.58, '#3b3535'), p(0.12, 0.72, -0.06, 0.3, 0.16, 0.3, '#4a4242'), p(0, 0.38, 0, 0.64, 0.06, 0.6, '#ff9a3c'), p(-0.16, 0.38, 0, 0.06, 0.6, 0.6, '#ff7a2a'), p(0.2, 0.3, 0, 0.05, 0.44, 0.6, '#ffb34d'),
      p(-0.14, 0.05, 0, 0.16, 0.1, 0.2, '#ff9a3c'), p(0.14, 0.05, 0, 0.16, 0.1, 0.2, '#ff9a3c'), p(-0.1, 0.76, 0.05, 0.1, 0.14, 0.1, '#ffd070'), ...face(0.52, 0.305, 0.12, 0.08, '#ffe7a8'),
    ],
  },
];
export const MOB_PARTS_MAX = 14;

/** Gleichzeitig höchstens: Handy, Tablet und VR 12, Rechner 24. */
export const MOB_LIMIT_SMALL = 12;
export const MOB_LIMIT_DESKTOP = 24;
/** So nah und so weit um eine Person entstehen Wesen (Blöcke). */
export const MOB_SPAWN_MIN = 12;
export const MOB_SPAWN_MAX = 28;
/** Weiter als das von allen Personen weg verschwindet ein Wesen. */
export const MOB_DESPAWN = 44;
/** Um den Startplatz entsteht nichts. */
export const MOB_SAFE_RADIUS = 14;
/** So viele Wesen je Person, damit eine einzelne nicht alle bekommt. */
const PER_PLAYER = 8;
const SPAWN_INTERVAL = 0.9;
/** So oft liest das Wegraster Bauten neu (Sekunden). */
const FORGET_INTERVAL = 2;
/** Felder je Wegsuche: kurze Wege, damit ein Bild nie hängt. */
const MAX_NODES = 220;
/** So oft schickt die Raumleitung den Stand (Millisekunden, vier je Sekunde). */
export const MOB_SYNC_MS = 250;
/** Ohne neuen Stand räumen Gäste nach so vielen Sekunden auf. */
const MIRROR_TIMEOUT = 20;

/** Überlebensmodus: so weit bemerkt ein Wesen jemanden (Blöcke). */
export const MOB_HUNT_RANGE = 14;
/** So nah holt es aus, und so nah trifft der Schubser. */
export const MOB_REACH = 1.05;
export const MOB_BUMP_REACH = 1.5;
/** Ausholen, Schubser und Zurückweichen (Sekunden): genug Zeit zum Ausweichen oder für den Schild. */
export const MOB_WIND = 0.5;
export const MOB_BUMP = 0.4;
export const MOB_REST = 1.6;
/** Heller als das durch Lampen oder Feuer: dorthin geht auch kein Wesen, das bei Tag wach ist. */
export const MOB_LAMP_MAX = 7;
/** Kaktusigel: ab so viel Abstand rollt er los, so schnell und so weit. */
export const MOB_ROLL_RANGE = 5.5;
export const MOB_ROLL_SPEED = 6.5;
export const MOB_ROLL_LENGTH = 7;
/** Werfer: aus so viel Abstand, und so lange warten sie danach mindestens. */
export const MOB_THROW_RANGE = 6;
export const MOB_THROW_REST = 2.8;
export const isThrower = (def: MobDef): boolean => def.trick === 'schneeball' || def.trick === 'schlamm';
/** Wer nach dem Ausholen geradeaus losrollt oder herabstürzt: ab welchem Abstand und wie weit. */
export const DASHES: Readonly<Partial<Record<MobTrick, { range: number; length: number }>>> = {
  rollen: { range: MOB_ROLL_RANGE, length: MOB_ROLL_LENGTH },
  wuerfel: { range: 4.5, length: 6 },
  stuerzen: { range: 4, length: 5.5 },
};
export const isDasher = (def: MobDef): boolean => def.trick !== undefined && DASHES[def.trick] !== undefined;
/** Leuchtet der Quader von selbst? Nur fürs Bild. */
export const glowOf = (def: MobDef, index: number): boolean => def.trick === 'glut' && index >= 2;
/** Ab diesem Abstand holt ein Wesen aus. */
export const reachOf = (def: MobDef): number => (DASHES[def.trick!]?.range ?? (isThrower(def) ? MOB_THROW_RANGE : MOB_REACH));
/** So lange dauert das Zerfallen. */
export const MOB_CRUMBLE = 0.6;
/** Nachts um eine einzelne Person höchstens so viele; für jede weitere in der Nähe kommen einige dazu (Etappe 3). */
export const MOB_NIGHT_ALONE = 5;
export const MOB_NIGHT_MORE = 3;
/** So nah gilt jemand als dabei (Blöcke). */
export const MOB_COMPANY_RADIUS = 24;

/** Wie viele Wesen nachts um `q` herum sein dürfen: wächst mit der Gruppe, nie über das Budget des rechnenden Geräts. */
export function nightQuota(players: readonly Vec3[], q: Vec3, limit: number): number {
  const near = players.filter((p) => flat(p, q) <= MOB_COMPANY_RADIUS).length;
  return Math.min(limit, MOB_NIGHT_ALONE + MOB_NIGHT_MORE * Math.max(0, near - 1));
}

/** Unter der Erde (Etappe 5): so viele Höhlenwesen um eine Person, mit einem dunklen Nest in der Nähe so viele mehr. */
export const MOB_CAVE_ALONE = 3;
export const MOB_NEST_MORE = 3;
/** So tief unter dem gewachsenen Boden zählt jemand als unter der Erde. */
export const MOB_CAVE_DEPTH = 5;
/** So weit schaut der Stollenwühler nach Erz. */
const ORE_REACH = 7;

/** Nach einem Wechsel der Führung bleiben Wesen so lange (Sekunden), bis Lagen und Chunks beim neuen Gerät da sind. */
export const MOB_GRACE = 15;

/** Was die Wesen im Überlebensmodus wissen müssen; fehlt es, sind sie friedlich. */
export interface MobNight {
  /** Helligkeit 0–15 an einer Zelle. */
  light: (x: number, y: number, z: number) => number;
  /** Nur Lampen und Feuer, ohne Himmel: für Wesen, die auch bei Tag wach sind. */
  lamp?: (x: number, y: number, z: number) => number;
}
/** Helligkeit, die für diese Art zählt, und wie viel sie davon aushält: Wer bei Tag wach ist, scheut nur Lampen und Feuer. */
const glareFor = (def: MobDef, night: MobNight, x: number, y: number, z: number): number => (def.maxLight >= 15 ? (night.lamp?.(x, y, z) ?? 0) : night.light(x, y, z));
const glareMax = (def: MobDef): number => (def.maxLight >= 15 ? MOB_LAMP_MAX : def.maxLight);

/** Keine Wand zwischen zwei Punkten (grob abgetastet). */
export function clearLine(a: Vec3, b: Vec3, solid: (x: number, y: number, z: number) => boolean): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.25));
  for (let i = 1; i < n; i += 1) {
    const k = i / n;
    if (solid(Math.floor(a[0] + (b[0] - a[0]) * k), Math.floor(a[1] + (b[1] - a[1]) * k), Math.floor(a[2] + (b[2] - a[2]) * k))) return false;
  }
  return true;
}

export interface Mob {
  nr: number;
  /** Stelle in `MOBS`. */
  kind: number;
  agent: NavAgent;
  moving: boolean;
  /** Laufende Zeit für die Gangart (Sekunden), je Wesen versetzt. */
  t: number;
  /** Gast: gemeldete Lage, zu der es gleitet. */
  goal: { pos: Vec3; yaw: number } | null;
  /** Mut in Punkten; zählt nur das führende Gerät. */
  courage: number;
  /** Läuft gerade auf jemanden zu. */
  hunting: boolean;
  /** Restzeiten in Sekunden: getroffen, holt aus, schubst, weicht zurück, zerfällt (0 = nicht). */
  flash: number;
  wind: number;
  bump: number;
  rest: number;
  gone: number;
  /** Gerade übernommen: verschwindet noch nicht, auch wenn das Gebiet hier erst lädt (Sekunden). */
  grace: number;
  /** Rutscht nach einem Treffer noch so weit in diese Richtung; `roll`: rollt von selbst (Kaktusigel). */
  slide: { x: number; z: number; left: number; roll?: boolean } | null;
  /** 0 getarnt bzw. abgetaucht, 1 aufgetaucht; nur fürs Bild, jedes Gerät rechnet es selbst. */
  awake: number;
}

/** Ab diesem Bit steht der übrige Mut in Zehnteln, damit ein Wechsel der Führung niemandes Mühe verliert (0 = unbekannt). */
const COURAGE_SHIFT = 6;
const courageOf = (state: number, kind: number): number => {
  const tenths = state >> COURAGE_SHIFT;
  return tenths > 0 ? Math.min(MOBS[kind]!.courage, tenths / 10) : MOBS[kind]!.courage;
};
/** Zustand im Netz: 1 geht, 2 jagt, 4 zerfällt, 8 getroffen, 16 holt aus, 32 schubst, darüber der Mut. Ältere Stände lesen nur ihre Bits. */
const stateOf = (m: Mob): number => (Math.max(0, Math.ceil(m.courage * 10)) << COURAGE_SHIFT) | (m.moving ? 1 : 0) | (m.hunting ? 2 : 0) | (m.gone > 0 ? 4 : 0) | (m.flash > 0 ? 8 : 0) | (m.wind > 0 ? 16 : 0) | (m.bump > 0 ? 32 : 0);
const newMob = (nr: number, kind: number, agent: NavAgent, t: number): Mob => ({ nr, kind, agent, moving: false, t, goal: null, courage: MOBS[kind]!.courage, hunting: false, flash: 0, wind: 0, bump: 0, rest: 0, gone: 0, grace: 0, slide: null, awake: 0 });

/** Ein Wesen im Netz: Nummer, Art, Lage und Blick in Hundertsteln, Zustand (`stateOf`). */
export type MobTuple = readonly [nr: number, kind: number, x: number, y: number, z: number, yaw: number, state: number];
export type MobNetEvent =
  | { type: 'mobs'; l: MobTuple[]; by: string }
  /** Treffer eines Gasts an die Führung der Welt (Etappe 2): Nummer, Kraft in Zehnteln, Richtung in Hundertsteln, Schub in Zehnteln. */
  | { type: 'mobtreffer'; n: number; k: number; x: number; z: number; s: number; by: string }
  /** Übergabe (Etappe 3): Wer die Führung abgibt, schickt der neuen Führung den letzten Stand und die Tageszeit (Zehntausendstel). */
  | { type: 'mobstand'; l: MobTuple[]; p?: number; by: string };

/** So lange wartet eine neue Führung ohne eigenen Stand auf die Übergabe (Millisekunden) und schickt solange keinen leeren. */
export const MOB_HANDOVER_MS = 2500;

export const isValidMobHandover = (ev: Record<string, unknown>): boolean =>
  isValidMobList(ev.l) && (ev.p === undefined || (Number.isInteger(ev.p) && (ev.p as number) >= 0 && (ev.p as number) < 10_000));

/** Mehr Kraft, Schub und Abstand glaubt die Führung niemandem. */
export const MOB_HIT_MAX_POWER = 90;
export const MOB_HIT_MAX_PUSH = 40;
export const MOB_HIT_MAX_DISTANCE = 40;
/** Weiter weg als das trifft nur noch ein Pfeil, und der hat höchstens diese Kraft (Zehntel). */
export const MOB_HIT_NEAR = 9;
export const MOB_HIT_FAR_POWER = 60;

export function isValidMobHit(ev: { n?: unknown; k?: unknown; x?: unknown; z?: unknown; s?: unknown }): boolean {
  const int = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
  return int(ev.n, 1, 1_000_000_000) && int(ev.k, 0, MOB_HIT_MAX_POWER) && int(ev.x, -100, 100) && int(ev.z, -100, 100) && int(ev.s, 0, MOB_HIT_MAX_PUSH);
}

/** Bremst Treffer je Person: höchstens so viele je Sekunde nimmt die Führung an (ein Rundschwung trifft mehrere). */
export class HitBudget {
  private readonly seen = new Map<string, { at: number; n: number }>();
  take(by: string, nowMs: number, perSecond = 12): boolean {
    const s = this.seen.get(by);
    if (!s || nowMs - s.at >= 1000) {
      this.seen.set(by, { at: nowMs, n: 1 });
      return true;
    }
    s.n += 1;
    return s.n <= perSecond;
  }
}

export function isValidMobList(raw: unknown): raw is MobTuple[] {
  return (
    Array.isArray(raw) && raw.length <= 32 &&
    raw.every((m) => Array.isArray(m) && m.length === 7 && m.every((n) => Number.isInteger(n) && Math.abs(n as number) <= 1_000_000_000) && (m[0] as number) > 0 && (m[1] as number) >= 0)
  );
}

const flat = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[2] - b[2]);
const turn = (from: number, to: number, k: number): number => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + d * k;
};

export interface MobWorldOptions {
  limit: number;
  /** Zufall 0–1; Tests geben einen festen. */
  rand?: () => number;
  /** Startplatz, um den nichts entsteht. */
  home?: readonly [number, number];
}

export class MobWorld {
  readonly mobs = new Map<number, Mob>();
  private readonly navs = new Map<string, LazyVoxelNavGrid>();
  private readonly seedHash: number;
  private readonly rand: () => number;
  private nextNr: number;
  private sinceSpawn = 0;
  private sinceForget = 0;
  private sinceNews = 0;
  private mirrored = false;

  constructor(
    readonly grid: VoxelWorldGrid,
    private readonly options: MobWorldOptions,
  ) {
    this.seedHash = hashVoxelSeed(grid.seed);
    let n = 0;
    const salt = hashText(grid.seed) ^ (Date.now() | 0);
    this.rand = options.rand ?? (() => hashUnit(salt, (n += 1)));
    // Zufälliger Anfang, damit Nummern nach einem Wechsel der Raumleitung nicht zusammenstoßen.
    this.nextNr = 1 + Math.floor(this.rand() * 1_000_000);
  }

  private nav(def: MobDef): LazyVoxelNavGrid {
    const key = `${def.radius}:${def.height}`;
    let nav = this.navs.get(key);
    if (!nav) this.navs.set(key, (nav = new LazyVoxelNavGrid(this.grid, { radius: def.radius, height: def.height })));
    return nav;
  }

  list(): Mob[] {
    return [...this.mobs.values()];
  }

  /** Ein Bild weiter. `authority`: dieses Gerät rechnet; sonst gleiten alle zu den gemeldeten Lagen. */
  step(dtRaw: number, players: readonly Vec3[], authority: boolean, night: MobNight | null = null): void {
    const dt = Number.isFinite(dtRaw) ? Math.min(0.1, Math.max(0, dtRaw)) : 0;
    if (!authority) {
      this.mirrored = true;
      this.stepMirror(dt);
      return;
    }
    if (this.mirrored) {
      // Führung gerade übernommen: genau mit den gemeldeten Lagen weiter.
      this.mirrored = false;
      for (const mob of this.mobs.values()) mob.grace = MOB_GRACE;
    }
    this.stepHost(dt, players, night);
  }

  private stepHost(dt: number, players: readonly Vec3[], night: MobNight | null): void {
    this.sinceNews = 0;
    this.sinceForget += dt;
    const check = this.sinceForget >= FORGET_INTERVAL;
    if (check) {
      this.sinceForget = 0;
      for (const nav of this.navs.values()) nav.forget();
    }
    this.sinceSpawn += dt;
    if (this.sinceSpawn >= SPAWN_INTERVAL / (night ? Math.min(3, Math.max(1, players.length)) : 1)) {
      this.sinceSpawn = 0;
      if (night) this.spawnDark(players, night);
      else this.spawnNear(players);
    }
    const all = this.list();
    for (const mob of all) {
      const def = MOBS[mob.kind]!;
      const { agent } = mob;
      const nav = this.nav(def);
      mob.goal = null;
      mob.t += dt;
      if (mob.gone > 0) {
        mob.gone -= dt;
        mob.moving = false;
        if (mob.gone <= 0) this.mobs.delete(mob.nr);
        continue;
      }
      this.cool(mob, dt);
      if (mob.slide) this.slideStep(mob, nav, dt);
      if (def.trick === 'glut' && this.wetAt(agent.pos)) {
        mob.gone = MOB_CRUMBLE;
        mob.slide = null;
        continue;
      }
      const [cx, cy, cz] = nav.cellOf(agent.pos);
      const loaded = nav.loadedAt(cx, cy, cz);
      if (mob.grace > 0) {
        mob.grace -= dt;
        if (!loaded) {
          mob.moving = false;
          continue;
        }
      } else if (players.every((q) => flat(q, agent.pos) > MOB_DESPAWN) || !loaded) {
        this.mobs.delete(mob.nr);
        continue;
      }
      if (check && !mob.moving && !nav.isWalkable(cx, Math.round(agent.pos[1]), cz)) {
        // Jemand hat hier gebaut oder gegraben: auf den nächsten freien Platz, sonst ist das Wesen weg.
        const free = nav.nearestWalkable(agent.pos, 1);
        if (!free) {
          this.mobs.delete(mob.nr);
          continue;
        }
        agent.pos = nav.centerOf(...free);
        agent.path = [];
        agent.pathIndex = 0;
      }
      if (night) {
        this.stepHunter(mob, def, nav, dt, players, all, night);
        continue;
      }
      mob.hunting = false;
      if (agent.mode !== 'wander') setNavMode(agent, 'wander');
      const others: Vec3[] = [];
      for (const q of players) if (flat(q, agent.pos) < 3) others.push(q);
      for (const o of all) if (o !== mob && flat(o.agent.pos, agent.pos) < 2) others.push(o.agent.pos);
      mob.moving = stepNavAgent(agent, {
        grid: nav, dt, rand: this.rand, others,
        config: { speed: def.speed, wanderRadius: def.wanderRadius, wanderPauseMin: def.pause[0], wanderPauseMax: def.pause[1], avoidRadius: 0.9, maxNodes: MAX_NODES },
      });
      if (check && !mob.moving && def.trick === 'graben') {
        const ore = this.oreNear(agent.pos);
        if (ore) agent.yaw = Math.atan2(ore[0] + 0.5 - agent.pos[0], ore[2] + 0.5 - agent.pos[2]);
      }
    }
  }

  private cool(mob: Mob, dt: number): void {
    mob.flash = Math.max(0, mob.flash - dt);
    mob.bump = Math.max(0, mob.bump - dt);
    mob.rest = Math.max(0, mob.rest - dt);
    const up = MOBS[mob.kind]!.trick === 'graben' ? !mob.moving || mob.flash > 0 : mob.moving || mob.hunting || mob.wind > 0 || mob.bump > 0 || mob.flash > 0;
    mob.awake = Math.min(1, Math.max(0, mob.awake + (up ? dt * 4 : -dt * 1.5)));
  }

  /** Steht Wasser am Fuß oder direkt daneben (ausgegossener Eimer)? */
  private wetAt(pos: Vec3): boolean {
    const [x, y, z] = [Math.floor(pos[0]), Math.round(pos[1]), Math.floor(pos[2])];
    for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) if (this.grid.getBlock(x + dx, y, z + dz) === BLOCK_WATER) return true;
    return false;
  }

  /** Nächstes Erz um eine Stelle oder `null`; liest nur Geladenes. */
  private oreNear(pos: Vec3): Vec3 | null {
    const [x, y, z] = [Math.floor(pos[0]), Math.round(pos[1]), Math.floor(pos[2])];
    let best: Vec3 | null = null;
    let bestD = Infinity;
    for (let dy = -3; dy <= 4; dy += 1) for (let dz = -ORE_REACH; dz <= ORE_REACH; dz += 1) for (let dx = -ORE_REACH; dx <= ORE_REACH; dx += 1) {
      const d = dx * dx + dy * dy + dz * dz;
      if (d >= bestD || this.grid.getBlock(x + dx, y + dy, z + dz) !== BLOCK_ORE) continue;
      best = [x + dx, y + dy, z + dz];
      bestD = d;
    }
    return best;
  }

  /** Nach einem Treffer rutschen: über begehbare Felder, höchstens zwei hinunter, nie durch Wände. */
  private slideStep(mob: Mob, nav: LazyVoxelNavGrid, dt: number): void {
    const s = mob.slide!;
    const { agent } = mob;
    const step = Math.min(s.left, dt * (s.roll ? MOB_ROLL_SPEED : 9));
    const x = agent.pos[0] + s.x * step;
    const z = agent.pos[2] + s.z * step;
    const base = Math.round(agent.pos[1]);
    const y = [base, base - 1, base - 2].find((l) => nav.isWalkable(Math.floor(x), l, Math.floor(z)));
    // In den Teich geschubst: der Glutling zischt und ist aus.
    if (y === undefined && MOBS[mob.kind]!.trick === 'glut' && [base, base - 1].some((l) => this.grid.getBlock(Math.floor(x), l, Math.floor(z)) === BLOCK_WATER)) mob.gone = MOB_CRUMBLE;
    s.left -= step;
    if (y === undefined || s.left <= 1e-3) mob.slide = null;
    if (y !== undefined) agent.pos = [x, y === base ? agent.pos[1] : y, z];
    agent.path = [];
    agent.pathIndex = 0;
    agent.pathGoal = null;
  }

  /** Ein Wesen im Überlebensmodus: im Dunkeln auf die nächste Person im Dunkeln zu, ausholen, schubsen, zurückweichen; im Hellen wandert es friedlich. */
  private stepHunter(mob: Mob, def: MobDef, nav: LazyVoxelNavGrid, dt: number, players: readonly Vec3[], all: readonly Mob[], night: MobNight): void {
    const { agent } = mob;
    const max = glareMax(def);
    const lightAt = (p: Vec3) => glareFor(def, night, Math.floor(p[0]), Math.round(p[1]), Math.floor(p[2]));
    const here = lightAt(agent.pos);
    if (mob.slide?.roll) {
      // Rollt geradeaus, bis die Strecke um ist; eine Wand, Licht, ein Treffer oder der Zusammenstoß halten auf.
      mob.hunting = false;
      mob.moving = false;
      if (here > max || mob.bump <= 0) mob.slide = null;
      if (!mob.slide) mob.bump = 0;
      return;
    }
    const dash = def.trick && DASHES[def.trick];
    if (dash) mob.bump = 0;
    let target: Vec3 | null = null;
    if (here <= max && !mob.slide) {
      let best = def.notice ?? MOB_HUNT_RANGE;
      for (const q of players) {
        const d = flat(q, agent.pos);
        if (d < best && Math.abs(q[1] - agent.pos[1]) < 6 && lightAt(q) <= max) {
          best = d;
          target = q;
        }
      }
    }
    mob.hunting = target !== null;
    const reach = reachOf(def);
    const near =
      target !== null && flat(target, agent.pos) <= reach && Math.abs(target[1] - agent.pos[1]) < 1.4 &&
      (reach <= MOB_REACH || clearLine([agent.pos[0], agent.pos[1] + 0.6, agent.pos[2]], [target[0], target[1] + 0.6, target[2]], (x, y, z) => getVoxelBlockDef(this.grid.getBlock(x, y, z)).solid));
    if (mob.wind > 0) {
      mob.wind = Math.max(0, mob.wind - dt);
      mob.moving = false;
      if (mob.wind > 0) return;
      // Ausgeholt: schubst nach vorn (ob es trifft, rechnet jedes Gerät für die eigene Figur) und weicht dann zurück.
      if (dash) {
        mob.bump = dash.length / MOB_ROLL_SPEED + 0.2;
        mob.rest = mob.bump + MOB_REST;
        mob.slide = { x: Math.sin(agent.yaw), z: Math.cos(agent.yaw), left: dash.length, roll: true };
        return;
      }
      mob.bump = MOB_BUMP;
      mob.rest = isThrower(def) ? MOB_THROW_REST : MOB_REST;
      const away: Vec3 = [agent.pos[0] - Math.sin(agent.yaw) * 3, agent.pos[1], agent.pos[2] - Math.cos(agent.yaw) * 3];
      const free = nav.nearestWalkable(away, 1);
      setNavMode(agent, 'goto', free ? nav.centerOf(...free) : null);
      return;
    }
    if (mob.bump > 0) {
      mob.moving = false;
      return;
    }
    if (near && mob.rest <= 0) {
      mob.wind = MOB_WIND;
      mob.moving = false;
      agent.yaw = Math.atan2(target![0] - agent.pos[0], target![2] - agent.pos[2]);
      return;
    }
    if (mob.rest > 0 ? agent.mode === 'follow' : agent.mode !== (target ? 'follow' : 'wander')) setNavMode(agent, target && mob.rest <= 0 ? 'follow' : 'wander');
    const others: Vec3[] = [];
    for (const q of players) if (q !== target && flat(q, agent.pos) < 3) others.push(q);
    for (const o of all) if (o !== mob && flat(o.agent.pos, agent.pos) < 2) others.push(o.agent.pos);
    const before = agent.pos;
    mob.moving = stepNavAgent(agent, {
      grid: nav, dt, rand: this.rand, others, followTarget: target,
      config: {
        speed: def.speed * (target && mob.rest <= 0 ? 1.4 : 1), followStop: reach - (reach > MOB_REACH ? 0.8 : 0.15), repathDistance: 0.8, repathInterval: 0.5,
        wanderRadius: def.wanderRadius, wanderPauseMin: def.pause[0], wanderPauseMax: def.pause[1], avoidRadius: 0.9, maxNodes: MAX_NODES,
      },
    });
    // Licht schützt: kein Schritt vom Dunkeln ins Helle und keiner in noch helleres Licht.
    const now = lightAt(agent.pos);
    if (now > max && now > here) {
      agent.pos = before;
      mob.moving = false;
      mob.rest = Math.max(mob.rest, 0.8);
      setNavMode(agent, 'wander');
      agent.timer = 0.4;
    }
  }

  /**
   * Ein Treffer (nur auf dem führenden Gerät): nimmt Mut, schubst in Richtung `dir` und lässt das Wesen bei null zerfallen.
   * `power` 0 schubst nur (Schild). `false`, wenn es das Wesen nicht mehr gibt.
   */
  hit(nr: number, power: number, dir: readonly [number, number], push: number): boolean {
    const mob = this.mobs.get(nr);
    if (!mob || mob.gone > 0) return false;
    const len = Math.hypot(dir[0], dir[1]);
    const { trick } = MOBS[mob.kind]!;
    // Rollwürfel: jeder Treffer nimmt genau einen Punkt. Glutling: Schläge schubsen ihn nur, etwa ins Wasser.
    if (trick === 'wuerfel') mob.courage = Math.ceil(mob.courage) - (power > 0 ? 1 : 0);
    else if (trick !== 'glut') mob.courage -= Math.max(0, power);
    if (power > 0) mob.flash = 0.3;
    mob.wind = 0;
    mob.bump = 0;
    mob.rest = Math.max(mob.rest, 0.5);
    if (len > 1e-6 && push > 0) mob.slide = { x: dir[0] / len, z: dir[1] / len, left: Math.min(4, push) };
    if (mob.courage <= 0) mob.gone = MOB_CRUMBLE;
    return true;
  }

  /**
   * Treffer eines Gasts (`mobtreffer`): Die Führung rechnet nur, was in Form ist und aus glaubhafter Nähe kommt; auf weite
   * Strecken reicht nur ein Pfeil. Er ändert ausschließlich dieses Wesen, nie Mut oder Beutel einer Person.
   */
  hitFrom(ev: { n: number; k: number; x: number; z: number; s: number }, from: Vec3): boolean {
    const mob = this.mobs.get(ev.n);
    if (!mob || !isValidMobHit(ev)) return false;
    const d = flat(from, mob.agent.pos);
    if (d > MOB_HIT_MAX_DISTANCE || (d > MOB_HIT_NEAR && ev.k > MOB_HIT_FAR_POWER)) return false;
    return this.hit(ev.n, ev.k / 10, [ev.x / 100, ev.z / 100], ev.s / 10);
  }

  /** Übergabe der vorigen Führung: fehlende Wesen mit Lage und Mut übernehmen; eigene bleiben. */
  adopt(list: unknown): boolean {
    if (!isValidMobList(list)) return false;
    for (const t of list) {
      if (!MOBS[t[1]] || this.mobs.has(t[0]) || (t[6] & 4) !== 0) continue;
      const mob = this.fromTuple(t);
      mob.grace = MOB_GRACE;
      mob.moving = false;
    }
    return true;
  }

  private fromTuple([nr, kind, x, y, z, yaw, state]: MobTuple): Mob {
    const mob = newMob(nr, kind, createNavAgent(String(nr), [x / 100, y / 100, z / 100]), hashUnit(nr, 7) * 10);
    mob.agent.yaw = yaw / 100;
    mob.courage = courageOf(state, kind);
    this.mobs.set(nr, mob);
    return mob;
  }

  /** Überlebensmodus: Gruppen entstehen nur, wo es dunkel genug ist – unter freiem Himmel oder in der Höhle um eine Person. */
  private spawnDark(players: readonly Vec3[], night: MobNight): void {
    if (players.length === 0 || this.mobs.size >= this.options.limit) return;
    const q = players[Math.min(players.length - 1, Math.floor(this.rand() * players.length))]!;
    if (this.underground(q)) {
      this.spawnCave(q, players, night);
      return;
    }
    if (this.list().filter((m) => flat(m.agent.pos, q) < MOB_SPAWN_MAX + 4).length >= nightQuota(players, q, this.options.limit)) return;
    const cave = this.rand() < 0.5;
    const a = this.rand() * Math.PI * 2;
    const r = MOB_SPAWN_MIN + this.rand() * ((cave ? MOB_SPAWN_MIN + 8 : MOB_SPAWN_MAX) - MOB_SPAWN_MIN);
    const x = Math.floor(q[0] + Math.cos(a) * r);
    const z = Math.floor(q[2] + Math.sin(a) * r);
    const biome = this.grid.gen >= 2 ? gen2Column(x, z, this.seedHash).surface : 'wiese';
    const fits = MOBS.map((d, i) => [d, i] as const).filter(([d]) => d.biomes.includes(biome));
    if (fits.length === 0) return;
    const [def, kind] = fits[Math.min(fits.length - 1, Math.floor(this.rand() * fits.length))]!;
    const count = def.group[0] + Math.floor(this.rand() * (def.group[1] - def.group[0] + 0.999));
    for (let i = 0; i < count && this.mobs.size < this.options.limit; i += 1) {
      const sx = x + Math.floor(this.rand() * 5) - 2;
      const sz = z + Math.floor(this.rand() * 5) - 2;
      const pos = cave ? this.caveGround(def, sx, sz, q) : this.freeGround(def, sx, sz, players);
      // Auch in der Höhle entsteht nichts direkt neben jemand anderem aus der Gruppe.
      if (pos && players.every((o) => flat(o, pos) >= MOB_SPAWN_MIN - 3 || Math.abs(o[1] - pos[1]) > 8) && glareFor(def, night, sx, Math.round(pos[1]), sz) <= glareMax(def)) this.add(kind, pos);
    }
  }

  /** Ist jemand in einer tiefen Welt unter der Erde? */
  private underground(q: Vec3): boolean {
    return this.grid.gen === 3 && q[1] < terrainHeightFor(3, Math.floor(q[0]), Math.floor(q[2]), this.seedHash) - MOB_CAVE_DEPTH;
  }

  /** Höhlenwesen um eine Person unter der Erde, bei Tag und Nacht; ein dunkles Nest in der Nähe schickt mehr und näher bei sich. */
  private spawnCave(q: Vec3, players: readonly Vec3[], night: MobNight | null): void {
    const near = this.list().filter((m) => flat(m.agent.pos, q) < MOB_SPAWN_MAX + 4 && Math.abs(m.agent.pos[1] - q[1]) < 12).length;
    const nest = night ? activeNest(this.grid, q, this.seedHash, night.lamp ?? night.light) : null;
    const more = night ? nightQuota(players, q, this.options.limit) - MOB_NIGHT_ALONE : 0;
    if (near >= MOB_CAVE_ALONE + more + (nest ? MOB_NEST_MORE : 0)) return;
    const atNest = nest !== null && this.rand() < 0.6;
    const a = this.rand() * Math.PI * 2;
    const r = atNest ? 2 + this.rand() * 4 : MOB_SPAWN_MIN + this.rand() * 10;
    const x = Math.floor((atNest ? nest[0] : q[0]) + Math.cos(a) * r);
    const z = Math.floor((atNest ? nest[2] : q[2]) + Math.sin(a) * r);
    const fits = MOBS.map((d, i) => [d, i] as const).filter(([d]) => d.cave === true || (typeof d.cave === 'number' && q[1] <= d.cave));
    const [def, kind] = fits[Math.min(fits.length - 1, Math.floor(this.rand() * fits.length))]!;
    const count = def.group[0] + Math.floor(this.rand() * (def.group[1] - def.group[0] + 0.999));
    for (let i = 0; i < count && this.mobs.size < this.options.limit; i += 1) {
      const sx = x + Math.floor(this.rand() * 3) - 1;
      const sz = z + Math.floor(this.rand() * 3) - 1;
      const pos = this.caveGround(def, sx, sz, q);
      if (!pos || players.some((o) => flat(o, pos) < MOB_SPAWN_MIN - 3 && Math.abs(o[1] - pos[1]) <= 8)) continue;
      if (night && glareFor(def, night, sx, Math.round(pos[1]), sz) > glareMax(def)) continue;
      const mob = this.add(kind, pos);
      if (def.trick === 'wuerfel') mob.courage = 2 + Math.floor(this.rand() * 4.999);
    }
  }

  /** Begehbares Feld unter der Oberfläche in der Höhe der Person oder `null`. */
  private caveGround(def: MobDef, x: number, z: number, q: Vec3): Vec3 | null {
    const home = this.options.home ?? [8, 8];
    if (Math.hypot(x - home[0], z - home[1]) < MOB_SAFE_RADIUS) return null;
    const ground = terrainHeightFor(this.grid.gen, x, z, this.seedHash);
    const nav = this.nav(def);
    for (let y = Math.min(ground - 2, Math.floor(q[1]) + 4); y >= Math.max(1, Math.floor(q[1]) - 6); y -= 1) if (nav.isWalkable(x, y, z)) return nav.centerOf(x, y, z);
    return null;
  }

  private stepMirror(dt: number): void {
    this.sinceNews += dt;
    if (this.sinceNews > MIRROR_TIMEOUT) this.mobs.clear();
    const k = 1 - Math.exp(-dt * 7);
    for (const mob of this.mobs.values()) {
      mob.t += dt;
      this.cool(mob, dt);
      if (mob.gone > 0) mob.gone = Math.max(0.001, mob.gone - dt);
      const { agent, goal } = mob;
      if (!goal) continue;
      agent.pos = [agent.pos[0] + (goal.pos[0] - agent.pos[0]) * k, agent.pos[1] + (goal.pos[1] - agent.pos[1]) * k, agent.pos[2] + (goal.pos[2] - agent.pos[2]) * k];
      agent.yaw = turn(agent.yaw, goal.yaw, k);
    }
  }

  /** Eine Gruppe im Ring um eine Person, auf gewachsenem Boden unter freiem Himmel; oft ergibt ein Versuch nichts. */
  private spawnNear(players: readonly Vec3[]): void {
    if (players.length === 0 || this.mobs.size >= this.options.limit) return;
    const q = players[Math.min(players.length - 1, Math.floor(this.rand() * players.length))]!;
    if (this.underground(q)) {
      this.spawnCave(q, players, null);
      return;
    }
    if (this.list().filter((m) => flat(m.agent.pos, q) < MOB_SPAWN_MAX + 4).length >= PER_PLAYER) return;
    const a = this.rand() * Math.PI * 2;
    const r = MOB_SPAWN_MIN + this.rand() * (MOB_SPAWN_MAX - MOB_SPAWN_MIN);
    const x = Math.floor(q[0] + Math.cos(a) * r);
    const z = Math.floor(q[2] + Math.sin(a) * r);
    const biome = this.grid.gen >= 2 ? gen2Column(x, z, this.seedHash).surface : 'wiese';
    const fits = MOBS.map((d, i) => [d, i] as const).filter(([d]) => d.biomes.includes(biome));
    if (fits.length === 0) return;
    const [def, kind] = fits[Math.min(fits.length - 1, Math.floor(this.rand() * fits.length))]!;
    const count = def.group[0] + Math.floor(this.rand() * (def.group[1] - def.group[0] + 0.999));
    for (let i = 0; i < count && this.mobs.size < this.options.limit; i += 1) {
      const sx = x + Math.floor(this.rand() * 5) - 2;
      const sz = z + Math.floor(this.rand() * 5) - 2;
      const pos = this.freeGround(def, sx, sz, players);
      if (pos) this.add(kind, pos);
    }
  }

  /** Standort auf dem gewachsenen Boden der Spalte oder `null` (Wasser, verbaut, überdacht, Start, ungeladen, zu nah). */
  freeGround(def: MobDef, x: number, z: number, players: readonly Vec3[] = []): Vec3 | null {
    const home = this.options.home ?? [8, 8];
    if (Math.hypot(x - home[0], z - home[1]) < MOB_SAFE_RADIUS) return null;
    const ground = terrainHeightFor(this.grid.gen, x, z, this.seedHash);
    if (ground < waterLevelFor(this.grid.gen)) return null;
    const nav = this.nav(def);
    const y = [ground + 1, ground].find((level) => nav.isWalkable(x, level, z));
    if (y === undefined) return null;
    const pos = nav.centerOf(x, y, z);
    if (players.some((q) => flat(q, pos) < MOB_SPAWN_MIN - 3)) return null;
    // Freier Himmel: über dem Wesen kein Block (Baumkronen, Dächer, Brücken).
    for (let up = y + 1; up < y + 14; up += 1) {
      if (!nav.loadedAt(x, up, z)) break;
      if (this.grid.getBlock(x, up, z) !== 0) return null;
    }
    return pos;
  }

  add(kind: number, pos: Vec3): Mob {
    while (this.mobs.has(this.nextNr)) this.nextNr += 1;
    const nr = this.nextNr;
    this.nextNr += 1;
    const agent = createNavAgent(String(nr), pos, 'wander');
    agent.yaw = this.rand() * Math.PI * 2;
    agent.timer = this.rand() * 2;
    const mob = newMob(nr, kind, agent, this.rand() * 10);
    this.mobs.set(nr, mob);
    return mob;
  }

  /** Stand fürs Netz. */
  pack(): MobTuple[] {
    const c = (v: number) => Math.round(v * 100);
    return this.list().map((m) => [m.nr, m.kind, ...((agent) => [c(agent.pos[0]), c(agent.pos[1]), c(agent.pos[2]), c(Math.atan2(Math.sin(agent.yaw), Math.cos(agent.yaw)))] as const)(m.agent), stateOf(m)]);
  }

  /** Stand der Raumleitung übernehmen; unbekannte Arten (neuere Fassung) entfallen. */
  receive(list: unknown): boolean {
    if (!isValidMobList(list)) return false;
    this.sinceNews = 0;
    const live = new Set<number>();
    for (const t of list) {
      const [nr, kind, x, y, z, yaw, state] = t;
      if (!MOBS[kind]) continue;
      live.add(nr);
      const pos: Vec3 = [x / 100, y / 100, z / 100];
      let mob = this.mobs.get(nr);
      if (!mob || mob.kind !== kind) mob = this.fromTuple(t);
      else if (flat(mob.agent.pos, pos) > 6) mob.agent.pos = pos;
      mob.courage = courageOf(state, kind);
      mob.goal = { pos, yaw: yaw / 100 };
      mob.moving = (state & 1) === 1;
      mob.hunting = (state & 2) !== 0;
      if ((state & 4) !== 0 && mob.gone <= 0) mob.gone = MOB_CRUMBLE;
      if ((state & 8) !== 0) mob.flash = 0.3;
      mob.wind = (state & 16) !== 0 ? MOB_WIND : 0;
      if ((state & 32) !== 0) mob.bump = MOB_BUMP;
    }
    for (const nr of this.mobs.keys()) if (!live.has(nr)) this.mobs.delete(nr);
    return true;
  }
}

/** Tarnung fürs Bild, nach `mobPartPose`: der Kaktusigel hat die Augen zu, der Moorblubb liegt bis zu den Augen im Boden. */
export function hidePose(def: MobDef, part: MobPart, awake: number, out: MobPartPose): MobPartPose {
  const k = 1 - Math.min(1, Math.max(0, awake));
  if (k <= 0) return out;
  if (def.trick === 'schlamm') out.y -= k * 0.36;
  // Stollenwühler: alles außer dem Erdhügel verschwindet im Boden.
  else if (def.trick === 'graben') {
    if (part !== def.parts[0]) {
      out.y = Math.min(out.y, out.y - k * def.height);
      if (k > 0.95) out.sy = 0;
    }
  }
  // Alles, was dünn auf der Vorderseite liegt, ist das Gesicht.
  else if (def.trick === 'rollen' && part.size[2] <= 0.03) out.sy *= 1 - k * 0.85;
  return out;
}

const PIPS: readonly (readonly (readonly [number, number])[])[] = [
  [], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
];
/** Rollwürfel: Die Punkte oben zeigen, wie viele Treffer noch fehlen. */
export function dicePose(def: MobDef, index: number, courage: number, out: MobPartPose): MobPartPose {
  if (def.trick !== 'wuerfel' || index < 1 || index > 6) return out;
  const at = PIPS[Math.min(6, Math.max(0, Math.ceil(courage)))]![index - 1];
  if (at) {
    out.x += at[0] * 0.21;
    out.z += at[1] * 0.21;
  } else out.sx = out.sy = out.sz = 0;
  return out;
}

/** Lage eines Quaders relativ zum Wesen; `calm` = reduzierte Bewegung. Füllt `out` (kein Müll je Bild). */
export interface MobPartPose {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

/** Zerfallen: die Quader purzeln auseinander, werden kleiner und liegen am Ende als Häufchen da; `k` 0 (ganz) bis 1. */
export function crumblePose(index: number, k: number, calm: boolean, out: MobPartPose): MobPartPose {
  const a = index * 2.4;
  const w = calm ? 0 : k * (0.35 + (index % 3) * 0.12);
  const shrink = 1 - k * 0.75;
  out.x += Math.cos(a) * w;
  out.z += Math.sin(a) * w;
  out.y = Math.max(0.04, out.y * (1 - k) + (calm ? 0 : Math.sin(k * Math.PI) * 0.25));
  out.sx *= shrink;
  out.sy *= shrink;
  out.sz *= shrink;
  return out;
}

export function mobPartPose(def: MobDef, part: MobPart, index: number, t: number, moving: boolean, calm: boolean, out: MobPartPose): MobPartPose {
  const [x, y, z] = part.at;
  out.x = x;
  out.y = y;
  out.z = z;
  [out.sx, out.sy, out.sz] = part.size as [number, number, number];
  const lift = def.gait === 'schweben' ? 0.12 : 0;
  if (calm) {
    out.y += lift;
    return out;
  }
  switch (def.gait) {
    case 'huepfen': {
      const hop = moving ? Math.abs(Math.sin(t * 7)) * 0.2 : 0;
      const squash = 1 + (moving ? Math.sin(t * 14) * 0.06 : Math.sin(t * 2.4) * 0.03);
      out.y = y * squash + hop;
      out.sy *= squash;
      // Die oberen Krümel hinken beim Hüpfen etwas nach.
      if (moving && y > 0.4) out.y += Math.abs(Math.sin(t * 7 - 0.5)) * 0.05;
      return out;
    }
    case 'dehnen': {
      const s = 1 + Math.sin(t * (moving ? 6 : 1.8)) * (moving ? 0.14 : 0.04);
      const w = 1 / Math.sqrt(s);
      out.y = y * s;
      out.sy *= s;
      out.x *= w;
      out.z *= w;
      out.sx *= w;
      out.sz *= w;
      return out;
    }
    case 'schweben': {
      out.y += lift + Math.sin(t * 1.7) * 0.08;
      // Jeder Würfel der Wolke atmet für sich, das Gesicht bleibt am Kern.
      if (index > 0 && index < 6) {
        out.y += Math.sin(t * 2.1 + index * 1.7) * 0.05;
        out.x += Math.cos(t * 1.3 + index * 2.3) * 0.03;
      }
      return out;
    }
    case 'wippen': {
      // Je höher der Würfel, desto weiter schwankt er.
      out.x += Math.sin(t * (moving ? 6 : 1.6)) * (moving ? 0.09 : 0.03) * y;
      out.y += moving ? Math.abs(Math.sin(t * 6)) * 0.06 : 0;
      return out;
    }
    case 'watscheln': {
      // Von einer Seite auf die andere; im Stehen fast ganz still, wie ein Kaktus.
      out.x += Math.sin(t * (moving ? 8 : 1.2)) * (moving ? 0.07 : 0.01) * (0.4 + y);
      out.y += moving ? Math.abs(Math.sin(t * 8)) * 0.05 : 0;
      return out;
    }
    case 'flattern': {
      out.y += Math.sin(t * 2.3) * 0.1;
      // Die Kartenflügel schlagen: außen auf und ab, dabei scheinbar schmaler.
      if (index >= 1 && index <= 4) {
        const beat = Math.sin(t * (moving ? 16 : 11));
        out.y += beat * 0.13;
        out.x *= 1 - Math.abs(beat) * 0.12;
        if (index <= 2) out.sx *= 1 - Math.abs(beat) * 0.18;
      }
      return out;
    }
    case 'kullern': {
      out.y += moving ? Math.abs(Math.sin(t * 6)) * 0.12 : 0;
      out.x += Math.sin(t * (moving ? 6 : 1.5)) * (moving ? 0.05 : 0.015);
      return out;
    }
    case 'graben': {
      if (index === 0) {
        const s = 1 + Math.sin(t * (moving ? 12 : 2)) * (moving ? 0.14 : 0.03);
        out.y *= s;
        out.sy *= s;
      } else {
        out.y += Math.sin(t * 2) * 0.02;
        // Die beiden Schaufeln rudern abwechselnd.
        if (index === 5 || index === 6) out.y += Math.sin(t * (moving ? 12 : 3) + index * Math.PI) * 0.06;
      }
      return out;
    }
    case 'glimmen': {
      out.y += moving ? Math.abs(Math.sin(t * 6)) * 0.09 : 0;
      // Die Fugen pulsieren leicht, das Flämmchen oben flackert.
      if (index >= 2 && index <= 4) out.sz *= 1 + Math.sin(t * 3 + index) * 0.02;
      if (index === 7) {
        const s = 1 + Math.sin(t * 9) * 0.25;
        out.sy *= s;
        out.y += (s - 1) * 0.07;
      }
      return out;
    }
    case 'blubbern': {
      const s = 1 + Math.sin(t * (moving ? 5 : 2)) * (moving ? 0.1 : 0.05);
      out.y = y * s;
      out.sy *= s;
      out.sx *= 2 - s;
      // Die letzte Blase steigt auf und platzt.
      if (index === def.parts.length - 1) {
        const b = (t * 0.6) % 1;
        out.y += b * 0.3;
        const size = Math.min(1, b * 3) * (b > 0.92 ? 0 : 1);
        out.sx *= size;
        out.sy *= size;
        out.sz *= size;
      }
      return out;
    }
  }
}
