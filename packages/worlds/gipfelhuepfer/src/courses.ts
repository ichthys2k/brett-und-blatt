import {
  type SurfaceProps,
  type WallTags,
  type WorldPlatformSpec,
  type WorldSensorSpec,
  type WorldStaticColliderSpec,
} from '@brett-und-blatt/physik3d/character';
import {
  type Vec2,
  type Vec3,
  type VoxelPlatformTheme,
  type WorldCameraMode,
} from '@brett-und-blatt/welt3d/light';

import { HUEPFHAIN } from './huepfhain';
import type { GipfelKenneyPart } from './kenney';
import { buildSpiral, type SpiralSpec } from './gelaende';
import { GIPFELSTURM } from './gipfelsturm';
import { KULLERTURM } from './kullerturm';
import type { BallTrack } from './kugeln';
import { MUEHLENTAL } from './muehlental';
import { DORFPLATZ } from './dorfplatz';
import { SCHALTERPFAD } from './schalterpfad';
import { FLUCHTRAUM } from './fluchtraum';
import type { MechanismSpec } from '@brett-und-blatt/physik3d/mechanism';
import { KENNEYPFAD } from './kenneypfad';
import { MEISTERPFAD } from './meisterpfad';
import type { EnemySpec } from '@brett-und-blatt/physik3d/stomp';

/*
 * Dreizehn handgebaute Kurse für „Gipfelhüpfer“ (#1611, W6 #1618; Bewegungskern M0–M6, Vorhaben #1758).
 * Alle Geometrie- und Kollisionsdaten sind rein deterministisch ohne `three`, React oder Rapier.
 * Der fünfte Kurs „Meisterpfad“ (`src/meisterpfad.ts`) zeigt jede Mechanik des Bewegungskerns: Eis, Förderbänder, Trampolin,
 * Rutsche, Windzonen, Wandrutschen/-sprung, Wandlauf, Kanten, Leiter, Hecht-Lücke sowie bewegte Plattformen und Drehbalken
 * als Funktion der Serverzeit. Der siebte Kurs „Bunter Pfad“ (`src/kenneypfad.ts`) besteht ganz aus Kenney-Teilen
 * (`kenney`, gezeichnet vom Kenney-Baukasten `@brett-und-blatt/kenney3d`); der achte, „Dorfplatz“
 * (`src/dorfplatz.ts`), ist ein frei begehbarer Platz aus Kenney-Teilen in der Verfolgerkamera. Kinderregeln bleiben: kein Schaden, kein Leben-Verlieren, Sturz = sanfter Rücksprung.
 */

export type GipfelCourseId =
  | 'wiesenpfad'
  | 'brueckenschlucht'
  | 'wolkenstiege'
  | 'brezelgipfel'
  | 'meisterpfad'
  | 'huepfhain'
  | 'kenneypfad'
  | 'dorfplatz'
  | 'schalterpfad'
  | 'fluchtraum'
  | 'muehlental'
  | 'kullerturm'
  | 'gipfelsturm';

export const GIPFEL_COURSE_ORDER: readonly GipfelCourseId[] = [
  'wiesenpfad',
  'brueckenschlucht',
  'wolkenstiege',
  'brezelgipfel',
  'meisterpfad',
  'huepfhain',
  'kenneypfad',
  'dorfplatz',
  'schalterpfad',
  'fluchtraum',
  'muehlental',
  'kullerturm',
  'gipfelsturm',
];

export interface GipfelStaticBlock {
  id: string;
  /** Mittelpunkt des Blocks [x, y, z]. */
  center: Vec3;
  /** Abmessungen [Breite, Höhe, Tiefe]. */
  size: Vec3;
  theme: VoxelPlatformTheme;
  /** Volltonfarbe statt Voxel-Podest (für Eis, Bänder, Trampolin, Kletterwände), damit man die Oberfläche erkennt. */
  look?: string;
  /** Oberflächen-Tag des Bewegungskerns (Eis, Förderband, Trampolin, Rutsche). */
  surface?: SurfaceProps;
  /** Wand-Tags des Bewegungskerns (Wandlauf, kein Wandsprung, keine Kante). */
  wall?: WallTags;
  /** Nur Kollision, keine Voxel-Darstellung (die Oberfläche zeichnen Kenney-Teile, siehe `GipfelCourseSpec.kenney`). */
  hidden?: boolean;
}

export interface GipfelBridgeBlock extends GipfelStaticBlock {
  /** Zuordnung zu einem Rätseltor oder Koop-Schalter. */
  unlockKey: string;
}

export interface GipfelRiddleGateSpec {
  id: string;
  label: string;
  /** Position des Torbogens (auf der Hauptstrecke vor der Abkürzung). */
  gatePos: Vec3;
  gateHalf: Vec3;
  /** Brücken-Collider-IDs, die bei Lösung aktiviert werden (`unlockKey` in `bridges`). */
  bridgeBlockId: string;
  /** Hinweis-Zielkoordinate nach der Brücke. */
  shortcutTarget: Vec3;
}

export interface GipfelCoopSwitchSpec {
  id: string;
  label: string;
  pos: Vec3;
  half: Vec3;
  bridgeBlockId: string;
  /**
   * Wie viele Sekunden die Koop-Brücke aktiv bleibt, nachdem der Schalter verlassen wurde.
   * Im Solo-Modus deutlich länger (18 s), im Mehrspielermodus kooperativ (7 s), solange niemand darauf steht.
   */
  holdSecondsSolo: number;
  holdSecondsMulti: number;
}

export interface GipfelSpringSpec {
  id: string;
  pos: Vec3;
  boost: number;
}

export interface GipfelCheckpointSpec {
  id: string;
  /** Bodenhöhe des Checkpoints (Oberkante des zugehörigen Podests). */
  pos: Vec3;
  /** Größere Auslösezone (halbe Maße), wo der Weg breit ist. */
  half?: Vec3;
}

export interface GipfelStarSpec {
  id: string;
  pos: Vec3;
}

/** Windzone (Sensor `wind`): Beschleunigung in m/s² im Volumen, löst kein Ereignis aus. */
export interface GipfelWindSpec {
  id: string;
  pos: Vec3;
  half: Vec3;
  wind: Vec3;
}

/** Leiter-Zone (Sensor `ladder`), `normal` zeigt von der Leiterwand weg. */
export interface GipfelLadderSpec {
  id: string;
  pos: Vec3;
  half: Vec3;
  normal: Vec3;
}

/**
 * Drehbalken als Funktion der Serverzeit (`rotatingBarAngle`): Drehpunkt `pos` (Oberkante des Bodens), halbe Länge,
 * Umlaufzeit, Drehrichtung. Berührung wirft die Figur zurück und lässt sie kurz stolpern, ohne Schaden.
 */
export interface GipfelBarSpec {
  id: string;
  pos: Vec3;
  half: number;
  periodMs: number;
  dir: 1 | -1;
  offsetMs?: number;
}

/** Rutsche oder Schräge als Keil entlang x (aufsteigend oder abfallend) über die Tiefe z0 bis z1. */
export interface GipfelRampSpec {
  id: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  /** Unterkante des Keils (y). */
  base: number;
  color: string;
  surface?: SurfaceProps;
}

/** Hinweisschild über einer Stelle (z. B. „Hecht!“). */
export interface GipfelSignSpec {
  id: string;
  pos: Vec3;
  text: string;
}

/** Alle Mechaniken des Bewegungskerns, die ein Kurs zeigen kann (aus den Daten abgeleitet, siehe `courseFeatures`). */
export type GipfelFeature =
  | 'ice'
  | 'conveyor'
  | 'bounce'
  | 'slide'
  | 'wind'
  | 'wallJump'
  | 'wallRun'
  | 'noWallJump'
  | 'ledge'
  | 'ladder'
  | 'diveGap'
  | 'movingPlatform'
  | 'bar'
  | 'mechanism'
  | 'balls';

export type GipfelDecoKind = 'laubbaum' | 'tanne' | 'blumen' | 'zaun' | 'fels' | 'haus';

export interface GipfelDecoItem {
  id: string;
  pos: Vec3;
  yaw?: number;
  /** Kenney-Zierde an dieser Stelle (`kenneykleid.ts`), ohne Kollision. */
  kind: GipfelDecoKind;
}

/** Drehendes Rad in der Ebene x/y mit Gondeln; eine Umdrehung in `periodSec`, im Uhrzeigersinn (von vorn gesehen). */
export interface GipfelWheelSpec {
  id: string;
  center: Vec3;
  radius: number;
  periodSec: number;
  gondolas: number;
}

/** Schaukel an einem festen Punkt: Plattform schwingt in der Ebene x/y. */
export interface GipfelPendulumSpec {
  id: string;
  pivot: Vec3;
  length: number;
  /** Größter Ausschlag (Bogenmaß) und Dauer einer Schwingung. */
  swing: number;
  periodSec: number;
  phase: number;
}

export interface GipfelCourseSpec {
  id: GipfelCourseId;
  name: string;
  subtitle: string;
  difficulty: 'leicht' | 'mittel' | 'anspruchsvoll';
  defaultCamera: WorldCameraMode;
  skyColor: string;
  fogColor: string;
  spawn: Vec3;
  /** Blickrichtung am Start in der Verfolgerkamera (Bogenmaß, 0 = nach −z). */
  startYaw?: number;
  fallY: number;
  goalPos: Vec3;
  dioramaCenter: Vec3;
  dioramaDistance: number;
  /**
   * Strecke aus Kenney-Teilen (#1851): wird vom Kenney-Baukasten instanziert gezeichnet; tragende Teile stehen zusätzlich
   * als `hidden`-Blöcke in `blocks` (siehe `kenneySolidBlocks`), damit Kollision, Kontext und Server unverändert bleiben.
   */
  kenney?: readonly GipfelKenneyPart[];
  /** Zierde aus Kenney-Teilen, zusätzlich zur Verkleidung der Blöcke, ohne Kollision. */
  decor?: readonly GipfelKenneyPart[];
  /** Umgebung um die Strecke: See mit Ufer und Bergen (Standard), Wiese in Bodenhöhe oder keine (Innenraum). */
  surround?: 'see' | 'wiese' | 'keine';
  /** Richtzeit (ms) für die dritte Medaille der Kurskarte. */
  parMs: number;
  /** Rollende Kugeln, gerechnet aus der gemeinsamen Zeit (`kugeln.ts`). */
  balls?: readonly BallTrack[];
  /** Spiralberg als Dreiecksnetz (`gelaende.ts`); Figur, Kugeln und Bild nutzen dieselben Dreiecke. */
  spiral?: SpiralSpec;
  /** Zusätzliche Kollisionskörper, etwa gedrehte Zäune und Baumstämme am Spiralweg. */
  extraColliders?: readonly WorldStaticColliderSpec[];
  /** So tief (m) darf die Figur unter ihre letzte Fahne fallen, bevor sie sanft dorthin zurückgesetzt wird. */
  fallBelow?: number;
  /** Räder und Pendel, an denen Plattformen hängen (nur Bild; die Bewegung steht in `platforms`). */
  wheels?: readonly GipfelWheelSpec[];
  pendulums?: readonly GipfelPendulumSpec[];
  /** Optionaler Pfad zu einem Blender-GLB (`LevelLoader`), falls lokal nachbearbeitet (#1617). */
  glbUrl?: string;
  blocks: readonly GipfelStaticBlock[];
  bridges: readonly GipfelBridgeBlock[];
  platforms: readonly WorldPlatformSpec[];
  /** Schalter, Türen und Aufzüge (#2109): Lage der Fahrer folgt den Schalter-Ereignissen, siehe `@brett-und-blatt/physik3d/mechanism`. */
  mechanism?: MechanismSpec;
  /** Rätseltore sind Teil des Wegs (Fluchtraum): sie gelten auch bei abgeschaltetem Häkchen „Rätseltore“. */
  riddlesRequired?: boolean;
  springs: readonly GipfelSpringSpec[];
  checkpoints: readonly GipfelCheckpointSpec[];
  stars: readonly GipfelStarSpec[];
  riddleGates: readonly GipfelRiddleGateSpec[];
  coopSwitches: readonly GipfelCoopSwitchSpec[];
  deco: readonly GipfelDecoItem[];
  /** Windzonen, Leitern, Drehbalken, Rutschen, Schilder (alle optional). */
  windZones?: readonly GipfelWindSpec[];
  ladders?: readonly GipfelLadderSpec[];
  bars?: readonly GipfelBarSpec[];
  /** Gegner zum Draufspringen (Hin-und-her-Wege als Funktion der Zeit, siehe `@brett-und-blatt/physik3d/stomp`). */
  enemies?: readonly EnemySpec[];
  ramps?: readonly GipfelRampSpec[];
  signs?: readonly GipfelSignSpec[];
  /** Wandsprung-Schächte: zwei Wände im Abstand `x1 - x0` (m), Boden `floor`, Wandhöhen (nur Anzeige und Prüfung). */
  shafts?: readonly { id: string; x0: number; x1: number; floor: number; top: number }[];
  /** Hecht-Lücken (nur Anzeige und Prüfung): von Kante zu Kante auf gleicher Höhe. */
  diveGaps?: readonly { id: string; from: Vec3; to: Vec3 }[];
  /**
   * Wie viele Checkpoints beim Speedrun ausgelassen werden dürfen (Abkürzungen über Rätseltor oder Koop-Brücke
   * überspringen eine Fahne). Der letzte Checkpoint muss immer erreicht werden.
   */
  checkpointMaxSkip?: number;
}

function block(id: string, x: number, topY: number, z: number, w: number, h: number, d: number, theme: VoxelPlatformTheme): GipfelStaticBlock {
  return { id, center: [x, topY - h * 0.5, z], size: [w, h, d], theme };
}

function bridge(
  id: string,
  unlockKey: string,
  x: number,
  topY: number,
  z: number,
  w: number,
  h: number,
  d: number,
  theme: VoxelPlatformTheme,
): GipfelBridgeBlock {
  return { id, unlockKey, center: [x, topY - h * 0.5, z], size: [w, h, d], theme };
}

export const GIPFEL_COURSES: Readonly<Record<GipfelCourseId, GipfelCourseSpec>> = {
  meisterpfad: MEISTERPFAD,
  huepfhain: HUEPFHAIN,
  kenneypfad: KENNEYPFAD,
  dorfplatz: DORFPLATZ,
  schalterpfad: SCHALTERPFAD,
  fluchtraum: FLUCHTRAUM,
  muehlental: MUEHLENTAL,
  kullerturm: KULLERTURM,
  gipfelsturm: GIPFELSTURM,
  // -------------------------------------------------------------------------
  // Kurs 1: Wiesenpfad (2.5D-Einstieg, sanfte Sprünge, 1 Sprungfeder, 5 Sterne)
  wiesenpfad: {
    id: 'wiesenpfad',
    parMs: 14_000,
    name: 'Wiesenpfad',
    subtitle: 'Sonniger Einstieg über Stufen und eine erste Sprungfeder',
    difficulty: 'leicht',
    defaultCamera: 'side25d',
    skyColor: '#cde8f8',
    fogColor: '#cde8f8',
    spawn: [-15.5, 0.04, 0],
    fallY: -4.2,
    goalPos: [16.5, 4.0, 0],
    dioramaCenter: [0.5, 2.0, 0],
    dioramaDistance: 24,
    blocks: [
      block('wp-start', -14.0, 0.0, 0, 5.2, 1.4, 4.2, 'wiese'),
      // Sanftes Eis (Reibung 0,35) macht die erste Stufe rutschiger, ohne Gefahr.
      { ...block('wp-step-1', -8.8, 0.65, 0, 3.2, 1.2, 3.6, 'schnee'), look: '#cfeaf4', surface: { friction: 0.35 } },
      block('wp-step-2', -3.6, 1.35, 0, 3.4, 1.2, 3.6, 'holz'),
      block('wp-cp-pod', 1.8, 1.9, 0, 4.0, 1.4, 4.0, 'wiese'),
      block('wp-high-1', 7.4, 4.0, 0, 4.0, 1.2, 3.8, 'stein'),
      block('wp-goal-pod', 15.2, 4.0, 0, 5.2, 1.6, 4.4, 'wiese'),
    ],
    bridges: [],
    platforms: [
      { id: 'wp-plat-1', size: [2.6, 0.4, 2.8], start: [10.4, 3.8, 0], end: [12.1, 3.8, 0], speed: 1.5, pauseSec: 0.6, phase: 0 },
    ],
    springs: [
      { id: 'wp-spring-1', pos: [3.1, 1.9, 0], boost: 12.6 },
    ],
    checkpoints: [
      { id: 'wp-cp-1', pos: [1.4, 1.9, 0] },
    ],
    stars: [
      { id: 'wp-star-1', pos: [-8.8, 1.6, 0] },
      { id: 'wp-star-2', pos: [-3.6, 2.35, 0] },
      { id: 'wp-star-3', pos: [5.0, 4.35, 0] },
      { id: 'wp-star-4', pos: [7.4, 4.95, 0] },
      { id: 'wp-star-5', pos: [11.2, 5.05, 0] },
    ],
    riddleGates: [],
    coopSwitches: [],
    deco: [
      { id: 'wp-tree-1', pos: [-15.8, 0.0, -1.4], kind: 'laubbaum' },
      { id: 'wp-tree-2', pos: [17.8, 4.0, -1.5], kind: 'laubbaum' },
      { id: 'wp-flower-1', pos: [-12.3, 0.0, 1.4], kind: 'blumen' },
      { id: 'wp-flower-2', pos: [14.0, 4.0, 1.5], kind: 'blumen' },
      { id: 'wp-fence-1', pos: [-14.0, 0.0, -1.85], kind: 'zaun' },
    ],
  },

  // -------------------------------------------------------------------------
  // Kurs 2: Brückenschlucht (bewegte Plattformen, Sprungfedern, 6 Sterne)
  brueckenschlucht: {
    id: 'brueckenschlucht',
    parMs: 20_000,
    name: 'Brückenschlucht',
    subtitle: 'Schwebende Holzbrücken, Höhenaufzug und doppelte Sprungfedern',
    difficulty: 'mittel',
    defaultCamera: 'side25d',
    skyColor: '#d9ecfa',
    fogColor: '#d9ecfa',
    spawn: [-17.0, 0.04, 0],
    fallY: -4.8,
    goalPos: [18.0, 5.2, 0],
    dioramaCenter: [0.5, 2.5, 0],
    dioramaDistance: 27,
    blocks: [
      block('bs-start', -15.8, 0.0, 0, 4.6, 1.6, 4.0, 'stein'),
      // Langsames Förderband zum Ziel hin (1,5 m/s) trägt über die Mitte.
      { ...block('bs-mid-1', -6.2, 0.8, 0, 3.6, 1.4, 3.6, 'holz'), look: '#7c8a99', surface: { conveyor: [1.5, 0] } },
      block('bs-cp-1', -1.2, 3.4, 0, 3.8, 1.3, 3.8, 'stein'),
      block('bs-cp-2', 6.4, 2.2, 0, 4.2, 1.4, 3.8, 'wiese'),
      block('bs-top-1', 12.2, 5.2, 0, 3.2, 1.2, 3.6, 'holz'),
      block('bs-goal-pod', 17.4, 5.2, 0, 4.6, 1.6, 4.2, 'stein'),
    ],
    bridges: [],
    platforms: [
      { id: 'bs-plat-h', size: [2.6, 0.42, 2.8], start: [-12.0, 0.15, 0], end: [-9.2, 0.55, 0], speed: 1.9, pauseSec: 0.45, phase: 0 },
      { id: 'bs-plat-v', size: [2.6, 0.42, 2.8], start: [9.3, 2.1, 0], end: [9.3, 4.95, 0], speed: 1.65, pauseSec: 0.65, phase: 0.25 },
    ],
    springs: [
      { id: 'bs-spring-1', pos: [-5.1, 0.8, 0], boost: 13.4 },
      { id: 'bs-spring-2', pos: [7.6, 2.2, 0], boost: 14.0 },
    ],
    checkpoints: [
      { id: 'bs-cp-1-flag', pos: [-1.4, 3.4, 0] },
      { id: 'bs-cp-2-flag', pos: [5.6, 2.2, 0] },
    ],
    stars: [
      { id: 'bs-star-1', pos: [-10.6, 1.35, 0] },
      { id: 'bs-star-2', pos: [-3.6, 3.9, 0] },
      { id: 'bs-star-3', pos: [2.5, 4.25, 0] },
      { id: 'bs-star-4', pos: [6.4, 3.2, 0] },
      { id: 'bs-star-5', pos: [9.3, 5.85, 0] },
      { id: 'bs-star-6', pos: [14.7, 6.25, 0] },
    ],
    riddleGates: [],
    coopSwitches: [],
    deco: [
      { id: 'bs-rock-1', pos: [-17.2, 0.0, -1.3], kind: 'fels' },
      { id: 'bs-rock-2', pos: [18.8, 5.2, -1.35], kind: 'fels' },
      { id: 'bs-fence-1', pos: [-15.8, 0.0, -1.75], kind: 'zaun' },
      { id: 'bs-tree-1', pos: [6.2, 2.2, -1.35], kind: 'tanne' },
    ],
  },

  // -------------------------------------------------------------------------
  // Kurs 3: Wolkenstiege (3D-Inseln, Rätseltor-Abkürzung + Koop-Schalter)
  wolkenstiege: {
    id: 'wolkenstiege',
    parMs: 24_000,
    name: 'Wolkenstiege',
    subtitle: 'Schneeinseln im Himmel mit Rätseltor-Abkürzung und Koop-Brücke',
    difficulty: 'mittel',
    defaultCamera: 'third',
    skyColor: '#c3e2fb',
    fogColor: '#c3e2fb',
    spawn: [-12.0, 0.04, 5.0],
    fallY: -4.5,
    goalPos: [12.0, 5.0, -8.5],
    dioramaCenter: [0.0, 2.5, -1.8],
    dioramaDistance: 28,
    blocks: [
      block('ws-start', -11.0, 0.0, 5.0, 4.6, 1.4, 4.4, 'schnee'),
      block('ws-isle-1', -4.2, 0.8, 5.0, 4.2, 1.4, 4.2, 'holz'),
      // Rätseltor-Umweg (längerer Außenbogen über Z = +5 -> 0 -> -5)
      block('ws-detour-1', 2.4, 1.5, 5.0, 3.4, 1.2, 3.6, 'schnee'),
      block('ws-detour-2', 7.2, 2.4, 1.2, 3.4, 1.2, 3.6, 'holz'),
      // Hauptplatz nach dem Rätseltor (auch über Umweg erreichbar)
      block('ws-hub', 2.0, 2.9, -2.5, 5.0, 1.4, 4.6, 'schnee'),
      // Zielinsel (direkt hinter Koop-Brücke oder über hohen Aufzug rechts)
      block('ws-switch-side', 8.5, 3.4, -3.5, 3.8, 1.3, 3.8, 'holz'),
      block('ws-goal-pod', 11.4, 5.0, -8.5, 5.0, 1.6, 4.8, 'schnee'),
    ],
    bridges: [
      // Rätseltor-Abkürzungsbrücke: direkt von ws-isle-1 (-4.2, +5) nach ws-hub (-0.2, +0.2)
      bridge('ws-riddle-bridge', 'ws-gate-1', -1.8, 1.85, 1.2, 3.2, 0.36, 4.6, 'holz'),
      // Koop-Schalter-Brücke: direkte breite Rampe von ws-hub nach ws-goal-pod
      bridge('ws-coop-bridge', 'ws-switch-1', 6.4, 4.1, -6.2, 4.6, 0.36, 3.2, 'wiese'),
    ],
    platforms: [
      { id: 'ws-plat-1', size: [2.6, 0.4, 2.6], start: [-7.5, 0.25, 5.0], end: [-7.1, 0.65, 5.0], speed: 1.2, pauseSec: 0.4, phase: 0 },
      { id: 'ws-plat-2', size: [2.8, 0.42, 2.8], start: [11.0, 3.5, -4.8], end: [11.0, 4.95, -5.8], speed: 1.5, pauseSec: 0.6, phase: 0.2 },
    ],
    springs: [
      { id: 'ws-spring-1', pos: [-3.4, 0.8, 3.6], boost: 12.8 },
      { id: 'ws-spring-2', pos: [9.0, 3.4, -3.5], boost: 13.6 },
    ],
    checkpoints: [
      { id: 'ws-cp-1', pos: [-4.4, 0.8, 5.2] },
      { id: 'ws-cp-2', pos: [1.6, 2.9, -2.5] },
    ],
    stars: [
      { id: 'ws-star-1', pos: [-4.2, 1.8, 5.0] },
      { id: 'ws-star-2', pos: [2.4, 2.5, 5.0] },
      { id: 'ws-star-3', pos: [7.2, 3.4, 1.2] },
      { id: 'ws-star-4', pos: [2.0, 3.9, -2.5] },
      { id: 'ws-star-5', pos: [6.4, 5.1, -6.2] },
      { id: 'ws-star-6', pos: [11.0, 5.9, -5.5] },
    ],
    riddleGates: [
      {
        id: 'ws-gate-1',
        label: 'Wolken-Rätseltor',
        gatePos: [-3.2, 1.6, 3.8],
        gateHalf: [1.1, 1.2, 1.1],
        bridgeBlockId: 'ws-riddle-bridge',
        shortcutTarget: [2.0, 3.0, -2.5],
      },
    ],
    coopSwitches: [
      {
        id: 'ws-switch-1',
        label: 'Brückenschalter',
        pos: [3.2, 2.95, -3.8],
        half: [0.9, 0.7, 0.9],
        bridgeBlockId: 'ws-coop-bridge',
        holdSecondsSolo: 18,
        holdSecondsMulti: 7,
      },
    ],
    deco: [
      { id: 'ws-tree-1', pos: [-12.2, 0.0, 3.6], kind: 'tanne' },
      { id: 'ws-tree-2', pos: [12.8, 5.0, -10.0], kind: 'tanne' },
      { id: 'ws-rock-1', pos: [0.4, 2.9, -4.0], kind: 'fels' },
    ],
  },

  // -------------------------------------------------------------------------
  // Kurs 4: Brezelgipfel (3D-Bergspirale zur Fachwerkhütte, 7 Sterne)
  brezelgipfel: {
    id: 'brezelgipfel',
    parMs: 30_000,
    name: 'Mutschelgipfel',
    subtitle: 'Aufstieg rund um den Berg zur leuchtenden Gipfelhütte',
    difficulty: 'anspruchsvoll',
    defaultCamera: 'third',
    skyColor: '#d2e7f7',
    fogColor: '#d2e7f7',
    spawn: [-10.0, 0.04, 8.0],
    fallY: -4.5,
    goalPos: [0.0, 7.2, -1.6],
    dioramaCenter: [0.0, 3.6, 0.5],
    dioramaDistance: 29,
    blocks: [
      block('bg-base', -9.2, 0.0, 8.0, 4.6, 1.4, 4.4, 'wiese'),
      block('bg-ledge-1', -3.0, 0.9, 8.0, 4.0, 1.4, 3.8, 'stein'),
      block('bg-ledge-2', 4.8, 2.2, 6.4, 4.2, 1.4, 3.8, 'wiese'),
      block('bg-east-cp', 8.2, 3.8, -0.5, 4.4, 1.4, 4.4, 'holz'),
      block('bg-north-1', 4.0, 5.2, -7.2, 4.0, 1.4, 3.8, 'stein'),
      block('bg-west-cp', -4.2, 5.6, -6.2, 4.4, 1.4, 4.2, 'wiese'),
      block('bg-summit', 0.0, 7.2, 0.0, 6.6, 1.8, 6.2, 'wiese'),
    ],
    bridges: [
      // Rätseltor-Abkürzung von bg-ledge-1 (-3, 0.9, 8) Richtung bg-summit-Anschluss (-3.2, 4.8, -1.0)
      bridge('bg-riddle-bridge', 'bg-gate-1', -3.4, 3.4, 2.2, 3.0, 0.36, 4.8, 'holz'),
      // Koop-Schalter-Brücke von bg-west-cp direkt auf das Gipfelplateau
      bridge('bg-coop-bridge', 'bg-switch-1', -2.2, 6.4, -3.2, 3.2, 0.36, 3.8, 'holz'),
    ],
    platforms: [
      { id: 'bg-plat-1', size: [2.6, 0.42, 2.6], start: [1.0, 1.35, 7.2], end: [2.0, 2.0, 6.8], speed: 1.5, pauseSec: 0.4, phase: 0 },
      { id: 'bg-plat-2', size: [2.6, 0.42, 2.6], start: [0.0, 5.3, -6.7], end: [-1.4, 5.55, -6.4], speed: 1.8, pauseSec: 0.4, phase: 0.3 },
    ],
    springs: [
      { id: 'bg-spring-1', pos: [6.4, 2.2, 5.2], boost: 12.8 },
      { id: 'bg-spring-2', pos: [7.8, 3.8, -2.0], boost: 13.0 },
      { id: 'bg-spring-3', pos: [-3.4, 5.6, -4.7], boost: 13.5 },
    ],
    // Die Rätseltor-Abkürzung überspringt die Fahne im Osten.
    checkpointMaxSkip: 1,
    checkpoints: [
      { id: 'bg-cp-1', pos: [8.2, 3.8, 0.2] },
      { id: 'bg-cp-2', pos: [-4.4, 5.6, -6.6] },
    ],
    stars: [
      { id: 'bg-star-1', pos: [-3.0, 1.9, 8.0] },
      { id: 'bg-star-2', pos: [4.8, 3.2, 6.4] },
      { id: 'bg-star-3', pos: [8.2, 4.8, -0.5] },
      { id: 'bg-star-4', pos: [4.0, 6.2, -7.2] },
      { id: 'bg-star-5', pos: [-0.7, 6.6, -6.5] },
      { id: 'bg-star-6', pos: [-2.2, 7.4, -3.2] },
      { id: 'bg-star-7', pos: [0.0, 8.3, 1.8] },
    ],
    riddleGates: [
      {
        id: 'bg-gate-1',
        label: 'Gipfel-Rätseltor',
        gatePos: [-3.0, 1.7, 6.6],
        gateHalf: [1.0, 1.2, 1.0],
        bridgeBlockId: 'bg-riddle-bridge',
        shortcutTarget: [-3.4, 5.8, -5.8],
      },
    ],
    coopSwitches: [
      {
        id: 'bg-switch-1',
        label: 'Gipfelschalter',
        pos: [-5.3, 5.65, -5.2],
        half: [0.9, 0.7, 0.9],
        bridgeBlockId: 'bg-coop-bridge',
        holdSecondsSolo: 18,
        holdSecondsMulti: 7,
      },
    ],
    deco: [
      {
        id: 'bg-house',
        pos: [0.0, 7.2, 0.8],
        yaw: Math.PI,
        kind: 'haus',
      },
      { id: 'bg-tree-1', pos: [-10.5, 0.0, 6.5], kind: 'tanne' },
      { id: 'bg-tree-2', pos: [9.5, 3.8, 1.0], kind: 'laubbaum' },
      { id: 'bg-tree-3', pos: [2.4, 7.2, 1.6], kind: 'tanne' },
      { id: 'bg-flower-1', pos: [-2.2, 7.2, 1.8], kind: 'blumen' },
      { id: 'bg-rock-1', pos: [5.5, 2.2, 7.6], kind: 'fels' },
    ],
  },
};

export function isGipfelCourseId(id: string | undefined): id is GipfelCourseId {
  return (GIPFEL_COURSE_ORDER as readonly (string | undefined)[]).includes(id);
}

export function getGipfelCourse(id?: string): GipfelCourseSpec {
  if (isGipfelCourseId(id)) return GIPFEL_COURSES[id];
  return GIPFEL_COURSES.wiesenpfad;
}

/** Keilnetz einer Rutsche oder Schräge (geschlossen, für Rapier-TriMesh und Darstellung). */
export function buildRampTrimesh(ramp: GipfelRampSpec): { vertices: Float32Array; indices: Uint32Array } {
  const { x0, x1, y0, y1, z0, z1, base } = ramp;
  const vertices = new Float32Array([
    x0, base, z0, x1, base, z0, x1, y1, z0, x0, y0, z0,
    x0, base, z1, x1, base, z1, x1, y1, z1, x0, y0, z1,
  ]);
  const indices = new Uint32Array([
    3, 7, 6, 3, 6, 2, 0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 4, 0, 3, 4, 3, 7, 1, 5, 6, 1, 6, 2, 4, 5, 1, 4, 1, 0,
  ]);
  return { vertices, indices };
}

/** Statische Collider (feste Blöcke + schaltbare Brücken-Collider über `disabledColliderIds` + Rutschen). */
export function buildCourseStaticColliders(course: GipfelCourseSpec): WorldStaticColliderSpec[] {
  const out: WorldStaticColliderSpec[] = [];
  for (const b of course.blocks) {
    out.push({
      kind: 'cuboid',
      id: b.id,
      position: [...b.center],
      half: [b.size[0] * 0.5, b.size[1] * 0.5, b.size[2] * 0.5],
      ...(b.surface ? { surface: b.surface } : {}),
      ...(b.wall ? { wall: b.wall } : {}),
    });
  }
  for (const br of course.bridges) {
    out.push({
      kind: 'cuboid',
      id: br.id,
      position: [...br.center],
      half: [br.size[0] * 0.5, br.size[1] * 0.5, br.size[2] * 0.5],
    });
  }
  for (const r of course.ramps ?? []) {
    out.push({ kind: 'trimesh', id: r.id, ...buildRampTrimesh(r), ...(r.surface ? { surface: r.surface } : {}) });
  }
  if (course.spiral) {
    const { vertices, indices } = buildSpiral(course.spiral);
    out.push({ kind: 'trimesh', id: `${course.id}-berg`, vertices, indices, wall: { noJump: true, noLedge: true } });
  }
  out.push(...(course.extraColliders ?? []));
  return out;
}

/** Fläche (x/z) der festen Strecke, ohne Rand. */
export function courseArea(course: GipfelCourseSpec): { x0: number; x1: number; z0: number; z1: number } {
  const area = { x0: course.spawn[0], x1: course.spawn[0], z0: course.spawn[2], z1: course.spawn[2] };
  const add = (x: number, z: number, hx: number, hz: number) => {
    area.x0 = Math.min(area.x0, x - hx);
    area.x1 = Math.max(area.x1, x + hx);
    area.z0 = Math.min(area.z0, z - hz);
    area.z1 = Math.max(area.z1, z + hz);
  };
  for (const b of course.blocks) add(b.center[0], b.center[2], b.size[0] / 2, b.size[2] / 2);
  if (course.spiral) add(course.spiral.center[0], course.spiral.center[2], course.spiral.r0 + course.spiral.width, course.spiral.r0 + course.spiral.width);
  return area;
}

/** Reihenfolge der Checkpoints des Kurses (Streckenreihenfolge, ohne Start) für Speedrun und Plausibilität. */
export function courseCheckpointOrder(course: GipfelCourseSpec): string[] {
  return course.checkpoints.map((c) => c.id);
}

/** Mechaniken des Bewegungskerns, die der Kurs laut Daten zeigt. */
export function courseFeatures(course: GipfelCourseSpec): Set<GipfelFeature> {
  const f = new Set<GipfelFeature>();
  const surfaces = [...course.blocks.map((b) => b.surface), ...course.platforms.map((p) => p.surface), ...(course.ramps ?? []).map((r) => r.surface)];
  for (const sf of surfaces) {
    if (!sf) continue;
    if (sf.friction !== undefined && sf.friction < 0.5 && !sf.slide) f.add('ice');
    if (sf.conveyor) f.add('conveyor');
    if (sf.bounce) f.add('bounce');
    if (sf.slide) f.add('slide');
  }
  if ((course.windZones ?? []).length > 0) f.add('wind');
  for (const b of course.blocks) {
    if (b.wall?.run) f.add('wallRun');
    if (b.wall?.noJump) f.add('noWallJump');
  }
  if ((course.ladders ?? []).length > 0) f.add('ladder');
  if ((course.diveGaps ?? []).length > 0) f.add('diveGap');
  if (course.platforms.length > 0) f.add('movingPlatform');
  if ((course.balls ?? []).length > 0) f.add('balls');
  if ((course.bars ?? []).length > 0) f.add('bar');
  if (course.mechanism && course.mechanism.movers.length > 0) f.add('mechanism');
  if ((course.shafts ?? []).length > 0) f.add('wallJump');
  // Kante: aneinanderstoßende Blöcke, die 2 bis 3 m höher sind (nur mit Kante greifen und Hochziehen erreichbar).
  for (const a of course.blocks) {
    for (const b of course.blocks) {
      if (a === b) continue;
      const touching = Math.abs(b.center[0] - b.size[0] / 2 - (a.center[0] + a.size[0] / 2)) < 0.01;
      const rise = b.center[1] + b.size[1] / 2 - (a.center[1] + a.size[1] / 2);
      if (touching && rise >= 2 && rise <= 3) f.add('ledge');
    }
  }
  return f;
}

/** Alle Sensorzonen eines Kurses (Checkpoints, Sprungfedern, Sterne, Tore, Schalter, Fallzone, Ziel). */
export function buildCourseSensors(
  course: GipfelCourseSpec,
  options: { riddlesEnabled?: boolean } = {},
): WorldSensorSpec[] {
  const out: WorldSensorSpec[] = [];

  for (const cp of course.checkpoints) {
    out.push({
      id: cp.id,
      kind: 'checkpoint',
      position: [cp.pos[0], cp.pos[1] + 0.75, cp.pos[2]],
      half: cp.half ? [...cp.half] : [1.0, 0.9, 1.0],
    });
  }

  for (const sp of course.springs) {
    out.push({
      id: sp.id,
      kind: 'spring',
      position: [sp.pos[0], sp.pos[1] + 0.45, sp.pos[2]],
      half: [0.85, 0.5, 0.85],
      boost: sp.boost,
    });
  }

  for (const st of course.stars) {
    out.push({
      id: st.id,
      kind: 'collectible',
      position: [...st.pos],
      half: [0.65, 0.7, 0.65],
    });
  }

  if (options.riddlesEnabled !== false) {
    for (const gate of course.riddleGates) {
      out.push({
        id: gate.id,
        kind: 'gate',
        position: [...gate.gatePos],
        half: [...gate.gateHalf],
        tag: gate.bridgeBlockId,
      });
    }
  }

  for (const sw of course.coopSwitches) {
    out.push({
      id: sw.id,
      kind: 'trigger',
      position: [sw.pos[0], sw.pos[1] + 0.4, sw.pos[2]],
      half: [...sw.half],
      tag: sw.bridgeBlockId,
    });
  }

  for (const w of course.windZones ?? []) {
    out.push({ id: w.id, kind: 'wind', position: [...w.pos], half: [...w.half], wind: [...w.wind] });
  }
  for (const l of course.ladders ?? []) {
    out.push({ id: l.id, kind: 'ladder', position: [...l.pos], half: [...l.half], normal: [...l.normal] });
  }

  out.push({
    id: `${course.id}-goal`,
    kind: 'goal',
    position: [course.goalPos[0], course.goalPos[1] + 1.0, course.goalPos[2]],
    half: [1.1, 1.2, 1.1],
  });

  const area = courseArea(course);
  // Kinderfreundliche Fall-Rücksprungzone deutlich unterhalb aller Podeste.
  out.push({
    id: `${course.id}-fall`,
    kind: 'hazard',
    position: [(area.x0 + area.x1) / 2, course.fallY - 1.5, (area.z0 + area.z1) / 2],
    half: [(area.x1 - area.x0) / 2 + 45, 1.5, (area.z1 - area.z0) / 2 + 45],
  });

  return out;
}

const cleanZero = (n: number): number => (Math.abs(n) < 1e-7 ? 0 : n);

/** Projiziert Stick-/WASD-Eingaben relativ zu Kameramodus und aktuellem `lookYaw`. */
export function projectGipfelMove(
  move: Vec2,
  cameraMode: WorldCameraMode,
  lookYaw: number,
): { x: number; z: number } {
  const rightInput = Number.isFinite(move[0]) ? move[0] : 0;
  const forwardInput = Number.isFinite(move[1]) ? move[1] : 0;

  if (cameraMode === 'side25d') {
    return { x: cleanZero(rightInput), z: cleanZero(-forwardInput * 0.5) };
  }
  if (cameraMode === 'topdown' || cameraMode === 'vrDiorama') {
    return { x: cleanZero(rightInput), z: cleanZero(-forwardInput) };
  }

  const yaw = Number.isFinite(lookYaw) ? lookYaw : 0;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: cleanZero(rightInput * cos - forwardInput * sin),
    z: cleanZero(-rightInput * sin - forwardInput * cos),
  };
}
