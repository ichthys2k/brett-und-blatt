import type { RosterEntry } from '@brett-und-blatt/strategie/light';
import { clampWorldInput, type WorldContext, type WorldContextObject, type WorldInput, type WorldModule } from '@brett-und-blatt/welt3d/light';

import { applyCommand, arenaGame, validOptions } from './game';
import { meta } from './meta';
import { SLOTS } from './heroes';
import type { ArenaOptions, ArenaState } from './types';

/*
 * Die Arena als Weltmodul: dieselbe Runde wie `arenaGame`, nur über `WorldInput` gesteuert (Stick und Tasten). Die Ansicht
 * spielt über `useMatch`; dieses Modul dient den Vertragsprüfungen und Agenten.
 */

export interface ArenaWorldState {
  arena: ArenaState;
  /** Angesammelte Zeit bis zum nächsten Takt (s). */
  carry: number;
  steps: number;
}

const TICK = 1 / arenaGame.tickHz;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function optionsOf(raw: Record<string, string>): ArenaOptions {
  const map = raw.map ?? raw.karte;
  const o = { minutes: Number(raw.minutes ?? arenaGame.defaultOptions.minutes), bots: raw.bots ?? arenaGame.defaultOptions.bots, ...(map ? { map } : {}) };
  return validOptions(o) ? o : { ...arenaGame.defaultOptions };
}

export const worldModule: WorldModule<ArenaWorldState, never> = {
  info: meta,
  setup(seats, options, seed) {
    const roster: RosterEntry[] = Array.from({ length: Math.max(1, Math.min(6, seats)) }, (_, i) => ({ id: `p${i}`, name: `Spieler ${i + 1}`, team: i % 2 === 0 ? 1 : 2, pick: '' }));
    return { arena: clone(arenaGame.create(optionsOf(options), roster, seed)), carry: 0, steps: 0 };
  },
  step(state, inputs: ReadonlyMap<string, WorldInput>, dt) {
    const next: ArenaWorldState = { arena: clone(state.arena), carry: state.carry + Math.max(0, Math.min(0.25, dt)), steps: state.steps + 1 };
    for (const [id, raw] of inputs) {
      const i = clampWorldInput(raw);
      if (Math.hypot(...i.move) > 0.12) applyCommand(next.arena, id, { c: 'stick', dx: i.move[0], dz: -i.move[1] });
      const pressed = [i.primaryPressed, i.secondaryPressed, i.jumpPressed, i.actionPressed === true];
      pressed.forEach((on, slot) => {
        if (on) applyCommand(next.arena, id, { c: 'cast', slot: SLOTS[slot]! });
      });
    }
    while (next.carry >= TICK - 1e-9) {
      next.carry = Math.max(0, next.carry - TICK);
      if (!next.arena.over) arenaGame.tick(next.arena, TICK);
    }
    next.arena = clone(next.arena);
    return { state: next, events: [] };
  },
  snapshot: (state) => clone(state),
  restore: (snapshot) => clone(snapshot),
  contextOf(state, localPlayerId): WorldContext {
    const s = state.arena;
    const me = s.heroes.find((h) => h.by === localPlayerId) ?? null;
    const at = (x: number, z: number): number => (me ? Math.hypot(x - me.x, z - me.z) : 0);
    const near: WorldContextObject[] = [
      ...s.heroes.filter((h) => h !== me).map((h) => ({ id: `held-${h.id}`, kind: h.by ? ('player' as const) : ('npc' as const), pos: [h.x, 0, h.z] as const, dist: at(h.x, h.z) })),
      ...[...s.snowmen, ...s.banners].filter((f) => f.dry > 0).map((f) => ({ id: `${f.sort}-${f.id}`, kind: f.sort === 'fahne' ? ('goal' as const) : ('building' as const), pos: [f.x, 0, f.z] as const, dist: at(f.x, f.z) })),
      ...s.camps.filter((c) => c.dry > 0).map((c) => ({ id: `lager-${c.id}`, kind: 'collectible' as const, pos: [c.x, 0, c.z] as const, dist: at(c.x, c.z) })),
    ];
    return {
      worldId: meta.id,
      camera: 'topdown',
      tick: s.tick,
      player: me ? { pos: [me.x, 0, me.z], vel: [0, 0, 0], grounded: !me.leap, clip: me.wet > 0 ? 'nass' : me.moving ? 'gehen' : 'stehen', score: me.level } : null,
      nearbyObjects: near.sort((a, b) => a.dist - b.dist).slice(0, 12),
    };
  },
};
