import { figureFromSeed, serializePlayerFigure } from '@brett-und-blatt/engine';
import {
  FIXED_STEP,
  applyBounce,
  characterConfigFor,
  createDiveMotion,
  createLadderMotion,
  createLedgeMotion,
  createWallMotion,
  finishCharacterMotion,
  isOnLedge,
  stepCharacterVelocity,
  wallContactFromNormal,
  type CharacterEnvironment,
  type CharacterMotionState,
  type CharacterMoveInput,
  type CharacterPhysicsConfig,
  type DiveMotion,
  type LadderMotion,
  type LedgeMotion,
  type StaggerMotion,
  type WallMotion,
} from '@brett-und-blatt/physik3d/character';
import {
  DEFAULT_PUSH_CONFIG,
  applyPush,
  createPushSender,
  detectPushHits,
  separationOffset,
  tickPushSender,
  type PushConfig,
  type PushNeighbor,
  type PushSenderState,
} from '@brett-und-blatt/physik3d/push';
import {
  createFigureAnimState,
  stepFigureAnim,
  type FigureAnimState,
  type Vec2,
  type Vec3,
  type WorldCameraMode,
  type WorldContext,
  type WorldContextObject,
  type WorldInput,
  type WorldModule,
} from '@brett-und-blatt/welt3d/light';
import {
  ARENA_HALF,
  BASE_RADIUS,
  CARRY_CAP,
  GROUND_Y,
  ITEM_PICK_RADIUS,
  ITEM_RESPAWN_MS,
  ROUND_DURATION_MS,
  STAR_THRESHOLDS,
  buildField,
  groundHeightAt,
  hazardPush,
  ladderAt,
  ledgeAt,
  resolveObstacles,
  resolvePodiums,
  surfaceAt,
  wallNormalAt,
  windAt,
  type Field,
} from './field';
import { meta } from './meta';

/*
 * Reine deterministische `WorldModule`-Simulation für „Sammelfieber“ (#1690).
 * Strikt frei von `three`, `@react-three/*`, Rapier und DOM-APIs.
 * Menschen werden über `inputs` gesteuert (`p0`, `p1` …), Bots (`b0`, `b1` …) entscheiden selbst.
 *
 * Bewegung (Bewegungskern M0–M6): jede Figur läuft im festen 60-Hz-Schritt durch `stepCharacterVelocity` aus
 * `@brett-und-blatt/physik3d/character` (Profil `precise`: Coyote-Zeit, Sprungpuffer, variable Sprunghöhe, Sprint,
 * Hecht, Kante, Leiter, Wandrutschen/-sprung). Boden, Podeste und Oberflächen (Eis, Band, Sprungfeld, Aufwind)
 * rechnet dieses Modul rein nach (kein Rapier): dieselben Funktionen wie im Bewegungslabor, nur mit einer einfachen
 * Bodenebene. Stöße (Hecht, Rennkontakt, Balken, Tor) laufen über `pushLight`; es gibt nie Schaden, ein Stolpernder
 * lässt höchstens eine getragene Brezel fallen (sie liegt dann wieder auf dem Feld).
 */

export const HUMAN_SPEED = 5.4;
export const SPRINT_SPEED = 7;
export const BOT_SPEED = 4.3;
export const MAX_PLAYERS = 8;
/** Der feste Simulationsschritt (60 Hz); größere Zeitschritte werden in gleich lange Teilschritte zerlegt. */
export const SAMMEL_STEP = FIXED_STEP;

/** Bewegungsprofil `precise` mit dem Lauftempo von Sammelfieber (das Profil selbst bleibt unverändert). */
export const SAMMEL_CONFIG: CharacterPhysicsConfig = { ...characterConfigFor('precise'), walkSpeed: HUMAN_SPEED, sprintSpeed: SPRINT_SPEED };
/** Stöße: Kontakt zählt erst beim Anrennen (Sprint gegen Stehende), damit gewöhnliches Gedränge am Korb nicht stolpert. */
export const SAMMEL_PUSH_CONFIG: PushConfig = { ...DEFAULT_PUSH_CONFIG, contactMinRelSpeed: 5.5 };
/** Zeit (ms), die ein fallen gelassenes Stück niemand einsammeln kann (Wurfzeit). */
export const DROP_LOCK_MS = 600;
/** Wie weit (m) ein fallen gelassenes Stück in Stoßrichtung fliegt. */
export const DROP_THROW = 1.6;

/** Zustand der Bewegungsmechaniken einer Figur (Rest steht in `pos`, `vel`, `grounded`). */
export interface SammelMotion {
  coyoteMs: number;
  jumpBufferMs: number;
  jumpCutApplied: boolean;
  wall: WallMotion;
  dive: DiveMotion;
  ledge: LedgeMotion;
  ladder: LadderMotion;
  /** Fehlt, solange die Figur nicht gestoßen wurde. */
  stagger?: StaggerMotion;
}

export interface SammelPlayerState {
  id: string;
  seat: number;
  name: string;
  figure: string;
  bot: boolean;
  pos: [number, number, number];
  vel: [number, number, number];
  yaw: number;
  grounded: boolean;
  /** Kennungen der getragenen Sammelstücke (höchstens `CARRY_CAP`). */
  carry: string[];
  /** Summe der von dieser Figur abgelieferten Punkte. */
  delivered: number;
  anim: FigureAnimState;
  motion: SammelMotion;
  /** Abklingzeit und Nummer der eigenen Stöße. */
  push: PushSenderState;
  /** Nur Bots (H5 #1808): Auftrag eines Menschen; fehlt, solange der Bot selbst entscheidet. */
  order?: SammelOrder;
}

/**
 * Auftrag an einen Bot (Strategie-Probe H5 #1808, strikt gewaltfrei): `korb` bringt die getragenen Brezeln sofort zum Korb
 * (der Auftrag endet dort), `sammeln` mit `at` sammelt bevorzugt rund um diesen Punkt (bis zu `ORDER_AREA` Meter) und kommt
 * nur mit vollem Korb zurück. Ohne Auftrag sammelt der Bot, wo es am nächsten ist.
 */
export interface SammelOrder {
  kind: 'sammeln' | 'korb';
  at?: [number, number];
}
/** Umkreis (m) um den Sammelpunkt eines Auftrags, in dem ein Bot nach Brezeln sucht. */
export const ORDER_AREA = 6;

export interface SammelItemState {
  id: string;
  alive: boolean;
  respawnAtMs: number;
  /** Nur bei einem fallen gelassenen Stück: Fundort (x, z) und Standhöhe; fehlt am Ursprungsort. */
  at?: [number, number];
  y?: number;
  /** Bis zu dieser Spielzeit (ms) kann ein fallen gelassenes Stück niemand aufheben. */
  pickAtMs?: number;
}

export type SammelPhase = 'play' | 'done';

/** Eine Figur eines anderen Geräts (nur Lage und Tempo), wie sie die Bühne aus den Netz-Posen füllt. */
export interface SammelNeighbor {
  id: string;
  pos: [number, number, number];
  vel: [number, number, number];
}

export interface SammelState {
  tick: number;
  elapsedMs: number;
  seed: string;
  camera: WorldCameraMode;
  phase: SammelPhase;
  teamScore: number;
  /** Anteil von `teamScore`, den Bots abgeliefert haben (zählt für Sterne nur begrenzt, siehe `starScore`). */
  botScore: number;
  stars: number;
  items: SammelItemState[];
  players: SammelPlayerState[];
  /** Figuren anderer Geräte in der Nähe (für Stöße und weiche Kollision); die Bühne setzt sie vor jedem Schritt. */
  neighbors: SammelNeighbor[];
}

export type SammelEvent =
  | { type: 'pickup'; itemId: string; by: string }
  | { type: 'deliver'; by: string; count: number; value: number }
  | { type: 'finish'; teamScore: number; stars: number; by: string }
  | { type: 'reset'; by: string }
  /** Ein gestolperter Spieler lässt sein oberstes Stück fallen; es liegt bei `(x, z)` in der Höhe `y` wieder auf dem Feld. */
  | { type: 'drop'; itemId: string; by: string; x: number; z: number; y: number }
  /** Host → alle (#1713): Posen der vom Host simulierten Bots; Form je Eintrag siehe `SammelBotWire`. */
  | { type: 'bots'; by: string; list: SammelBotWire[] }
  /** Nur lokal (nie auf dem Draht): `by` stolpert, ausgelöst von `from` (Spieler, Balken `balken0`, Tor `tor0`). */
  | { type: 'stumble'; by: string; from: string }
  /** Nur lokal: `by` hat eine Figur eines anderen Geräts getroffen; die Bühne schickt `to` den Stoß. */
  | { type: 'shove'; by: string; to: string; dir: [number, number]; strength: number; seq: number }
  /** Nur lokal: `by` ist auf einem Sprungfeld abgesprungen. */
  | { type: 'bounce'; by: string }
  /**
   * Ein Mensch schickt Bots los (H5 #1808): an den Host, der die Bots simuliert. `order: 'auto'` gibt ihnen die freie Wahl
   * zurück, `sammeln` mit `at` schickt sie zu einem Sammelpunkt, `korb` lässt sie abliefern.
   */
  | { type: 'command'; by: string; bots: string[]; order: 'auto' | 'sammeln' | 'korb'; at?: [number, number] };

/**
 * `[Bot-Nummer, x, z, Blickrichtung, vx, vz, Anzahl getragener Stücke, Auftrag?]`; der Auftrag (H5 #1808) als Zahl
 * (0 frei, 1 sammeln am Punkt, 2 zum Korb) fehlt bei älteren Hosts.
 */
export type SammelBotWire =
  | [number, number, number, number, number, number, number]
  | [number, number, number, number, number, number, number, number];

export const isBotId = (id: string): boolean => /^b\d{1,2}$/.test(id);

export type SammelSnapshot = SammelState;

const r3 = (n: number): number => {
  const v = Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
  return v === 0 ? 0 : v;
};
const z0 = (n: number): number => (Number.isFinite(n) && n !== 0 ? n : 0);
const roundVec3 = (v: readonly [number, number, number]): Vec3 => [r3(v[0]), r3(v[1]), r3(v[2])];
const finite = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/**
 * Punkte, die für die Sterne zählen: alles von Menschen, dazu Bot-Punkte höchstens in derselben Höhe.
 * Bots helfen also mit (höchstens Verdopplung), holen aber allein keinen Stern.
 */
export function starScore(teamScore: number, botScore: number): number {
  const human = Math.max(0, teamScore - botScore);
  return human + Math.min(human, Math.max(0, botScore));
}
export function starsFor(score: number): number {
  let stars = 0;
  for (const limit of STAR_THRESHOLDS) if (score >= limit) stars += 1;
  return stars;
}

function parseCamera(value: unknown): WorldCameraMode {
  return typeof value === 'string' && (meta.cameras as readonly string[]).includes(value) ? (value as WorldCameraMode) : 'topdown';
}

function parseBots(value: unknown): number {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? '0'), 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(MAX_PLAYERS - 1, Math.trunc(n))) : 0;
}

export function spawnPoint(seat: number): [number, number, number] {
  const angle = seat * (Math.PI / 4) + 0.4;
  return [r3(Math.cos(angle) * (BASE_RADIUS + 1.6)), GROUND_Y, r3(Math.sin(angle) * (BASE_RADIUS + 1.6))];
}

export function createSammelMotion(): SammelMotion {
  return {
    coyoteMs: SAMMEL_CONFIG.coyoteTimeMs,
    jumpBufferMs: 0,
    jumpCutApplied: false,
    wall: createWallMotion(),
    dive: createDiveMotion(),
    ledge: createLedgeMotion(),
    ladder: createLadderMotion(),
  };
}

function createPlayer(id: string, seat: number, bot: boolean, seed: string): SammelPlayerState {
  const spawn = spawnPoint(seat);
  return {
    id,
    seat,
    name: bot ? `Bot ${seat + 1}` : seat === 0 ? 'Du' : `Spieler ${seat + 1}`,
    figure: serializePlayerFigure(figureFromSeed(`${seed}/${id}`)),
    bot,
    pos: spawn,
    vel: [0, 0, 0],
    yaw: Math.atan2(-spawn[0], -spawn[2]),
    grounded: true,
    carry: [],
    delivered: 0,
    anim: createFigureAnimState('person', seat + 1),
    motion: createSammelMotion(),
    push: createPushSender(),
  };
}

function createItems(field: Field): SammelItemState[] {
  return field.items.map((it) => ({ id: it.id, alive: true, respawnAtMs: 0 }));
}

function cloneMotion(m: SammelMotion): SammelMotion {
  return {
    coyoteMs: m.coyoteMs,
    jumpBufferMs: m.jumpBufferMs,
    jumpCutApplied: m.jumpCutApplied,
    wall: { ...m.wall, normal: [...m.wall.normal] },
    dive: { ...m.dive, dir: [...m.dive.dir] },
    ledge: { ...m.ledge, normal: [...m.ledge.normal], anchor: [...m.ledge.anchor], from: [...m.ledge.from], land: [...m.ledge.land] },
    ladder: { ...m.ladder, normal: [...m.ladder.normal] },
    ...(m.stagger ? { stagger: { ...m.stagger } } : {}),
  };
}

function cloneItem(i: SammelItemState): SammelItemState {
  return { ...i, ...(i.at ? { at: [i.at[0], i.at[1]] as [number, number] } : {}) };
}

function cloneOrder(o: SammelOrder): SammelOrder {
  return { kind: o.kind, ...(o.at ? { at: [o.at[0], o.at[1]] as [number, number] } : {}) };
}

function cloneState(state: SammelState): SammelState {
  return {
    ...state,
    items: state.items.map(cloneItem),
    players: state.players.map((p) => ({
      ...p,
      pos: [p.pos[0], p.pos[1], p.pos[2]],
      vel: [p.vel[0], p.vel[1], p.vel[2]],
      carry: [...p.carry],
      anim: { ...p.anim },
      motion: cloneMotion(p.motion),
      push: { ...p.push },
      ...(p.order ? { order: cloneOrder(p.order) } : {}),
    })),
    neighbors: (state.neighbors ?? []).map((n) => ({ id: n.id, pos: [n.pos[0], n.pos[1], n.pos[2]], vel: [n.vel[0], n.vel[1], n.vel[2]] })),
  };
}

/** Bewegungsvektor aus Rechts/Vor-Eingabe in Weltachsen (je nach Kamera). */
export function projectSammelMove(move: Vec2, cameraMode: WorldCameraMode, lookYaw: number): { x: number; z: number } {
  const right = Number.isFinite(move[0]) ? move[0] : 0;
  const forward = Number.isFinite(move[1]) ? move[1] : 0;
  if (cameraMode === 'topdown' || cameraMode === 'vrDiorama') return { x: right, z: -forward };
  const yaw = Number.isFinite(lookYaw) ? lookYaw : 0;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return { x: right * cos - forward * sin, z: -right * sin - forward * cos };
}

function valueOf(field: Field, itemId: string): number {
  return field.items.find((i) => i.id === itemId)?.value ?? 1;
}

export function carriedValue(field: Field, player: Pick<SammelPlayerState, 'carry'>): number {
  return player.carry.reduce((sum, id) => sum + valueOf(field, id), 0);
}

/** Wo ein Sammelstück gerade liegt (Fundort eines fallen gelassenen oder Ursprungsort) samt Standhöhe. */
export function itemSpot(field: Field, st: SammelItemState): { x: number; z: number; y: number } | null {
  const it = field.items.find((i) => i.id === st.id);
  if (!it) return null;
  if (st.at) return { x: st.at[0], z: st.at[1], y: st.y ?? 0 };
  return { x: it.x, z: it.z, y: it.y ?? 0 };
}

/** Weltrichtung (normiert, evtl. null) für einen Bot; zustandslos und deterministisch. */
function botDirection(
  field: Field,
  state: SammelState,
  player: SammelPlayerState,
  claimed: Set<string>,
): { x: number; z: number } {
  const remainingMs = ROUND_DURATION_MS - state.elapsedMs;
  const order = player.order;
  // Auftrag „sammeln“ mit Punkt (H5 #1808): nur Brezeln im Umkreis des Punktes zählen.
  const area = order?.kind === 'sammeln' && order.at ? order.at : null;
  let nearest: { x: number; z: number; id: string } | null = null;
  let nearestDist = Infinity;
  for (const st of state.items) {
    if (!st.alive || claimed.has(st.id) || state.elapsedMs < (st.pickAtMs ?? 0)) continue;
    const spot = itemSpot(field, st);
    // Bots meiden den Turm (Leiter und Kante sind Menschensache).
    if (!spot || spot.y > 0.5) continue;
    if (area && Math.hypot(spot.x - area[0], spot.z - area[1]) > ORDER_AREA) continue;
    const d = Math.hypot(spot.x - player.pos[0], spot.z - player.pos[2]);
    if (d < nearestDist - 1e-9) {
      nearest = { x: spot.x, z: spot.z, id: st.id };
      nearestDist = d;
    }
  }
  const home = Math.hypot(player.pos[0], player.pos[2]);
  const late = remainingMs < (home / BOT_SPEED) * 1000 + 8000;
  const goHome =
    order?.kind === 'korb' ||
    player.carry.length >= CARRY_CAP ||
    (player.carry.length > 0 && (nearest === null || (!area && nearestDist > 9) || late));
  let target: { x: number; z: number } | null = null;
  if (goHome) target = { x: 0, z: 0 };
  else if (nearest) {
    target = nearest;
    claimed.add(nearest.id);
  } else if (area) target = { x: area[0], z: area[1] };
  else if (home > BASE_RADIUS + 2) target = { x: 0, z: 0 };
  if (!target) return { x: 0, z: 0 };

  let dx = target.x - player.pos[0];
  let dz = target.z - player.pos[2];
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return { x: 0, z: 0 };
  dx /= dist;
  dz /= dist;
  const avoid = [...field.obstacles.map((o) => ({ x: o.x, z: o.z, r: o.r })), ...field.podiums.map((p) => ({ x: p.x, z: p.z, r: Math.max(p.hx, p.hz) * 1.15 }))];
  for (const o of avoid) {
    const vx = o.x - player.pos[0];
    const vz = o.z - player.pos[2];
    const along = vx * dx + vz * dz;
    if (along <= 0 || along > Math.min(3.2, dist)) continue;
    const lateral = vx * dz - vz * dx;
    if (Math.abs(lateral) < o.r + 0.9) {
      // Auf die Seite ausweichen, die vom Hindernis wegführt; liegt es genau auf dem Weg, entscheidet der Sitz.
      const side = Math.abs(lateral) < 0.05 ? (player.seat % 2 === 0 ? 1 : -1) : lateral > 0 ? 1 : -1;
      const sx = -dz * side;
      const sz = dx * side;
      dx += sx * 1.5;
      dz += sz * 1.5;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      break;
    }
  }
  return { x: dx, z: dz };
}

/**
 * Gibt Bots einen Auftrag (H5 #1808); unbekannte Kennungen und Menschen bleiben unberührt. `auto` löscht den Auftrag,
 * `sammeln` ohne Punkt ebenso (dann sammelt der Bot, wo es am nächsten ist).
 */
export function applyBotOrders(state: SammelState, ids: readonly string[], order: 'auto' | 'sammeln' | 'korb', at?: readonly [number, number]): SammelState {
  const wanted = new Set(ids);
  if (!state.players.some((p) => p.bot && wanted.has(p.id))) return state;
  const next = cloneState(state);
  const lim = ARENA_HALF - 0.5;
  const spot: [number, number] | null = at && Number.isFinite(at[0]) && Number.isFinite(at[1]) ? [r3(Math.max(-lim, Math.min(lim, at[0]))), r3(Math.max(-lim, Math.min(lim, at[1])))] : null;
  for (const p of next.players) {
    if (!p.bot || !wanted.has(p.id)) continue;
    if (order === 'korb') p.order = { kind: 'korb' };
    else if (order === 'sammeln' && spot) p.order = { kind: 'sammeln', at: [spot[0], spot[1]] };
    else delete p.order;
  }
  return next;
}

/** Auftrag als Zahl für den Draht (0 frei, 1 sammeln am Punkt, 2 zum Korb). */
export function orderCode(order: SammelOrder | undefined): number {
  if (!order) return 0;
  return order.kind === 'korb' ? 2 : 1;
}

function wrap(a: number): number {
  let v = a;
  while (v > Math.PI) v -= Math.PI * 2;
  while (v <= -Math.PI) v += Math.PI * 2;
  return v;
}

export function createSammelState(seats: number, options: Record<string, unknown>, seed: string): SammelState {
  const humans = Math.max(meta.players.min, Math.min(meta.players.max, Math.trunc(seats)));
  const bots = Math.min(parseBots(options.bots), MAX_PLAYERS - humans);
  const field = buildField(seed);
  const players: SammelPlayerState[] = [];
  for (let i = 0; i < humans; i += 1) players.push(createPlayer(`p${i}`, i, false, seed));
  for (let i = 0; i < bots; i += 1) players.push(createPlayer(`b${i}`, humans + i, true, seed));
  return {
    tick: 0,
    elapsedMs: 0,
    seed,
    camera: parseCamera(options.camera),
    phase: 'play',
    teamScore: 0,
    botScore: 0,
    stars: 0,
    items: createItems(field),
    players,
    neighbors: [],
  };
}

export interface BotSeed {
  id: string;
  pos?: readonly [number, number];
  yaw?: number;
  vel?: readonly [number, number];
}

/**
 * Bots in den Stand aufnehmen (#1713): beim Host-Beginn mit neuen Bots (`b0` …) oder bei der
 * Host-Übernahme an der zuletzt gesehenen Stelle des alten Hosts. Vorhandene Bots bleiben.
 */
export function adoptBots(state: SammelState, seeds: readonly BotSeed[]): SammelState {
  const next = cloneState(state);
  for (const seed of seeds) {
    if (!isBotId(seed.id) || next.players.some((p) => p.id === seed.id)) continue;
    if (next.players.length >= MAX_PLAYERS) break;
    const index = Number(seed.id.slice(1));
    const bot = createPlayer(seed.id, 1 + index, true, next.seed);
    if (seed.pos) {
      bot.pos = [r3(seed.pos[0]), GROUND_Y, r3(seed.pos[1])];
      if (seed.vel) bot.vel = [seed.vel[0], 0, seed.vel[1]];
    }
    if (typeof seed.yaw === 'number' && Number.isFinite(seed.yaw)) bot.yaw = seed.yaw;
    next.players.push(bot);
  }
  return next;
}

/** Entfernt alle Bots (Host abgegeben); die Menschen bleiben unverändert. */
export function dropBots(state: SammelState): SammelState {
  const next = cloneState(state);
  next.players = next.players.filter((p) => !p.bot);
  return next;
}

/** Neue Runde mit gleichem Gelände und gleicher Besetzung. */
export function resetRound(state: SammelState): SammelState {
  const field = buildField(state.seed);
  return {
    ...state,
    tick: 0,
    elapsedMs: 0,
    phase: 'play',
    teamScore: 0,
    botScore: 0,
    stars: 0,
    items: createItems(field),
    players: state.players.map((p) => {
      const fresh = createPlayer(p.id, p.seat, p.bot, state.seed);
      return { ...fresh, name: p.name, figure: p.figure };
    }),
    neighbors: [],
  };
}

// ---------------------------------------------------------------------------
// Bewegung

function toMotion(p: SammelPlayerState): CharacterMotionState {
  const m = p.motion;
  return {
    pos: [p.pos[0], p.pos[1], p.pos[2]],
    vel: [p.vel[0], p.vel[1], p.vel[2]],
    grounded: p.grounded,
    coyoteMs: m.coyoteMs,
    jumpBufferMs: m.jumpBufferMs,
    jumpCutApplied: m.jumpCutApplied,
    checkpoint: [p.pos[0], p.pos[1], p.pos[2]],
    standingPlatformId: null,
    wall: m.wall,
    dive: m.dive,
    ledge: m.ledge,
    ladder: m.ladder,
    ...(m.stagger ? { stagger: m.stagger } : {}),
  };
}

/** `-0` und `NaN` aus Zählern und Richtungen entfernen, damit der Stand reines JSON bleibt. */
function cleanDeep<T>(value: T): T {
  if (typeof value === 'number') return z0(value) as unknown as T;
  if (Array.isArray(value)) return value.map(cleanDeep) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = cleanDeep(v);
    return out as T;
  }
  return value;
}

function fromMotion(p: SammelPlayerState, s: CharacterMotionState): void {
  p.pos = [r3(s.pos[0]), r3(s.pos[1]), r3(s.pos[2])];
  p.vel = [z0(s.vel[0]), z0(s.vel[1]), z0(s.vel[2])];
  p.grounded = s.grounded;
  p.motion = cleanDeep({
    coyoteMs: s.coyoteMs,
    jumpBufferMs: s.jumpBufferMs,
    jumpCutApplied: s.jumpCutApplied,
    wall: s.wall ?? createWallMotion(),
    dive: s.dive ?? createDiveMotion(),
    ledge: s.ledge ?? createLedgeMotion(),
    ladder: s.ladder ?? createLadderMotion(),
    ...(s.stagger ? { stagger: s.stagger } : {}),
  });
}

/** Ein fester Schritt der Bewegung einer Figur: Umgebung abfragen, Bewegungskern rechnen, Boden und Wände auflösen. */
function stepMotion(
  field: Field,
  player: SammelPlayerState,
  input: CharacterMoveInput,
  cfg: CharacterPhysicsConfig,
  dt: number,
  timeMs: number,
  events: SammelEvent[],
): void {
  const prev = toMotion(player);
  const [px, py, pz] = prev.pos;
  const env: CharacterEnvironment = {};
  if (prev.grounded) env.surface = surfaceAt(field, px, pz, timeMs);
  const wind = windAt(field, px, py, pz);
  if (wind) env.wind = wind;
  const ladder = ladderAt(field, px, py, pz);
  if (ladder) env.ladder = ladder;
  if (!prev.grounded) {
    const wall = wallNormalAt(field, px, py, pz);
    if (wall) env.wall = wallContactFromNormal(wall);
    const ledge = ledgeAt(field, px, py, pz);
    if (ledge) env.ledge = ledge;
  }

  const vs = stepCharacterVelocity(prev, input, dt, cfg, env);
  const tx = px + vs.desiredDelta[0] + vs.rideDelta[0];
  const tz = pz + vs.desiredDelta[2] + vs.rideDelta[2];
  let y = py + vs.desiredDelta[1];
  let [x, z] = resolveObstacles(field, tx, tz);
  // Podestwände halten nur Figuren draußen, deren Füße zu Beginn des Schritts unter der Oberseite waren (wer von oben
  // kommt, landet auf dem Podest, wer an der Kante hängt oder sich hochzieht, ist ohnehin geführt).
  if (!isOnLedge(vs.state)) [x, z] = resolvePodiums(field, x, py, z);
  const ground = groundHeightAt(field, x, z);
  let grounded = false;
  if (y <= ground && vs.state.vel[1] <= 0) {
    y = ground;
    grounded = true;
  }
  const impact = -vs.state.vel[1];
  const wasGrounded = prev.grounded;
  // Waagerechte Hindernisse (Bäume, Felsen, Turmwände, Inselrand) nehmen nur den Anteil der Geschwindigkeit weg, der
  // in sie hineinläuft (so gleitet die Figur an ihnen entlang); die achsenweise Rückrechnung des Kerns bekommt die
  // ungehinderte Bewegung gemeldet, damit sie an runden Hindernissen nicht hängen bleibt.
  let done = finishCharacterMotion(vs.state, [x, y, z], [tx - px, y - py, tz - pz], grounded, vs.jumped || vs.dived, dt, null, cfg.coyoteTimeMs, vs.rideDelta);
  const cx = x - tx;
  const cz = z - tz;
  const push = Math.hypot(cx, cz);
  if (push > 1e-6) {
    const nx = cx / push;
    const nz = cz / push;
    const into = done.vel[0] * nx + done.vel[2] * nz;
    if (into < 0) done = { ...done, vel: [done.vel[0] - into * nx, done.vel[1], done.vel[2] - into * nz] };
  }
  if (!wasGrounded && done.grounded) {
    const bounced = applyBounce(done, surfaceAt(field, x, z, timeMs), impact, input.jumpHeld, cfg);
    if (bounced.bounced) events.push({ type: 'bounce', by: player.id });
    done = bounced.state;
  }
  fromMotion(player, done);
}

/** Wirft `victim` zurück und lässt es höchstens ein getragenes Stück fallen. Gibt `true` zurück, wenn der Stoß wirkte. */
function stumble(
  state: SammelState,
  field: Field,
  victim: SammelPlayerState,
  dir: readonly [number, number],
  strength: number,
  from: string,
  events: SammelEvent[],
): boolean {
  const res = applyPush(toMotion(victim), { dir: [dir[0], dir[1]], strength }, SAMMEL_PUSH_CONFIG);
  if (!res.applied) return false;
  fromMotion(victim, res.state);
  events.push({ type: 'stumble', by: victim.id, from });
  const dropped = victim.carry.pop();
  if (dropped) {
    const st = state.items.find((i) => i.id === dropped);
    if (st) {
      const len = Math.hypot(dir[0], dir[1]) || 1;
      let [ax, az] = resolveObstacles(field, victim.pos[0] + (dir[0] / len) * DROP_THROW, victim.pos[2] + (dir[1] / len) * DROP_THROW);
      let ay = groundHeightAt(field, ax, az);
      // Nicht auf einen Turm schleudern, an dessen Fuß die Figur steht.
      if (ay > victim.pos[1] + 0.3) {
        ax = victim.pos[0];
        az = victim.pos[2];
        ay = groundHeightAt(field, ax, az);
      }
      st.alive = true;
      st.respawnAtMs = 0;
      st.at = [r3(ax), r3(az)];
      st.y = r3(ay);
      st.pickAtMs = state.elapsedMs + DROP_LOCK_MS;
      events.push({ type: 'drop', itemId: dropped, by: victim.id, x: r3(ax), z: r3(az), y: r3(ay) });
    }
  }
  return true;
}

/**
 * Wendet einen Stoß an, den ein anderes Gerät geschickt hat (Opfer rechnet selbst). `playerId` ist die eigene Figur
 * (`p0`); der Stoß wirkt nicht während Stolpern, Erholung, an Kante und Leiter. Liefert neuen Stand und Ereignisse
 * (`stumble`, ggf. `drop`, das die Bühne an alle schickt).
 */
export function applyIncomingShove(
  state: SammelState,
  playerId: string,
  push: { fromId: string; dir: readonly [number, number]; strength: number },
): { state: SammelState; events: SammelEvent[]; applied: boolean } {
  const next = cloneState(state);
  const victim = next.players.find((p) => p.id === playerId);
  const events: SammelEvent[] = [];
  if (!victim) return { state, events, applied: false };
  const field = buildField(next.seed);
  const applied = stumble(next, field, victim, push.dir, push.strength, push.fromId, events);
  return applied ? { state: next, events, applied } : { state, events, applied };
}

function humanInput(raw: WorldInput, camera: WorldCameraMode, edges: boolean): CharacterMoveInput {
  const m = projectSammelMove(raw.move, camera, raw.lookYaw);
  const len = Math.hypot(m.x, m.z);
  const k = len > 1 ? 1 / len : 1;
  return {
    moveX: m.x * k,
    moveZ: m.z * k,
    jumpHeld: Boolean(raw.jumpHeld) || (edges && Boolean(raw.jumpPressed)),
    jumpPressed: edges && Boolean(raw.jumpPressed),
    sprintHeld: Boolean(raw.sprintHeld),
    actionPressed: edges && Boolean(raw.actionPressed),
    climbAxis: Math.max(-1, Math.min(1, finite(raw.move[1]))),
  };
}

const NO_INPUT: CharacterMoveInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, sprintHeld: false, actionPressed: false, climbAxis: 0 };

/** Ein fester Schritt der ganzen Welt (`dt` ≈ 1/60). `edges` = Flanken (Sprung, Aktion) zählen in diesem Teilschritt. */
function stepOnce(state: SammelState, inputs: ReadonlyMap<string, WorldInput>, dt: number, edges: boolean, events: SammelEvent[]): SammelState {
  const dtMs = dt * 1000;
  const next = cloneState(state);
  const field = buildField(next.seed);
  const playing = next.phase === 'play';
  if (playing) next.elapsedMs += dtMs;

  for (const it of next.items) {
    if (!it.alive && next.elapsedMs >= it.respawnAtMs) it.alive = true;
  }

  const claimed = new Set<string>();
  for (const player of next.players) {
    const raw = player.bot ? undefined : inputs.get(player.id);
    let input: CharacterMoveInput = NO_INPUT;
    if (playing) {
      if (player.bot) {
        const dir = botDirection(field, next, player, claimed);
        const scale = BOT_SPEED / HUMAN_SPEED;
        input = { ...NO_INPUT, moveX: dir.x * scale, moveZ: dir.z * scale };
      } else if (raw) {
        input = humanInput(raw, next.camera, edges);
      }
    }
    const cfg = player.carry.length >= CARRY_CAP ? { ...SAMMEL_CONFIG, walkSpeed: SAMMEL_CONFIG.walkSpeed * 0.92, sprintSpeed: SAMMEL_CONFIG.sprintSpeed * 0.92 } : SAMMEL_CONFIG;
    stepMotion(field, player, input, cfg, dt, next.elapsedMs, events);
    player.push = tickPushSender(player.push, dtMs);
  }

  if (playing) {
    // Stöße: Balken und Tor werfen zurück, Spieler schubsen mit Hecht und beim Anrennen.
    const bodies = (): PushNeighbor[] => next.players.map((p) => ({ id: p.id, pos: p.pos, vel: p.vel }));
    for (const player of next.players) {
      const hit = hazardPush(field, player.pos[0], player.pos[1], player.pos[2], next.elapsedMs);
      if (hit) stumble(next, field, player, hit.dir, hit.strength, hit.source, events);
    }
    for (const sender of next.players) {
      if (sender.bot) continue;
      const others: PushNeighbor[] = [...bodies().filter((b) => b.id !== sender.id), ...next.neighbors];
      const res = detectPushHits(sender.id, { pos: sender.pos, vel: sender.vel, dive: sender.motion.dive }, others, sender.push, SAMMEL_PUSH_CONFIG);
      sender.push = res.sender;
      for (const ev of res.events) {
        const victim = next.players.find((p) => p.id === ev.toId);
        if (victim) stumble(next, field, victim, ev.dir, ev.strength, sender.id, events);
        else events.push({ type: 'shove', by: sender.id, to: ev.toId, dir: ev.dir, strength: ev.strength, seq: ev.seq });
      }
    }
  }

  // Weiche Kollision: Figuren (auch die der anderen Geräte) schieben sich sanft auseinander.
  const offsets = next.players.map((p) => {
    const others = [...next.players.filter((o) => o.id !== p.id).map((o) => ({ id: o.id, pos: o.pos })), ...next.neighbors];
    return separationOffset(p.id, p.pos, others, dt, SAMMEL_PUSH_CONFIG);
  });
  next.players.forEach((p, i) => {
    const [ox, oz] = offsets[i]!;
    if (ox === 0 && oz === 0) return;
    let [x, z] = resolveObstacles(field, p.pos[0] + ox, p.pos[2] + oz);
    if (!isOnLedge(toMotion(p))) [x, z] = resolvePodiums(field, x, p.pos[1], z);
    p.pos[0] = r3(x);
    p.pos[2] = r3(z);
  });

  for (const player of next.players) {
    const raw = player.bot ? undefined : inputs.get(player.id);
    if (Math.hypot(player.vel[0], player.vel[2]) > 0.3) {
      const diff = wrap(Math.atan2(player.vel[0], player.vel[2]) - player.yaw);
      player.yaw = r3(wrap(player.yaw + diff * Math.min(1, dt * 12)));
    }

    if (playing) {
      // Einsammeln: nächstes lebendes Stück in Reichweite, solange Platz im Korb ist.
      while (player.carry.length < CARRY_CAP) {
        let best: { st: SammelItemState; d: number } | null = null;
        for (const st of next.items) {
          if (!st.alive || next.elapsedMs < (st.pickAtMs ?? 0)) continue;
          const spot = itemSpot(field, st);
          if (!spot) continue;
          const lift = player.pos[1] - spot.y;
          if (lift < -0.3 || lift > 1.3) continue;
          const d = Math.hypot(spot.x - player.pos[0], spot.z - player.pos[2]);
          if (d <= ITEM_PICK_RADIUS && (!best || d < best.d)) best = { st, d };
        }
        if (!best) break;
        best.st.alive = false;
        best.st.respawnAtMs = next.elapsedMs + ITEM_RESPAWN_MS;
        delete best.st.at;
        delete best.st.y;
        delete best.st.pickAtMs;
        player.carry.push(best.st.id);
        events.push({ type: 'pickup', itemId: best.st.id, by: player.id });
      }
      if (player.carry.length > 0 && player.pos[1] < 1.3 && Math.hypot(player.pos[0], player.pos[2]) <= BASE_RADIUS + 0.2) {
        const value = carriedValue(field, player);
        next.teamScore += value;
        player.delivered += value;
        if (player.bot) next.botScore += value;
        events.push({ type: 'deliver', by: player.id, count: player.carry.length, value });
        player.carry = [];
      }
      // Auftrag „zum Korb“ endet am Korb; danach entscheidet der Bot wieder selbst.
      if (player.order?.kind === 'korb' && player.carry.length === 0 && Math.hypot(player.pos[0], player.pos[2]) <= BASE_RADIUS + 0.2) {
        delete player.order;
      }
    }

    player.anim = stepFigureAnim(
      player.anim,
      {
        vel: [player.vel[0], player.vel[1], player.vel[2]],
        grounded: player.grounded,
        action: raw?.primaryPressed ? 'winken' : null,
      },
      dtMs,
    );
  }

  next.stars = starsFor(starScore(next.teamScore, next.botScore));
  if (playing && next.elapsedMs >= ROUND_DURATION_MS) {
    next.phase = 'done';
    next.elapsedMs = ROUND_DURATION_MS;
    events.push({ type: 'finish', teamScore: next.teamScore, stars: next.stars, by: 'p0' });
  }
  return next;
}

export const worldModule: WorldModule<SammelState, SammelEvent, SammelSnapshot> = {
  info: meta,

  setup(seats, options, seed) {
    return createSammelState(seats, options, seed);
  },

  step(state, inputs: ReadonlyMap<string, WorldInput>, dtSeconds) {
    const dt = Number.isFinite(dtSeconds) && dtSeconds > 0 ? Math.min(dtSeconds, 0.1) : SAMMEL_STEP;
    // Fester 60-Hz-Schritt: größere Zeitschritte laufen als mehrere gleich lange Teilschritte (Flanken nur im ersten).
    const parts = Math.max(1, Math.round(dt / SAMMEL_STEP));
    const events: SammelEvent[] = [];
    let next = state;
    for (let i = 0; i < parts; i += 1) next = stepOnce(next, inputs, dt / parts, i === 0, events);
    next = { ...next, tick: state.tick + 1 };
    return { state: next, events };
  },

  applyRemoteEvent(state, event) {
    return applySammelEvent(state, event, 'p0');
  },

  snapshot(state) {
    return cloneState(state);
  },

  restore(snapshot) {
    return cloneState(snapshot);
  },

  contextOf(state, localPlayerId) {
    return buildSammelContext(state, localPlayerId);
  },
};

/**
 * Wendet ein Ereignis eines anderen Mitspielers an. Greifen zwei Spieler gleichzeitig nach demselben
 * Stück, gewinnt die kleinere Kennung (`by`); der Verlierer verliert das Stück aus dem Korb.
 */
export function applySammelEvent(state: SammelState, event: SammelEvent, localId: string): SammelState {
  const next = cloneState(state);
  if (event.type === 'reset') return resetRound(next);
  if (event.type === 'bots' || event.type === 'stumble' || event.type === 'shove' || event.type === 'bounce') return state;
  // Nur wer die Bots simuliert (Host), führt Aufträge aus; Gäste haben keine Bots im Stand.
  if (event.type === 'command') return applyBotOrders(state, event.bots, event.order, event.at);
  if (event.type === 'deliver') {
    if (!Number.isFinite(event.value) || event.value < 0 || event.value > CARRY_CAP * 3) return state;
    next.teamScore += Math.trunc(event.value);
    if (isBotId(event.by)) next.botScore += Math.trunc(event.value);
    next.stars = starsFor(starScore(next.teamScore, next.botScore));
    return next;
  }
  if (event.type === 'finish') {
    next.phase = 'done';
    next.elapsedMs = ROUND_DURATION_MS;
    next.teamScore = Math.max(next.teamScore, Math.trunc(event.teamScore));
    next.stars = starsFor(starScore(next.teamScore, next.botScore));
    return next;
  }
  if (event.type === 'drop') {
    // Jemand ist gestolpert: das Stück liegt wieder auf dem Feld (nichts geht verloren).
    const item = next.items.find((i) => i.id === event.itemId);
    if (!item) return state;
    // Trägt es die lokale Figur selbst (verlorener Streit um dasselbe Stück), bleibt alles, wie es ist.
    if (next.players.some((p) => !p.bot && p.carry.includes(event.itemId))) return state;
    item.alive = true;
    item.respawnAtMs = 0;
    item.at = [r3(event.x), r3(event.z)];
    item.y = r3(event.y);
    item.pickAtMs = next.elapsedMs + DROP_LOCK_MS;
    return next;
  }
  const item = next.items.find((i) => i.id === event.itemId);
  if (!item) return state;
  const fromBot = isBotId(event.by);
  if (!fromBot) {
    // Menschen gewinnen gegen Bots (#1713): ein Bot des Hosts verliert das gleichzeitig gegriffene Stück.
    for (const p of next.players) if (p.bot) p.carry = p.carry.filter((id) => id !== event.itemId);
  }
  const local = next.players.find((p) => p.id === 'p0');
  const mine = local?.carry.includes(event.itemId) ?? false;
  if (mine && local) {
    if (fromBot) return state;
    if (event.by < localId) local.carry = local.carry.filter((id) => id !== event.itemId);
    return next;
  }
  if (!item.alive) return next;
  item.alive = false;
  item.respawnAtMs = next.elapsedMs + ITEM_RESPAWN_MS;
  delete item.at;
  delete item.y;
  delete item.pickAtMs;
  return next;
}

export function buildSammelContext(state: SammelState, localPlayerId: string): WorldContext {
  const local = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
  if (!local) return { worldId: meta.id, camera: state.camera, tick: state.tick, player: null, nearbyObjects: [] };
  const field = buildField(state.seed);
  const objects: WorldContextObject[] = [];
  const dist = (x: number, y: number, z: number) => r3(Math.hypot(local.pos[0] - x, local.pos[1] - y, local.pos[2] - z));
  objects.push({ id: 'korb', kind: 'goal', pos: [0, 0, 0], dist: dist(0, 0, 0) });
  for (const st of state.items) {
    if (!st.alive) continue;
    const spot = itemSpot(field, st);
    const it = field.items.find((i) => i.id === st.id);
    if (!spot || !it) continue;
    objects.push({ id: `${it.kind}:${it.id}`, kind: 'collectible', pos: [spot.x, spot.y, spot.z], dist: dist(spot.x, spot.y, spot.z) });
  }
  for (const p of state.players) {
    if (p.id === local.id) continue;
    objects.push({ id: `${p.bot ? 'bot' : 'player'}:${p.id}`, kind: 'player', pos: roundVec3(p.pos), dist: dist(p.pos[0], p.pos[1], p.pos[2]) });
  }
  objects.sort((a, b) => a.dist - b.dist || (a.id < b.id ? -1 : 1));
  return {
    worldId: meta.id,
    camera: state.camera,
    tick: state.tick,
    player: {
      pos: roundVec3(local.pos),
      vel: roundVec3(local.vel),
      grounded: local.grounded,
      clip: local.anim.clip,
      score: state.teamScore,
    },
    nearbyObjects: objects.slice(0, 14),
  };
}

export { ARENA_HALF };
