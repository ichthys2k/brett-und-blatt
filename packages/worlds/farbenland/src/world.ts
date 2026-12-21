import type { RosterEntry } from '@brett-und-blatt/strategie/light';
import { clampWorldInput, type WorldContext, type WorldContextObject, type WorldInput, type WorldModule } from '@brett-und-blatt/welt3d/light';

import { applyCommand, landGame, validOptions } from './game';
import { meta } from './meta';
import { B, U, homeOf, type LandState } from './state';
import type { LandCommand, LandOptions } from './types';

/*
 * Farbenland als Weltmodul: dieselbe Runde wie `landGame`, mit vier Tasten gesteuert. Die Ansicht spielt über `useMatch`;
 * dieses Modul dient den Vertragsprüfungen und Agenten.
 *
 *   Haupttaste     Bauer ausbilden          Sprung   freie Bauern sammeln
 *   Zweittaste     Läufer ausbilden         Aktion   alle Figuren zum anderen Haupthaus vorrücken
 */

type Bytes = 'ground' | 'vision' | 'shown';
/** Stand als reines JSON: Raster liegen als Zahlenlisten vor. */
export type PlainLand = Omit<LandState, Bytes> & { ground: number[]; vision: [number[], number[]]; shown: [number[], number[]] };

export interface FarbenlandWorldState {
  land: PlainLand;
  /** Angesammelte Zeit bis zum nächsten Takt (s). */
  carry: number;
  steps: number;
}

const TICK = 1 / landGame.tickHz;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const pack = (s: LandState): PlainLand => ({
  ...clone({ ...s, ground: null, vision: null, shown: null }),
  ground: Array.from(s.ground),
  vision: [Array.from(s.vision[0]), Array.from(s.vision[1])],
  shown: [Array.from(s.shown[0]), Array.from(s.shown[1])],
});
const unpack = (s: PlainLand): LandState => ({
  ...clone({ ...s, ground: null, vision: null, shown: null }),
  ground: Uint8Array.from(s.ground),
  vision: [Uint8Array.from(s.vision[0]), Uint8Array.from(s.vision[1])],
  shown: [Uint8Array.from(s.shown[0]), Uint8Array.from(s.shown[1])],
});

function optionsOf(raw: Record<string, string>): LandOptions {
  const std = landGame.defaultOptions;
  const o = { minutes: Number(raw.minutes ?? std.minutes), bots: raw.bots ?? std.bots, land: raw.land ?? std.land };
  return validOptions(o) ? o : { ...std };
}

function commandsOf(s: LandState, playerId: string, i: WorldInput): LandCommand[] {
  const team = s.people.find((p) => p.id === playerId)?.team;
  if (!team) return [];
  const own = s.units.filter((u) => u.team === team && !u.wet);
  const workers = own.filter((u) => u.kind === U.bauer && u.orders.length === 0).map((u) => u.id);
  const others = own.filter((u) => u.kind !== U.bauer).map((u) => u.id);
  const out: LandCommand[] = [];
  if (i.primaryPressed) out.push({ c: 'train', id: homeOf(s, team).id, k: 'bauer' });
  if (i.secondaryPressed) {
    const hut = s.buildings.find((b) => b.team === team && b.kind === B.huette && b.done >= 1);
    if (hut) out.push({ c: 'train', id: hut.id, k: 'laeufer' });
  }
  if (i.jumpPressed && workers.length > 0) out.push({ c: 'gather', u: workers });
  if (i.actionPressed === true && others.length > 0) {
    const goal = homeOf(s, team === 1 ? 2 : 1);
    out.push({ c: 'advance', u: others, x: goal.x, z: goal.z });
  }
  return out;
}

export const worldModule: WorldModule<FarbenlandWorldState, never> = {
  info: meta,
  setup(seats, options, seed) {
    const roster: RosterEntry[] = Array.from({ length: Math.max(1, Math.min(6, seats)) }, (_, i) => ({ id: `p${i}`, name: `Spieler ${i + 1}`, team: i % 2 === 0 ? 1 : 2, pick: '' }));
    return { land: pack(landGame.create(optionsOf(options), roster, seed)), carry: 0, steps: 0 };
  },
  step(state, inputs: ReadonlyMap<string, WorldInput>, dt) {
    let carry = state.carry + Math.max(0, Math.min(0.25, dt));
    const steps = state.steps + 1;
    const pressed = [...inputs].map(([id, raw]) => [id, clampWorldInput(raw)] as const).filter(([, i]) => i.primaryPressed || i.secondaryPressed || i.jumpPressed || i.actionPressed === true);
    // Ohne Takt und ohne Taste bleibt der Stand gleich; so kostet ein Zwischenbild fast nichts.
    if (carry < TICK - 1e-9 && pressed.length === 0) return { state: { land: state.land, carry, steps }, events: [] };
    const land = unpack(state.land);
    for (const [id, i] of pressed) for (const c of commandsOf(land, id, i)) applyCommand(land, id, c);
    while (carry >= TICK - 1e-9) {
      carry = Math.max(0, carry - TICK);
      if (!land.over) landGame.tick(land, TICK);
    }
    return { state: { land: pack(land), carry, steps }, events: [] };
  },
  snapshot: (state) => clone(state),
  restore: (snapshot) => clone(snapshot),
  contextOf(state, localPlayerId): WorldContext {
    const s = state.land;
    const team = s.people.find((p) => p.id === localPlayerId)?.team ?? null;
    const home = team ? s.buildings[team - 1]! : null;
    const at = (x: number, z: number): number => (home ? Math.hypot(x - home.x, z - home.z) : 0);
    const near: WorldContextObject[] = [
      ...s.units.map((u) => ({ id: `figur-${u.id}`, kind: 'npc' as const, pos: [u.x, 0, u.z] as const, dist: at(u.x, u.z) })),
      ...s.buildings.filter((b) => b !== home).map((b) => ({ id: `gebaeude-${b.id}`, kind: 'building' as const, pos: [b.x, 0, b.z] as const, dist: at(b.x, b.z) })),
    ];
    return {
      worldId: meta.id,
      camera: 'topdown',
      tick: s.tick,
      player: home && team ? { pos: [home.x, 0, home.z], vel: [0, 0, 0], grounded: true, clip: 'stehen', score: s.area[team] } : null,
      nearbyObjects: near.sort((a, b) => a.dist - b.dist).slice(0, 12),
    };
  },
};
