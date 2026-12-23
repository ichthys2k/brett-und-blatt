import { clampWorldInput, type WorldContext, type WorldContextObject, type WorldInput, type WorldModule } from '@brett-und-blatt/welt3d/light';

import { meta } from './meta';
import { createRound, stepRound } from './sim';
import * as T from './tuning';
import type { FigureInput, RoundState } from './types';

/*
 * Die Runde als Weltmodul: dieselben Regeln wie in der App (`stepRound`), nur über `WorldInput` gesteuert. Freie Plätze
 * stehen hier still (die Bots gehören nicht zum reinen JSON-Stand). Die Ansicht spielt über `RoundHost`; dieses Modul
 * dient den Vertragsprüfungen und Agenten.
 */

export interface SnowWorldState {
  round: RoundState;
  /** Angesammelte Zeit bis zum nächsten Takt (s). */
  carry: number;
  steps: number;
}

export const worldModule: WorldModule<SnowWorldState, never> = {
  info: meta,
  setup(seats, _options, seed) {
    const count = Math.max(1, Math.min(T.MAX_SLOTS, seats));
    const players = Array.from({ length: count }, (_, i) => `p${i}`);
    return { round: createRound({ seed, squadSize: 1, players, slots: count > 16 ? T.MAX_SLOTS : 16 }), carry: 0, steps: 0 };
  },
  step(state, inputs: ReadonlyMap<string, WorldInput>, dt) {
    const next: SnowWorldState = { round: structuredClone(state.round), carry: state.carry + Math.max(0, Math.min(0.25, dt)), steps: state.steps + 1 };
    const held: Record<number, FigureInput> = {};
    for (const [id, raw] of inputs) {
      const f = next.round.figures.find((x) => x.by === id);
      if (!f) continue;
      const i = clampWorldInput(raw);
      const yaw = -i.lookYaw;
      const [mx, mz] = i.move;
      held[f.id] = {
        look: yaw,
        move: { x: Math.cos(yaw) * mx + Math.sin(yaw) * mz, z: Math.sin(yaw) * mx - Math.cos(yaw) * mz },
        ...(i.primaryPressed ? { throw: { yaw, pitch: 0.25, power: 1 } } : {}),
        ...(i.secondaryPressed ? { catch: true } : {}),
        ...(i.jumpPressed ? { jump: { x: f.x + Math.sin(yaw) * 100, z: f.z - Math.cos(yaw) * 100 } } : {}),
      };
    }
    while (next.carry >= T.DT - 1e-9) {
      next.carry = Math.max(0, next.carry - T.DT);
      stepRound(next.round, held);
    }
    return { state: next, events: [] };
  },
  snapshot: (state) => structuredClone(state),
  restore: (snapshot) => structuredClone(snapshot),
  contextOf(state, localPlayerId): WorldContext {
    const s = state.round;
    const me = s.figures.find((f) => f.by === localPlayerId) ?? null;
    const at = (x: number, z: number): number => (me ? Math.hypot(x - me.x, z - me.z) : 0);
    const near: WorldContextObject[] = [
      ...s.figures.filter((f) => f !== me && f.state !== 'out').map((f) => ({ id: `figur-${f.id}`, kind: f.by ? ('player' as const) : ('npc' as const), pos: [f.x, f.y, f.z] as const, dist: at(f.x, f.z) })),
      ...s.map.campfires.map((c, n) => ({ id: `feuer-${n}`, kind: 'goal' as const, pos: [c.x, 0, c.z] as const, dist: at(c.x, c.z) })),
      ...s.items.slice(0, 40).map((i) => ({ id: `fund-${i.id}`, kind: 'collectible' as const, pos: [i.x, 0, i.z] as const, dist: at(i.x, i.z) })),
    ];
    return {
      worldId: meta.id,
      camera: 'third',
      tick: s.tick,
      player: me ? { pos: [me.x, me.y, me.z], vel: [0, 0, 0], grounded: me.state === 'up' || me.state === 'snowed', clip: me.state, score: me.hits } : null,
      nearbyObjects: near.sort((a, b) => a.dist - b.dist).slice(0, 12),
    };
  },
};
