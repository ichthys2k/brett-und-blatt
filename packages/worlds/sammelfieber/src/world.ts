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
  BALL_RADIUS,
  BALL_RESPAWN_MS,
  BALL_VALUE,
  BASE_RADIUS,
  CARRY_CAP,
  GROUND_Y,
  ITEM_PICK_RADIUS,
  ITEM_RESPAWN_MS,
  MAGNET_RADIUS,
  NEVER_MS,
  RAIN_STARTS,
  ROUND_DURATION_MS,
  STAR_THRESHOLDS,
  buildField,
  currentAt,
  groundHeightAt,
  onBridge,
  hazardPush,
  inWater,
  ladderAt,
  ledgeAt,
  resolveObstacles,
  resolvePodiums,
  surfaceAt,
  wallNormalAt,
  windAt,
  type Field,
} from './field';
import { ballHere, cloneBall, homeBall, stepBall, type SammelBall } from './ball';
import { isIslandId, type IslandId } from './islands';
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
 * Höhenabfrage (`groundHeightAt`: Hügel, Bach, Brücken, Türme). Stöße (Hecht, Rennkontakt, Balken, Tor) laufen über `pushLight`; es gibt nie Schaden, ein Stolpernder
 * lässt höchstens eine getragene Brezel fallen (sie liegt dann wieder auf dem Feld).
 */

export const HUMAN_SPEED = 5.4;
export const SPRINT_SPEED = 7;
export const BOT_SPEED = 3.7;
/** Helfer tragen höchstens so viel und schauen sich zwischendurch um; das große Sammeln bleibt den Menschen. */
export const BOT_CARRY = 3;
const BOT_BEAT_MS = 4200;
const BOT_REST_MS = 1500;
export const MAX_PLAYERS = 8;
/** Der wandernde Korb (nur Miteinander) ist zwischen diesen Spielzeiten (ms) unterwegs. */
export const WANDER = [78_000, 114_000] as const;
/** Goldener Endspurt: So lange (ms) vor Schluss zählt alles doppelt. */
export const RUSH_MS = 30_000;
/** Folgelieferung innerhalb dieser Zeit (ms) verlängert die Serie. */
export const SERIES_MS = 22_000;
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
  /** Team (nur im Spiel „Zwei Teams“ von Bedeutung). */
  team: SammelTeam;
  /** Lieferungen in Folge und Spielzeit der letzten. */
  series: number;
  seriesMs: number;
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
/** Miteinander: ein Korb, Sterne für alle. Teams: zwei Körbe, zwei Punktestände. */
export type SammelMode = 'miteinander' | 'teams';
export const isSammelMode = (v: unknown): v is SammelMode => v === 'miteinander' || v === 'teams';
export type SammelTeam = 0 | 1;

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
  mode: SammelMode;
  island: IslandId;
  /** Vor dem Start: Alle dürfen herumlaufen, Uhr und Sammeln ruhen. */
  waiting: boolean;
  /** Dieses Gerät entscheidet über Kugeln und Rundenende (allein immer, online nur der Host). */
  host: boolean;
  /** Menschen in der Runde (bestimmt die Sternschwellen). */
  crew: number;
  /** Team je Mitglied des Raums (und je Bot), vom Host vergeben. */
  teams: Record<string, SammelTeam>;
  /** Punktestände der beiden Teams; im Miteinander ungenutzt. */
  scores: [number, number];
  balls: SammelBall[];
  /** Alle Punkte zusammen. */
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
  | { type: 'deliver'; by: string; count: number; value: number; team?: SammelTeam; series?: number }
  | { type: 'finish'; teamScore: number; stars: number; by: string; scores?: [number, number] }
  | { type: 'reset'; by: string; mode?: SammelMode; island?: IslandId }
  /** Host → alle: Spielart, Insel, Zahl der Menschen und Teams (ohne Neustart). */
  | { type: 'setup'; by: string; mode: SammelMode; island: IslandId; crew: number; teams: [string, SammelTeam][] }
  /** Host → alle: Die Runde beginnt. */
  | { type: 'start'; by: string }
  /** Host → alle: Eine Riesen-Teigkugel ist im Korb. */
  | { type: 'goal'; by: string; ball: number; value: number; team: SammelTeam; bot?: boolean }
  /** Mitspieler → Host: ins andere Team wechseln. */
  | { type: 'seite'; by: string }
  /** Ein gestolperter Spieler lässt sein oberstes Stück fallen; es liegt bei `(x, z)` in der Höhe `y` wieder auf dem Feld. */
  | { type: 'drop'; itemId: string; by: string; x: number; z: number; y: number }
  /** Host → alle (#1713): Posen der vom Host simulierten Bots; Form je Eintrag siehe `SammelBotWire`. */
  | { type: 'bots'; by: string; list: SammelBotWire[]; balls?: SammelBallWire[]; t?: number }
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

/** `[x, y, z, vx, vy, vz, Wartezeit bis zur Rückkehr in ms]` je Kugel. */
export type SammelBallWire = [number, number, number, number, number, number, number];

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
/** Sternschwellen nach Zahl der Menschen: Zu mehreren braucht es mehr, aber nicht ganz das Vielfache. */
export function starThresholds(crew: number): readonly number[] {
  const f = 1 + 0.7 * (Math.max(1, Math.min(MAX_PLAYERS, Math.trunc(crew) || 1)) - 1);
  return STAR_THRESHOLDS.map((n) => Math.round((n * f) / 5) * 5);
}
export function starsFor(score: number, crew = 1): number {
  let stars = 0;
  for (const limit of starThresholds(crew)) if (score >= limit) stars += 1;
  return stars;
}

/** Höchster Wert einer Lieferung (vier goldene, volle Hände, Serie, Endspurt). */
export const MAX_DELIVERY = (CARRY_CAP * 3 + 5) * 2;

export const inRush = (elapsedMs: number): boolean => elapsedMs >= ROUND_DURATION_MS - RUSH_MS;

/** Wert einer Lieferung: Stücke, 2 Zusatzpunkte für volle Hände, bis zu 3 für eine Serie; im Endspurt doppelt. */
export function deliveryValue(carried: number, count: number, series: number, elapsedMs: number): number {
  const sum = carried + (count >= CARRY_CAP ? 2 : 0) + Math.min(3, Math.max(0, series - 1));
  return inRush(elapsedMs) ? sum * 2 : sum;
}

/** Wo der Korb zur Spielzeit steht: im Miteinander in der Mitte (zwischendurch wandert er), im Teamspiel fest beim Team. */
export function basketAt(field: Field, mode: SammelMode, team: SammelTeam, elapsedMs: number): [number, number] {
  if (mode === 'teams') return [field.bases[team]![0], field.bases[team]![1]];
  const [from, to] = WANDER;
  if (elapsedMs <= from || elapsedMs >= to) return [0, 0];
  const k = (11 / 14) * Math.sin(((elapsedMs - from) / (to - from)) * Math.PI * 2);
  return [r3(field.bases[1]![0] * k), r3(field.bases[1]![1] * k)];
}

/** Läuft gerade ein Mutschelregen? Liefert die Mitte, sonst `null`. */
export function rainAt(field: Field, elapsedMs: number): readonly [number, number] | null {
  const n = RAIN_STARTS.findIndex((s) => elapsedMs >= s - 2500 && elapsedMs < s + 9000);
  return n < 0 ? null : field.rains[n]!;
}

/** Verteilt Menschen und Bots auf zwei Teams: Wer schon eins hat, bleibt; Neue kommen ins kleinere. */
export function dealTeams(humans: readonly string[], bots: readonly string[], before: Readonly<Record<string, SammelTeam>> = {}): Record<string, SammelTeam> {
  const out: Record<string, SammelTeam> = {};
  const size = [0, 0];
  const add = (id: string, team: SammelTeam) => {
    out[id] = team;
    size[team]! += 1;
  };
  for (const id of humans) if (before[id] !== undefined) add(id, before[id]!);
  for (const id of humans) if (out[id] === undefined) add(id, size[0]! <= size[1]! ? 0 : 1);
  for (const id of bots) add(id, size[0]! <= size[1]! ? 0 : 1);
  return out;
}

/** Übernimmt Teams in den Stand; `localId` ist die Raum-Kennung der eigenen Figur. */
export function withTeams(state: SammelState, teams: Readonly<Record<string, SammelTeam>>, localId = 'p0'): SammelState {
  const next = cloneState(state);
  next.teams = { ...teams };
  for (const p of next.players) p.team = teams[p.bot ? p.id : p.id === 'p0' ? localId : p.id] ?? p.team;
  return next;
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

/** Startplatz: im Miteinander rund um die Mitte, im Teamspiel vor dem eigenen Korb. */
function startSpot(field: Field, mode: SammelMode, team: SammelTeam, seat: number): [number, number, number] {
  const [sx, sy, sz] = spawnPoint(seat);
  if (mode !== 'teams') return [sx, sy, sz];
  const [bx, bz] = field.bases[team]!;
  return [r3(bx * 0.82 + sx * 0.7), sy, r3(bz * 0.82 + sz * 0.7)];
}

function createPlayer(id: string, seat: number, bot: boolean, seed: string, field: Field, mode: SammelMode, team: SammelTeam): SammelPlayerState {
  const spawn = startSpot(field, mode, team, seat);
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
    team,
    series: 0,
    seriesMs: 0,
    anim: createFigureAnimState('person', seat + 1),
    motion: createSammelMotion(),
    push: createPushSender(),
  };
}

function createItems(field: Field): SammelItemState[] {
  return field.items.map((it) => (it.fallsAtMs === undefined ? { id: it.id, alive: true, respawnAtMs: 0 } : { id: it.id, alive: false, respawnAtMs: it.fallsAtMs }));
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
    teams: { ...state.teams },
    scores: [state.scores[0], state.scores[1]],
    balls: state.balls.map(cloneBall),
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

/** Feldstück zu einer Kennung (`i12` steht an Stelle 12). */
const fieldItem = (field: Field, itemId: string) => field.items[Number(itemId.slice(1))];

function valueOf(field: Field, itemId: string): number {
  return fieldItem(field, itemId)?.value ?? 1;
}

export function carriedValue(field: Field, player: Pick<SammelPlayerState, 'carry'>): number {
  return player.carry.reduce((sum, id) => sum + valueOf(field, id), 0);
}

/** Wo ein Sammelstück gerade liegt (Fundort eines fallen gelassenen oder Ursprungsort) samt Standhöhe. */
export function itemSpot(field: Field, st: SammelItemState): { x: number; z: number; y: number } | null {
  const it = fieldItem(field, st.id);
  if (!it) return null;
  if (st.at) return { x: st.at[0], z: st.at[1], y: st.y ?? 0 };
  return { x: it.x, z: it.z, y: it.y ?? 0 };
}

/**
 * Hilft dieser Bot gerade an einer Kugel? Immer dann, wenn ein Mensch (des eigenen Teams) sie schiebt und er der nächste freie
 * Bot ist; im Teamspiel holt außerdem je ein Bot zeitweise selbst eine. Liefert das Laufziel, sonst `null`.
 */
function ballTarget(field: Field, state: SammelState, player: SammelPlayerState): { x: number; z: number } | null {
  if (player.order || player.carry.length > 2) return null;
  const mates = state.players.filter((p) => p.bot && !p.order && p.carry.length <= 2 && p.team === player.team);
  const t = state.elapsedMs % 60_000;
  for (const ball of state.balls) {
    if (!ballHere(ball, state.elapsedMs)) continue;
    const near = Math.hypot(ball.p[0] - player.pos[0], ball.p[2] - player.pos[2]);
    if (near > 16 || mates.some((m) => m.id !== player.id && Math.hypot(ball.p[0] - m.pos[0], ball.p[2] - m.pos[2]) < near)) continue;
    const helps = ball.humanMs >= 0 && state.elapsedMs - ball.humanMs < 1500 && (state.mode !== 'teams' || helpsOwn(state, ball, player.team));
    const alone = state.mode === 'teams' && t > 24_000 && t < 48_000 && near < 11;
    if (!helps && !alone) continue;
    const [bx, bz] = basketAt(field, state.mode, player.team, state.elapsedMs);
    const dx = ball.p[0] - bx;
    const dz = ball.p[2] - bz;
    const len = Math.hypot(dx, dz) || 1;
    const side = player.seat % 2 === 0 ? 0.45 : -0.45;
    const ux = dx / len;
    const uz = dz / len;
    const px = player.pos[0] - ball.p[0];
    const pz = player.pos[2] - ball.p[2];
    const behind = (px * ux + pz * uz) / (Math.hypot(px, pz) || 1);
    // Hinter der Kugel: anschieben. Sonst außen herum dahinter laufen.
    if (behind > 0.72) return { x: ball.p[0] - uz * side * 0.4, z: ball.p[2] + ux * side * 0.4 };
    const turn = px * -uz + pz * ux >= 0 ? 1 : -1;
    const around = behind < -0.2 ? 2.1 : 0.9;
    return { x: ball.p[0] + ux * (BALL_RADIUS + 0.9) * (behind < -0.2 ? 0 : 1) - uz * turn * around, z: ball.p[2] + uz * (BALL_RADIUS + 0.9) * (behind < -0.2 ? 0 : 1) + ux * turn * around };
  }
  return null;
}

/** Schiebt gerade ein Mensch des Teams `team` in der Nähe dieser Kugel? */
function helpsOwn(state: SammelState, ball: SammelBall, team: SammelTeam): boolean {
  const near = (x: number, z: number) => Math.hypot(ball.p[0] - x, ball.p[2] - z) < 2.4;
  return state.players.some((p) => !p.bot && p.team === team && near(p.pos[0], p.pos[2])) || state.neighbors.some((n) => state.teams[n.id] === team && near(n.pos[0], n.pos[2]));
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
    if (!spot || (!st.at && fieldItem(field, st.id)?.spot === 'turm') || (st.at && field.podiums.some((p) => Math.abs(spot.x - p.x) <= p.hx && Math.abs(spot.z - p.z) <= p.hz))) continue;
    if (area && Math.hypot(spot.x - area[0], spot.z - area[1]) > ORDER_AREA) continue;
    const d = Math.hypot(spot.x - player.pos[0], spot.z - player.pos[2]);
    if (d < nearestDist - 1e-9) {
      nearest = { x: spot.x, z: spot.z, id: st.id };
      nearestDist = d;
    }
  }
  const [bx, bz] = basketAt(field, state.mode, player.team, state.elapsedMs);
  const home = Math.hypot(player.pos[0] - bx, player.pos[2] - bz);
  const late = remainingMs < (home / BOT_SPEED) * 1000 + 8000;
  const goHome =
    order?.kind === 'korb' ||
    player.carry.length >= BOT_CARRY ||
    (player.carry.length > 0 && (nearest === null || (!area && nearestDist > 9) || late));
  let target: { x: number; z: number } | null = null;
  const push = goHome ? null : ballTarget(field, state, player);
  if (goHome) target = { x: bx, z: bz };
  else if (push) target = push;
  else if (nearest) {
    target = nearest;
    claimed.add(nearest.id);
  } else if (area) target = { x: area[0], z: area[1] };
  else if (home > BASE_RADIUS + 2) target = { x: bx, z: bz };
  if (!target) return { x: 0, z: 0 };

  let dx = target.x - player.pos[0];
  let dz = target.z - player.pos[2];
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return { x: 0, z: 0 };
  dx /= dist;
  dz /= dist;
  const avoid = [
    ...(push ? [] : state.balls.filter((b) => ballHere(b, state.elapsedMs)).map((b) => ({ x: b.p[0], z: b.p[2], r: BALL_RADIUS }))),
    ...field.obstacles.map((o) => ({ x: o.x, z: o.z, r: o.r })), ...field.podiums.map((p) => ({ x: p.x, z: p.z, r: Math.max(p.hx, p.hz) * 1.15 })),
  ];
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
  const mode: SammelMode = isSammelMode(options.mode) ? options.mode : 'miteinander';
  const island: IslandId = isIslandId(options.island) ? options.island : 'bach';
  const field = buildField(seed, island);
  const players: SammelPlayerState[] = [];
  const teams = dealTeams(Array.from({ length: humans }, (_, i) => `p${i}`), Array.from({ length: bots }, (_, i) => `b${i}`));
  for (let i = 0; i < humans; i += 1) players.push(createPlayer(`p${i}`, i, false, seed, field, mode, teams[`p${i}`]!));
  for (let i = 0; i < bots; i += 1) players.push(createPlayer(`b${i}`, humans + i, true, seed, field, mode, teams[`b${i}`]!));
  return {
    tick: 0,
    elapsedMs: 0,
    seed,
    camera: parseCamera(options.camera),
    phase: 'play',
    mode,
    island,
    waiting: options.wait === true || options.wait === 'true',
    host: options.host !== false,
    crew: humans,
    teams,
    scores: [0, 0],
    balls: field.balls.map((_, i) => homeBall(field, i)),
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
  const field = buildField(next.seed, next.island);
  for (const seed of seeds) {
    if (!isBotId(seed.id) || next.players.some((p) => p.id === seed.id)) continue;
    if (next.players.length >= MAX_PLAYERS) break;
    const index = Number(seed.id.slice(1));
    const sizes = next.players.reduce((n, p) => ((n[p.team] += 1), n), [0, 0] as [number, number]);
    const team = next.teams[seed.id] ?? (sizes[0] <= sizes[1] ? 0 : 1);
    next.teams[seed.id] = team;
    const bot = createPlayer(seed.id, 1 + index, true, next.seed, field, next.mode, team);
    if (seed.pos) {
      bot.pos = [r3(seed.pos[0]), groundHeightAt(field, seed.pos[0], seed.pos[1]), r3(seed.pos[1])];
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

/** Neue Runde mit gleicher Besetzung, auf Wunsch mit anderer Spielart oder Insel. */
export function resetRound(state: SammelState, change: { mode?: SammelMode; island?: IslandId; waiting?: boolean } = {}): SammelState {
  const mode = change.mode ?? state.mode;
  const island = change.island ?? state.island;
  const field = buildField(state.seed, island);
  return {
    ...state,
    mode,
    island,
    waiting: change.waiting ?? state.waiting,
    teams: { ...state.teams },
    scores: [0, 0],
    balls: field.balls.map((_, i) => homeBall(field, i)),
    tick: 0,
    elapsedMs: 0,
    phase: 'play',
    teamScore: 0,
    botScore: 0,
    stars: 0,
    items: createItems(field),
    players: state.players.map((p) => {
      const fresh = createPlayer(p.id, p.seat, p.bot, state.seed, field, mode, p.team);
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
  const wet = prev.grounded && inWater(py);
  const current = wet ? currentAt(field, px, py, pz) : null;
  if (prev.grounded) env.surface = current ? { conveyor: current } : wet ? null : surfaceAt(field, px, pz, timeMs);
  const pace = wet ? { ...cfg, walkSpeed: cfg.walkSpeed * 0.62, sprintSpeed: cfg.sprintSpeed * 0.62 } : cfg;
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

  const vs = stepCharacterVelocity(prev, input, dt, pace, env);
  const tx = px + vs.desiredDelta[0] + vs.rideDelta[0];
  const tz = pz + vs.desiredDelta[2] + vs.rideDelta[2];
  let y = py + vs.desiredDelta[1];
  let [x, z] = resolveObstacles(field, tx, tz);
  // Podestwände halten nur Figuren draußen, deren Füße zu Beginn des Schritts unter der Oberseite waren (wer von oben
  // kommt, landet auf dem Podest, wer an der Kante hängt oder sich hochzieht, ist ohnehin geführt).
  if (!isOnLedge(vs.state)) [x, z] = resolvePodiums(field, x, py, z);
  const ground = groundHeightAt(field, x, z, py);
  let grounded = false;
  const guided = isOnLedge(vs.state) || Boolean(vs.state.ladder?.active);
  // Bergab bleibt die Figur am Boden, bergauf hebt er sie; nur ein Sprung löst sie davon.
  const stick = prev.grounded && !vs.jumped && !vs.dived && !guided && y - ground < 0.35;
  if ((y <= ground || stick) && vs.state.vel[1] <= 0) {
    y = ground;
    grounded = true;
  } else if (y < ground && !guided) y = ground;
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
      let ay = groundHeightAt(field, ax, az, victim.pos[1] + 0.3);
      // Nicht auf einen Turm schleudern, an dessen Fuß die Figur steht.
      if (ay > victim.pos[1] + 1.4) {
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
  const field = buildField(next.seed, next.island);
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

/** Sterne gibt es nur im Miteinander; im Teamspiel zählen die beiden Punktestände. */
const roundStars = (s: SammelState): number => (s.mode === 'teams' ? 0 : starsFor(starScore(s.teamScore, s.botScore), s.crew));

function addPoints(state: SammelState, value: number, team: SammelTeam, bot: boolean): void {
  state.teamScore += value;
  if (bot) state.botScore += value;
  if (state.mode === 'teams') state.scores[team] += value;
  state.stars = roundStars(state);
}

/** Wann ein eingesammeltes Stück wieder da ist; Stücke aus dem Regen wachsen nicht nach. */
const respawnTime = (field: Field, id: string, elapsedMs: number): number => (fieldItem(field, id)?.fallsAtMs === undefined ? elapsedMs + ITEM_RESPAWN_MS : NEVER_MS);

/** Ein fester Schritt der ganzen Welt (`dt` ≈ 1/60). `edges` = Flanken (Sprung, Aktion) zählen in diesem Teilschritt. */
function stepOnce(state: SammelState, inputs: ReadonlyMap<string, WorldInput>, dt: number, edges: boolean, events: SammelEvent[]): SammelState {
  const dtMs = dt * 1000;
  const next = cloneState(state);
  const field = buildField(next.seed, next.island);
  const moving = next.phase === 'play';
  // Vor dem Start laufen alle frei herum, aber Uhr, Sammeln, Kugeln und Bots ruhen.
  const playing = moving && !next.waiting;
  if (playing) next.elapsedMs += dtMs;

  const held = new Set(next.players.flatMap((p) => p.carry));
  for (const it of next.items) {
    if (!it.alive && !held.has(it.id) && next.elapsedMs >= it.respawnAtMs) it.alive = true;
  }

  const claimed = new Set<string>();
  for (const player of next.players) {
    const raw = player.bot ? undefined : inputs.get(player.id);
    let input: CharacterMoveInput = NO_INPUT;
    if (moving) {
      if (player.bot) {
        // Pausen im eigenen Takt (nie mit Auftrag oder an der Kugel), damit Helfer nicht wie am Schnürchen laufen.
        const rests = !player.order && (next.elapsedMs + player.seat * 1700) % BOT_BEAT_MS < BOT_REST_MS && !ballTarget(field, next, player);
        if (playing && !rests) {
          const dir = botDirection(field, next, player, claimed);
          const scale = BOT_SPEED / HUMAN_SPEED;
          input = { ...NO_INPUT, moveX: dir.x * scale, moveZ: dir.z * scale };
        }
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

  if (playing) {
    const bodies = [
      ...next.players.map((p) => ({ pos: p.pos, vel: p.vel, human: !p.bot, diving: p.motion.dive.active })),
      ...next.neighbors.map((n) => ({ pos: n.pos, vel: n.vel, human: true })),
    ];
    next.balls = next.balls.map((b, i) => stepBall(field, i, b, bodies, next.elapsedMs, dt));
    const [a, b] = next.balls;
    if (a && b && ballHere(a, next.elapsedMs) && ballHere(b, next.elapsedMs)) {
      const dx = b.p[0] - a.p[0];
      const dz = b.p[2] - a.p[2];
      const d = Math.hypot(dx, dz);
      if (d < BALL_RADIUS * 2 && d > 1e-4 && Math.abs(a.p[1] - b.p[1]) < BALL_RADIUS) {
        const push = (BALL_RADIUS * 2 - d) * 4;
        a.v = [r3(a.v[0] - (dx / d) * push), a.v[1], r3(a.v[2] - (dz / d) * push)];
        b.v = [r3(b.v[0] + (dx / d) * push), b.v[1], r3(b.v[2] + (dz / d) * push)];
      }
    }
    next.balls.forEach((ball, index) => {
      if (!ballHere(ball, next.elapsedMs)) return;
      // Figuren stehen neben der Kugel, nicht darin.
      for (const p of next.players) {
        const dx = p.pos[0] - ball.p[0];
        const dz = p.pos[2] - ball.p[2];
        const d = Math.hypot(dx, dz);
        const min = BALL_RADIUS + 0.4;
        if (d >= min || p.pos[1] > ball.p[1] + 0.6 || p.pos[1] < ball.p[1] - BALL_RADIUS - 1.2) continue;
        const [x, z] = resolveObstacles(field, ball.p[0] + (d < 1e-4 ? min : (dx / d) * min), ball.p[2] + (d < 1e-4 ? 0 : (dz / d) * min));
        p.pos[0] = r3(x);
        p.pos[2] = r3(z);
        p.pos[1] = r3(Math.max(p.pos[1], groundHeightAt(field, x, z, p.pos[1])));
      }
      if (!next.host) return;
      for (const team of next.mode === 'teams' ? ([0, 1] as const) : ([0] as const)) {
        const [bx, bz] = basketAt(field, next.mode, team, next.elapsedMs);
        if (Math.hypot(ball.p[0] - bx, ball.p[2] - bz) > BASE_RADIUS - 0.5) continue;
        const value = inRush(next.elapsedMs) ? BALL_VALUE * 2 : BALL_VALUE;
        const bot = ball.humanMs < 0 || next.elapsedMs - ball.humanMs > 8000;
        addPoints(next, value, team, bot);
        next.balls[index] = homeBall(field, index, next.elapsedMs + BALL_RESPAWN_MS);
        events.push({ type: 'goal', by: 'p0', ball: index, value, team, ...(bot ? { bot: true } : {}) });
        return;
      }
    });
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
    if (p.grounded) p.pos[1] = groundHeightAt(field, x, z, p.pos[1]);
  });

  for (const player of next.players) {
    const raw = player.bot ? undefined : inputs.get(player.id);
    if (Math.hypot(player.vel[0], player.vel[2]) > 0.3) {
      const diff = wrap(Math.atan2(player.vel[0], player.vel[2]) - player.yaw);
      player.yaw = r3(wrap(player.yaw + diff * Math.min(1, dt * 12)));
    }

    if (playing) {
      // Einsammeln: nächstes lebendes Stück in Reichweite, solange Platz im Korb ist.
      while (player.carry.length < (player.bot ? BOT_CARRY : CARRY_CAP)) {
        let best: { st: SammelItemState; d: number } | null = null;
        for (const st of next.items) {
          if (!st.alive || next.elapsedMs < (st.pickAtMs ?? 0)) continue;
          const spot = itemSpot(field, st);
          if (!spot) continue;
          const lift = player.pos[1] - spot.y;
          // Unter einer Brücke im Bach reicht die Hand bis auf die Bohlen, damit dort niemand vergeblich steht.
          if (lift > 1.3 || lift < (onBridge(field, spot.x, spot.z) ? -1.7 : -0.6)) continue;
          const d = Math.hypot(spot.x - player.pos[0], spot.z - player.pos[2]);
          if (d <= (player.bot ? ITEM_PICK_RADIUS : MAGNET_RADIUS) && (!best || d < best.d)) best = { st, d };
        }
        if (!best) break;
        best.st.alive = false;
        best.st.respawnAtMs = respawnTime(field, best.st.id, next.elapsedMs);
        delete best.st.at;
        delete best.st.y;
        delete best.st.pickAtMs;
        player.carry.push(best.st.id);
        events.push({ type: 'pickup', itemId: best.st.id, by: player.id });
      }
      const [bx, bz] = basketAt(field, next.mode, player.team, next.elapsedMs);
      const atBasket = Math.hypot(player.pos[0] - bx, player.pos[2] - bz) <= BASE_RADIUS + 0.2;
      if (player.carry.length > 0 && player.pos[1] < 1.3 && atBasket) {
        const series = !player.bot && player.series > 0 && next.elapsedMs - player.seriesMs <= SERIES_MS ? player.series + 1 : 1;
        const value = deliveryValue(carriedValue(field, player), player.carry.length, series, next.elapsedMs);
        player.series = series;
        player.seriesMs = Math.round(next.elapsedMs);
        player.delivered += value;
        addPoints(next, value, player.team, player.bot);
        events.push({ type: 'deliver', by: player.id, count: player.carry.length, value, team: player.team, series });
        player.carry = [];
      }
      // Auftrag „zum Korb“ endet am Korb; danach entscheidet der Bot wieder selbst.
      if (player.order?.kind === 'korb' && player.carry.length === 0 && atBasket) {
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

  next.stars = roundStars(next);
  if (playing && next.elapsedMs >= ROUND_DURATION_MS) {
    next.phase = 'done';
    next.elapsedMs = ROUND_DURATION_MS;
    events.push({ type: 'finish', teamScore: next.teamScore, stars: next.stars, by: 'p0', scores: [next.scores[0], next.scores[1]] });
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
  if (event.type === 'reset') return resetRound(next, { ...(event.mode ? { mode: event.mode } : {}), ...(event.island ? { island: event.island } : {}) });
  if (event.type === 'start') {
    next.waiting = false;
    return next;
  }
  if (event.type === 'setup') {
    next.mode = event.mode;
    next.island = event.island;
    next.crew = event.crew;
    next.stars = roundStars(next);
    return withTeams(next, Object.fromEntries(event.teams), localId);
  }
  if (event.type === 'goal') {
    if (!next.balls[event.ball]) return state;
    next.balls[event.ball] = homeBall(buildField(next.seed, next.island), event.ball, next.elapsedMs + BALL_RESPAWN_MS);
    addPoints(next, Math.trunc(event.value), event.team, Boolean(event.bot));
    return next;
  }
  if (event.type === 'bots') {
    if (!event.balls && event.t === undefined) return state;
    // Der Host gibt Uhr und Kugeln vor; kleine Abweichungen zieht die Vorausrechnung sanft nach.
    if (event.t !== undefined && next.phase === 'play' && !next.waiting && Math.abs(event.t - next.elapsedMs) > 350) next.elapsedMs = event.t;
    event.balls?.forEach(([x, y, z, vx, vy, vz, wait], i) => {
      const ball = next.balls[i];
      if (!ball) return;
      ball.goneUntilMs = wait > 0 ? next.elapsedMs + wait : 0;
      const off = Math.hypot(x - ball.p[0], y - ball.p[1], z - ball.p[2]);
      const k = off > 2.5 ? 1 : off > 0.08 ? 0.35 : 0;
      ball.p = [r3(ball.p[0] + (x - ball.p[0]) * k), r3(ball.p[1] + (y - ball.p[1]) * k), r3(ball.p[2] + (z - ball.p[2]) * k)];
      if (k > 0) {
        ball.v = [vx, vy, vz];
        ball.n = null;
      }
      ball.touchMs = next.elapsedMs;
    });
    return next;
  }
  if (event.type === 'seite' || event.type === 'stumble' || event.type === 'shove' || event.type === 'bounce') return state;
  // Nur wer die Bots simuliert (Host), führt Aufträge aus; Gäste haben keine Bots im Stand.
  if (event.type === 'command') return applyBotOrders(state, event.bots, event.order, event.at);
  if (event.type === 'deliver') {
    if (!Number.isFinite(event.value) || event.value < 0 || event.value > MAX_DELIVERY) return state;
    addPoints(next, Math.trunc(event.value), event.team ?? next.teams[event.by] ?? 0, isBotId(event.by));
    return next;
  }
  if (event.type === 'finish') {
    next.phase = 'done';
    next.elapsedMs = ROUND_DURATION_MS;
    next.teamScore = Math.max(next.teamScore, Math.trunc(event.teamScore));
    if (event.scores) next.scores = [event.scores[0], event.scores[1]];
    next.stars = roundStars(next);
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
  item.respawnAtMs = respawnTime(buildField(next.seed, next.island), item.id, next.elapsedMs);
  delete item.at;
  delete item.y;
  delete item.pickAtMs;
  return next;
}

export function buildSammelContext(state: SammelState, localPlayerId: string): WorldContext {
  const local = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
  if (!local) return { worldId: meta.id, camera: state.camera, tick: state.tick, player: null, nearbyObjects: [] };
  const field = buildField(state.seed, state.island);
  const objects: WorldContextObject[] = [];
  const dist = (x: number, y: number, z: number) => r3(Math.hypot(local.pos[0] - x, local.pos[1] - y, local.pos[2] - z));
  const [bx, bz] = basketAt(field, state.mode, local.team, state.elapsedMs);
  objects.push({ id: 'korb', kind: 'goal', pos: [bx, 0, bz], dist: dist(bx, 0, bz) });
  state.balls.forEach((b, i) => {
    if (ballHere(b, state.elapsedMs)) objects.push({ id: `kugel:${i}`, kind: 'collectible', pos: roundVec3(b.p), dist: dist(b.p[0], b.p[1], b.p[2]) });
  });
  for (const st of state.items) {
    if (!st.alive) continue;
    const spot = itemSpot(field, st);
    const it = fieldItem(field, st.id);
    if (!spot || !it) continue;
    objects.push({ id: `${it.kind}:${it.id}`, kind: 'collectible', pos: [spot.x, spot.y, spot.z], dist: dist(spot.x, spot.y, spot.z) });
  }
  for (const p of state.players) {
    if (p.id === local.id) continue;
    objects.push({ id: `${p.bot ? 'bot' : 'player'}:${p.id}`, kind: 'player', pos: roundVec3(p.pos), dist: dist(p.pos[0], p.pos[1], p.pos[2]) });
  }
  // Der Korb steht immer dabei, auch wenn viele Stücke näher liegen.
  objects.sort((a, b) => Number(b.id === 'korb') - Number(a.id === 'korb') || a.dist - b.dist || (a.id < b.id ? -1 : 1));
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
