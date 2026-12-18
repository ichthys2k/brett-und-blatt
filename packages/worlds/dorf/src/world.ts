import { emptyWorldInput, type WorldInput, type WorldModule } from '@brett-und-blatt/welt3d/light';
import {
  worldModule as kloetzchenModule,
  type KloetzchenNetEvent,
  type KloetzchenSnapshot,
  type KloetzchenState,
} from '@brett-und-blatt/world-kloetzchenland';
import './gelaende';
import { DORF_SEED, DORF_SEED_PREFIX } from './karte';
import { meta } from './meta';

/*
 * Reines `WorldModule` für „Dorf Brezelbach“ (#1836): die Voxel-Simulation von Klötzchenland (Bewegung, Zustand,
 * Snapshots), aber auf der festen Dorfkarte und ohne Bauen. `import './gelaende'` trägt die Landschaft ein.
 */

type DorfState = KloetzchenState;

/** Ohne Bauen: Abbauen und Setzen der Eingaben werden verworfen (das Dorf bleibt für alle gleich). */
function withoutBuilding(inputs: ReadonlyMap<string, WorldInput>): ReadonlyMap<string, WorldInput> {
  const out = new Map<string, WorldInput>();
  for (const [id, input] of inputs) {
    out.set(id, { ...emptyWorldInput(), ...input, primaryPressed: false, secondaryPressed: false });
  }
  return out;
}

export const worldModule: WorldModule<DorfState, KloetzchenNetEvent, KloetzchenSnapshot> = {
  ...kloetzchenModule,
  info: meta,

  setup(seats, options, seed) {
    const own = typeof seed === 'string' && seed.startsWith(DORF_SEED_PREFIX) ? seed : DORF_SEED;
    const state = kloetzchenModule.setup(seats, options, own);
    return { ...state, doc: { ...state.doc, allowGuestsBuild: false } };
  },

  step(state, inputs, dt) {
    return kloetzchenModule.step(state, withoutBuilding(inputs), dt);
  },

  contextOf(state, localPlayerId) {
    return { ...kloetzchenModule.contextOf(state, localPlayerId), worldId: meta.id };
  },
};
