import { figureFromSeed, serializePlayerFigure } from '@brett-und-blatt/engine';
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
  resolveObstacles,
  type Field,
} from './field';
import { meta } from './meta';

/*
 * Reine deterministische `WorldModule`-Simulation für „Sammelfieber“ (#1690).
 * Strikt frei von `three`, `@react-three/*`, Rapier und DOM-APIs.
 * Menschen werden über `inputs` gesteuert (`p0`, `p1` …), Bots (`b0`, `b1` …) entscheiden selbst.
 */

export const HUMAN_SPEED = 5.4;
export const BOT_SPEED = 4.3;
export const SPRINT_FACTOR = 1.3;
export const JUMP_SPEED = 6.4;
export const GRAVITY = 18;
export const MAX_PLAYERS = 8;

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
}

export interface SammelItemState {
  id: string;
  alive: boolean;
  respawnAtMs: number;
}

export type SammelPhase = 'play' | 'done';

export interface SammelState {
  tick: number;
  elapsedMs: number;
  seed: string;
  camera: WorldCameraMode;
  phase: SammelPhase;
  teamScore: number;
  stars: number;
  items: SammelItemState[];
  players: SammelPlayerState[];
}

export type SammelEvent =
  | { type: 'pickup'; itemId: string; by: string }
  | { type: 'deliver'; by: string; count: number; value: number }
  | { type: 'finish'; teamScore: number; stars: number; by: string }
  | { type: 'reset'; by: string }
  /** Host → alle (#1713): Posen der vom Host simulierten Bots; Form je Eintrag siehe `SammelBotWire`. */
  | { type: 'bots'; by: string; list: SammelBotWire[] };

/** `[Bot-Nummer, x, z, Blickrichtung, vx, vz, Anzahl getragener Stücke]`. */
export type SammelBotWire = [number, number, number, number, number, number, number];

export const isBotId = (id: string): boolean => /^b\d{1,2}$/.test(id);

export type SammelSnapshot = SammelState;

const r3 = (n: number): number => {
  const v = Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
  return v === 0 ? 0 : v;
};
const roundVec3 = (v: readonly [number, number, number]): Vec3 => [r3(v[0]), r3(v[1]), r3(v[2])];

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
  };
}

function createItems(field: Field): SammelItemState[] {
  return field.items.map((it) => ({ id: it.id, alive: true, respawnAtMs: 0 }));
}

function cloneState(state: SammelState): SammelState {
  return {
    ...state,
    items: state.items.map((i) => ({ ...i })),
    players: state.players.map((p) => ({
      ...p,
      pos: [p.pos[0], p.pos[1], p.pos[2]],
      vel: [p.vel[0], p.vel[1], p.vel[2]],
      carry: [...p.carry],
      anim: { ...p.anim },
    })),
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

/** Weltrichtung (normiert, evtl. null) für einen Bot; zustandslos und deterministisch. */
function botDirection(
  field: Field,
  state: SammelState,
  player: SammelPlayerState,
  claimed: Set<string>,
): { x: number; z: number } {
  const remainingMs = ROUND_DURATION_MS - state.elapsedMs;
  const aliveItems = field.items.filter((it) => state.items.find((s) => s.id === it.id)?.alive && !claimed.has(it.id));
  let nearest: { x: number; z: number; id: string } | null = null;
  let nearestDist = Infinity;
  for (const it of aliveItems) {
    const d = Math.hypot(it.x - player.pos[0], it.z - player.pos[2]);
    if (d < nearestDist - 1e-9) {
      nearest = it;
      nearestDist = d;
    }
  }
  const home = Math.hypot(player.pos[0], player.pos[2]);
  const goHome =
    player.carry.length >= CARRY_CAP ||
    (player.carry.length > 0 && (nearest === null || nearestDist > 9 || remainingMs < home / BOT_SPEED * 1000 + 8000));
  let target: { x: number; z: number } | null = null;
  if (goHome) target = { x: 0, z: 0 };
  else if (nearest) {
    target = nearest;
    claimed.add(nearest.id);
  } else if (home > BASE_RADIUS + 2) target = { x: 0, z: 0 };
  if (!target) return { x: 0, z: 0 };

  let dx = target.x - player.pos[0];
  let dz = target.z - player.pos[2];
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return { x: 0, z: 0 };
  dx /= dist;
  dz /= dist;
  for (const o of field.obstacles) {
    const vx = o.x - player.pos[0];
    const vz = o.z - player.pos[2];
    const along = vx * dx + vz * dz;
    if (along <= 0 || along > Math.min(3.2, dist)) continue;
    const lateral = vx * dz - vz * dx;
    if (Math.abs(lateral) < o.r + 0.9) {
      const side = lateral >= 0 ? -1 : 1;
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
    stars: 0,
    items: createItems(field),
    players,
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
    stars: 0,
    items: createItems(field),
    players: state.players.map((p) => {
      const fresh = createPlayer(p.id, p.seat, p.bot, state.seed);
      return { ...fresh, name: p.name, figure: p.figure };
    }),
  };
}

export const worldModule: WorldModule<SammelState, SammelEvent, SammelSnapshot> = {
  info: meta,

  setup(seats, options, seed) {
    return createSammelState(seats, options, seed);
  },

  step(state, inputs: ReadonlyMap<string, WorldInput>, dtSeconds) {
    const dt = Number.isFinite(dtSeconds) && dtSeconds > 0 ? Math.min(dtSeconds, 0.1) : 1 / 60;
    const dtMs = dt * 1000;
    const next = cloneState(state);
    const field = buildField(next.seed);
    const events: SammelEvent[] = [];
    next.tick += 1;
    const playing = next.phase === 'play';
    if (playing) next.elapsedMs += dtMs;

    for (const it of next.items) {
      if (!it.alive && next.elapsedMs >= it.respawnAtMs) it.alive = true;
    }

    const claimed = new Set<string>();
    for (const player of next.players) {
      const raw = player.bot ? undefined : inputs.get(player.id);
      let wishX = 0;
      let wishZ = 0;
      let speed = player.bot ? BOT_SPEED : HUMAN_SPEED;
      let jump = false;
      if (playing) {
        if (player.bot) {
          const dir = botDirection(field, next, player, claimed);
          wishX = dir.x;
          wishZ = dir.z;
        } else if (raw) {
          const m = projectSammelMove(raw.move, next.camera, raw.lookYaw);
          const len = Math.hypot(m.x, m.z);
          const k = len > 1 ? 1 / len : 1;
          wishX = m.x * k;
          wishZ = m.z * k;
          if (raw.sprintHeld) speed *= SPRINT_FACTOR;
          jump = Boolean(raw.jumpPressed);
        }
      }
      if (player.carry.length >= CARRY_CAP) speed *= 0.92;

      const accel = Math.min(1, dt * 14);
      player.vel[0] += (wishX * speed - player.vel[0]) * accel;
      player.vel[2] += (wishZ * speed - player.vel[2]) * accel;
      if (Math.hypot(player.vel[0], player.vel[2]) < 0.02 && wishX === 0 && wishZ === 0) {
        player.vel[0] = 0;
        player.vel[2] = 0;
      }
      if (jump && player.grounded) {
        player.vel[1] = JUMP_SPEED;
        player.grounded = false;
      }
      if (!player.grounded) {
        player.vel[1] -= GRAVITY * dt;
        player.pos[1] += player.vel[1] * dt;
        if (player.pos[1] <= GROUND_Y) {
          player.pos[1] = GROUND_Y;
          player.vel[1] = 0;
          player.grounded = true;
        }
      }
      const [px, pz] = resolveObstacles(field, player.pos[0] + player.vel[0] * dt, player.pos[2] + player.vel[2] * dt);
      player.pos[0] = r3(px);
      player.pos[2] = r3(pz);
      player.pos[1] = r3(player.pos[1]);

      if (Math.hypot(player.vel[0], player.vel[2]) > 0.3) {
        const diff = wrap(Math.atan2(player.vel[0], player.vel[2]) - player.yaw);
        player.yaw = r3(wrap(player.yaw + diff * Math.min(1, dt * 12)));
      }

      if (playing && player.pos[1] < 1.3) {
        // Einsammeln: nächstes lebendes Stück in Reichweite, solange Platz im Korb ist.
        while (player.carry.length < CARRY_CAP) {
          let best: { st: SammelItemState; d: number } | null = null;
          for (const it of field.items) {
            const st = next.items.find((s) => s.id === it.id);
            if (!st || !st.alive) continue;
            const d = Math.hypot(it.x - player.pos[0], it.z - player.pos[2]);
            if (d <= ITEM_PICK_RADIUS && (!best || d < best.d)) best = { st, d };
          }
          if (!best) break;
          best.st.alive = false;
          best.st.respawnAtMs = next.elapsedMs + ITEM_RESPAWN_MS;
          player.carry.push(best.st.id);
          events.push({ type: 'pickup', itemId: best.st.id, by: player.id });
        }
        if (player.carry.length > 0 && Math.hypot(player.pos[0], player.pos[2]) <= BASE_RADIUS + 0.2) {
          const value = carriedValue(field, player);
          next.teamScore += value;
          player.delivered += value;
          events.push({ type: 'deliver', by: player.id, count: player.carry.length, value });
          player.carry = [];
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

    next.stars = starsFor(next.teamScore);
    if (playing && next.elapsedMs >= ROUND_DURATION_MS) {
      next.phase = 'done';
      next.elapsedMs = ROUND_DURATION_MS;
      events.push({ type: 'finish', teamScore: next.teamScore, stars: next.stars, by: 'p0' });
    }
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
  if (event.type === 'bots') return state;
  if (event.type === 'deliver') {
    if (!Number.isFinite(event.value) || event.value < 0 || event.value > CARRY_CAP * 3) return state;
    next.teamScore += Math.trunc(event.value);
    next.stars = starsFor(next.teamScore);
    return next;
  }
  if (event.type === 'finish') {
    next.phase = 'done';
    next.elapsedMs = ROUND_DURATION_MS;
    next.teamScore = Math.max(next.teamScore, Math.trunc(event.teamScore));
    next.stars = starsFor(next.teamScore);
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
  return next;
}

export function buildSammelContext(state: SammelState, localPlayerId: string): WorldContext {
  const local = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
  if (!local) return { worldId: meta.id, camera: state.camera, tick: state.tick, player: null, nearbyObjects: [] };
  const field = buildField(state.seed);
  const objects: WorldContextObject[] = [];
  const dist = (x: number, y: number, z: number) => r3(Math.hypot(local.pos[0] - x, local.pos[1] - y, local.pos[2] - z));
  objects.push({ id: 'korb', kind: 'goal', pos: [0, 0, 0], dist: dist(0, 0, 0) });
  for (const it of field.items) {
    if (!state.items.find((s) => s.id === it.id)?.alive) continue;
    objects.push({ id: `${it.kind}:${it.id}`, kind: 'collectible', pos: [it.x, 0, it.z], dist: dist(it.x, 0, it.z) });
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
