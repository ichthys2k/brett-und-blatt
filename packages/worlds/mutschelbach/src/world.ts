import {
  emptyWorldInput,
  type WorldContext,
  type WorldInput,
  type WorldModule,
  type WorldPlayerState,
  type WorldStepResult,
} from '@brett-und-blatt/welt3d/light';
import { standHoehe } from './bruecke';
import { meta } from './meta';
import { SPAWN, WELT_R, WELT_SEED } from './spec';
import { buildWelt, type Welt } from './welt';

/*
 * Weltmodul von Mutschelbach in Kenney-Optik: Gehen auf ebenem Grund mit der Kollision der Welt (`Kollision`). Kein
 * Springen und kein Bauen; Mehrspieler läuft wie bei den anderen Welten über Posen (`MeshHostTransport`) in der
 * Bühne. Reine Logik, deterministisch.
 */

export interface MutschelState {
  tick: number;
  seed: string;
  players: WorldPlayerState[];
}

export type MutschelEvent = never;

const WALK = 5.5;
const RUN = 10;
const RADIUS = 0.4;

let cached: Welt | null = null;
/** Die Welt für die Kollision, einmal gebaut. */
export function weltFuerKollision(): Welt {
  cached ??= buildWelt(WELT_SEED);
  return cached;
}

function clone(state: MutschelState): MutschelState {
  return { ...state, players: state.players.map((p) => ({ ...p, pos: [...p.pos], vel: [...p.vel], checkpoint: [...p.checkpoint] })) };
}

/** Bewegung relativ zur Kamera: vorwärts (move z = −1) läuft von der Kamera weg. */
export function moveDirection(move: readonly [number, number], yaw: number): [number, number] {
  const [fx, fz] = move;
  return [fx * Math.cos(yaw) + fz * Math.sin(yaw), -fx * Math.sin(yaw) + fz * Math.cos(yaw)];
}

export const worldModule: WorldModule<MutschelState, MutschelEvent, MutschelState> = {
  info: meta,

  setup(seats, _options, seed) {
    const n = Math.max(1, Math.min(meta.players.max, Math.floor(seats)));
    const players: WorldPlayerState[] = Array.from({ length: n }, (_, seat) => {
      const x = SPAWN[0] + ((seat % 8) - (Math.min(n, 8) - 1) / 2) * 1.6;
      const z = SPAWN[1] + Math.floor(seat / 8) * 1.6;
      return { id: `p${seat}`, seat, name: `Spieler ${seat + 1}`, figure: '', pos: [x, weltFuerKollision().relief.y(x, z), z], vel: [0, 0, 0], yaw: Math.PI, grounded: true, clip: 'stehen', score: 0, checkpoint: [x, weltFuerKollision().relief.y(x, z), z] };
    });
    return { tick: 0, seed: typeof seed === 'string' && seed.length > 0 ? seed : WELT_SEED, players };
  },

  step(prev, inputs, dt): WorldStepResult<MutschelState, MutschelEvent> {
    const state = clone(prev);
    const welt = weltFuerKollision();
    for (const p of state.players) {
      const input: WorldInput = { ...emptyWorldInput(), ...(inputs.get(p.id) ?? {}) };
      const [mx, mz] = input.move;
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        const speed = (input.sprintHeld ? RUN : WALK) * Math.min(1, len);
        const [dx, dz] = moveDirection([mx / len, mz / len], input.lookYaw);
        const [nx, nz] = welt.gehe(p.pos[0], p.pos[2], dx * speed * dt, dz * speed * dt, RADIUS);
        const r = Math.hypot(nx, nz);
        const k = r > WELT_R - 20 ? (WELT_R - 20) / r : 1;
        p.vel = [(nx - p.pos[0]) / dt, 0, (nz - p.pos[2]) / dt];
        p.pos = [nx * k, standHoehe(welt.relief, nx * k, nz * k), nz * k];
        p.yaw = Math.atan2(dx, dz);
        p.clip = input.sprintHeld ? 'laufen' : 'gehen';
      } else {
        p.vel = [0, 0, 0];
        p.pos = [p.pos[0], standHoehe(welt.relief, p.pos[0], p.pos[2]), p.pos[2]];
        p.clip = 'stehen';
      }
    }
    state.tick += 1;
    return { state, events: [] };
  },

  snapshot: clone,
  restore: clone,

  contextOf(state, localPlayerId): WorldContext {
    const local = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
    return {
      worldId: meta.id,
      camera: 'third',
      tick: state.tick,
      player: local ? { pos: local.pos, vel: local.vel, grounded: true, clip: local.clip, score: local.score } : null,
      nearbyObjects: [],
    };
  },
};
