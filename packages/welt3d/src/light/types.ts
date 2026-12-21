/*
 * Reines Daten- und Schnittstellen-Modell für Echtzeit-2D/3D-Welten (#1611, W0 #1612).
 * Strikt frei von `three`, `@react-three/*`, Rapier, `react` und Browser-DOM-APIs.
 */

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

export const WORLD_CAMERA_MODES = ['third', 'first', 'side25d', 'topdown', 'vrDiorama'] as const;
export type WorldCameraMode = (typeof WORLD_CAMERA_MODES)[number];

export const WORLD_GENRES = ['jump-and-run', 'builder', 'voxel', 'strategy', 'adventure'] as const;
export type WorldGenre = (typeof WORLD_GENRES)[number];

export interface WorldInfo {
  /** Muss exakt dem Ordnernamen unter `packages/worlds/<id>` entsprechen. */
  id: string;
  name: string;
  description: string;
  genre: WorldGenre;
  players: { min: number; max: number };
  /** Unterstützte Kameras; `cameras[0]` ist der Standard auf Desktop und Handy. */
  cameras: readonly WorldCameraMode[];
  /** Standardkamera in VR (meist `'vrDiorama'`, bei Voxel optional `'first'`). */
  vrCamera: WorldCameraMode;
  /** Pflicht-Kurzanleitung. */
  howToPlay: readonly string[];
  /** Noch in Entwicklung: erscheint nicht in der öffentlichen Bibliothek. */
  draft?: boolean;
  unlisted?: boolean;
  /** Verknüpft serverseitige Weltspeicherung in W9 mit dem Schul-Schalter (`#1359`). */
  requiresServerSaveFeature?: boolean;
  /**
   * Die Welt zeichnet ihr HUD mit `@brett-und-blatt/hud` (#1802). Die Web-App blendet dann ihren eigenen Reaktionsknopf aus
   * und reicht die Reaktionen als `reactionChoices` an das Radialmenü der Welt (H2 #1805).
   */
  hud?: boolean;
  /** Unfertige Welt („Experiment“): bleibt erreichbar, erscheint aber nicht in Start-Regal und Bibliothek, sondern im Forschungslabor. */
  experiment?: boolean;
}

/** Plattformunabhängiger Eingabezustand pro Simulationsschritt (60/72 Hz). */
export interface WorldInput {
  /** Normierter Bewegungsvektor [-1..1] in Kamera- bzw. Achsenrichtung (x = rechts, z = vor). */
  move: Vec2;
  /** Blickänderung in Radiant pro Schritt (yaw, pitch). */
  lookDelta: Vec2;
  /** Aktueller Blickwinkel um Y (Radiant). */
  lookYaw: number;
  jumpHeld: boolean;
  /** Flanke: nur im ersten Schritt des Tastendrucks `true`. */
  jumpPressed: boolean;
  primaryPressed: boolean;
  secondaryPressed: boolean;
  sprintHeld: boolean;
  /** Flanke des Aktionsknopfes (#1762, M3): Hecht, an Kante oder Leiter loslassen. Fehlt bei älteren Quellen (= `false`). */
  actionPressed?: boolean;
  /** Duck-Taste gehalten (#1831): Ducken, Kriechen, Rolle. Tastatur `Z` (physische Taste links unten; auf deutscher Tastatur mit `Y` beschriftet), Gamepad `B` oder rechter Stick-Klick, Touch-Knopf „Ducken“. Fehlt bei älteren Quellen (= `false`). */
  crouchHeld?: boolean;
  /** Optionaler Clip-Wunsch für Schicht `'oben'` (z. B. `'winken'`). */
  emote?: string | null;
}

export const EMPTY_WORLD_INPUT: WorldInput = {
  move: [0, 0],
  lookDelta: [0, 0],
  lookYaw: 0,
  jumpHeld: false,
  jumpPressed: false,
  primaryPressed: false,
  secondaryPressed: false,
  sprintHeld: false,
  emote: null,
};

export function emptyWorldInput(): WorldInput {
  return {
    move: [0, 0],
    lookDelta: [0, 0],
    lookYaw: 0,
    jumpHeld: false,
    jumpPressed: false,
    primaryPressed: false,
    secondaryPressed: false,
    sprintHeld: false,
    emote: null,
  };
}

const finiteOrZero = (value: number | undefined): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** Bereinigt rohe oder fehlerhafte Eingaben und normiert `move` auf den Einheitskreis (`hypot <= 1`). */
export function clampWorldInput(input: Partial<WorldInput>): WorldInput {
  let mx = Math.max(-1, Math.min(1, finiteOrZero(input.move?.[0])));
  let mz = Math.max(-1, Math.min(1, finiteOrZero(input.move?.[1])));
  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  const dyaw = Math.max(-Math.PI, Math.min(Math.PI, finiteOrZero(input.lookDelta?.[0])));
  const dpitch = Math.max(-Math.PI, Math.min(Math.PI, finiteOrZero(input.lookDelta?.[1])));
  const lookYaw = finiteOrZero(input.lookYaw);
  return {
    move: [mx, mz],
    lookDelta: [dyaw, dpitch],
    lookYaw,
    jumpHeld: Boolean(input.jumpHeld),
    jumpPressed: Boolean(input.jumpPressed),
    primaryPressed: Boolean(input.primaryPressed),
    secondaryPressed: Boolean(input.secondaryPressed),
    sprintHeld: Boolean(input.sprintHeld),
    actionPressed: Boolean(input.actionPressed),
    crouchHeld: Boolean(input.crouchHeld),
    emote: typeof input.emote === 'string' && input.emote.length > 0 ? input.emote : null,
  };
}

export interface WorldPlayerState {
  id: string;
  seat: number;
  name: string;
  /** Serialisierte `FigureSpec` aus `@brett-und-blatt/engine`. */
  figure: string;
  pos: [number, number, number];
  vel: [number, number, number];
  yaw: number;
  grounded: boolean;
  /** Aktiver Haupt-Clip aus `FIGURE_CATALOG`. */
  clip: string;
  /** Optionaler Clip auf Schicht `'oben'`. */
  overClip?: string | null;
  score: number;
  checkpoint: [number, number, number];
}

export const WORLD_CONTEXT_OBJECT_KINDS = ['platform', 'goal', 'collectible', 'building', 'npc', 'player', 'trigger'] as const;
export type WorldContextObjectKind = (typeof WORLD_CONTEXT_OBJECT_KINDS)[number];

export interface WorldContextObject {
  id: string;
  kind: WorldContextObjectKind;
  pos: Vec3;
  dist: number;
}

export interface WorldContextMetrics {
  fps: number;
  drawCalls: number;
  triangles: number;
  lights: number;
}

/**
 * Maschinenlesbarer Szenenbaum für automatisierte Agenten- & Playwright-Tests (`__worldContext`,
 * inspiriert von Google XR Blocks `xb.context`).
 */
export interface WorldContext {
  worldId: string;
  camera: WorldCameraMode;
  tick: number;
  player: {
    pos: Vec3;
    vel: Vec3;
    grounded: boolean;
    clip: string;
    score: number;
  } | null;
  nearbyObjects: readonly WorldContextObject[];
  metrics?: WorldContextMetrics;
}

export interface WorldStepResult<State, Event> {
  state: State;
  events: Event[];
}

/** Deterministische reine Welt-Simulation ohne Grafik- oder DOM-Zugriff. */
export interface WorldModule<State, Event = unknown, Snapshot = State> {
  info: WorldInfo;
  setup(seats: number, options: Record<string, string>, seed: string): State;
  step(state: State, inputs: ReadonlyMap<string, WorldInput>, dt: number): WorldStepResult<State, Event>;
  applyRemoteEvent?(state: State, event: Event): State;
  snapshot(state: State): Snapshot;
  restore(snapshot: Snapshot): State;
  contextOf(state: State, localPlayerId: string): WorldContext;
}

/** Weltmodul mit beliebigen Typen für Listen, Tests und die Laufzeit. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyWorldModule = WorldModule<any, any, any>;

/** Kompakter Box-/Voxel-Bauplan (analog zu `FigureBlock` in `@brett-und-blatt/engine`). */
export interface VoxelBox {
  at: Vec3;
  size: Vec3;
  color: string;
  outline?: boolean;
  glow?: boolean;
}

export interface VoxelBlueprint {
  id: string;
  bounds: Vec3;
  boxes: readonly VoxelBox[];
}

/** Feste Chunk-Größe für Voxel-Welten (W8). */
export const CHUNK_SIZE = 16;
export const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE;

export type ChunkCoord = readonly [number, number, number];

export interface ChunkData {
  coord: ChunkCoord;
  /** Flaches Array der Länge `CHUNK_VOLUME` (Block-Kennung 0 = Luft). */
  blocks: Uint8Array;
  /**
   * Zustand je Block (Welten-Ausbau 3.C, #1843), gleiche Länge wie `blocks`: Bits 0–1 Richtung (0 Nord, 1 Ost, 2 Süd,
   * 3 West), Bit 2 oben/unten, Bit 3 offen. Entsteht erst beim ersten Block mit Zustand ≠ 0 im Chunk, sonst fehlt es.
   */
  meta?: Uint8Array;
  revision: number;
}

/** Kompaktes Posenpaket für `WorldNet` über den WebRTC-Kanal `pose` (W4). */
export interface WorldPosePacket {
  seat: number;
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  clip: string;
  flags: number;
  seq: number;
}

/** Abstrakter Echtzeit-Transport (W4: WebRTC-Mesh, später erweiterbar für Server-Relay). */
export interface WorldNetTransport<Event = unknown> {
  readonly isHost: boolean;
  readonly localMemberId: string;
  sendPose(packet: WorldPosePacket): void;
  sendEvent(event: Event): void;
  onPose(handler: (fromMemberId: string, packet: WorldPosePacket) => void): () => void;
  onEvent(handler: (fromMemberId: string, event: Event) => void): () => void;
  dispose(): void;
}
