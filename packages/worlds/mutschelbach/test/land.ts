import { standHoehe } from '../src/bruecke';
import { LAGEN, drehe, toLokal, toWelt, type LandId } from '../src/lage';
import { ABSCHNITT } from '../src/physik';
import type { Relief } from '../src/relief';
import type { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';

/*
 * Helfer für die Tests eines umgezogenen Landes: Die Prüfungen rechnen weiter in den lokalen Koordinaten des Landes
 * (`lage.ts`), Gelände, Physik und Raum bekommen Weltkoordinaten.
 */
export function landSicht(id: LandId, relief: Relief) {
  const lage = LAGEN[id];
  const welt = (x: number, z: number): [number, number] => toWelt(lage, x, z);
  type Stand = ReturnType<WorldPhysicsSimulation['getState']>;
  /** `pos` lokal, `welt` wie in der Simulation. */
  const lokalStand = (s: Stand) => {
    const [x, z] = toLokal(lage, s.pos[0], s.pos[2]);
    return { ...s, pos: [x, s.pos[1], z] as [number, number, number], welt: s.pos };
  };
  return {
    welt,
    y: (x: number, z: number) => relief.y(...welt(x, z)),
    stand: (x: number, z: number) => standHoehe(relief, ...welt(x, z)),
    /** Kachel (ix, iz), in der die Mitte der lokalen Kachel (ix, iz) heute liegt. */
    kachel: (ix: number, iz: number): [number, number] => {
      const [x, z] = welt((ix + 0.5) * ABSCHNITT, (iz + 0.5) * ABSCHNITT);
      return [Math.floor(x / ABSCHNITT), Math.floor(z / ABSCHNITT)];
    },
    sim: (sim: WorldPhysicsSimulation) => ({
      getState: () => lokalStand(sim.getState()),
      step: (input: Parameters<WorldPhysicsSimulation['step']>[0], dt: number) => {
        const [moveX, moveZ] = drehe(lage.q, input.moveX, input.moveZ);
        return { state: lokalStand(sim.step({ ...input, moveX, moveZ }, dt).state) };
      },
      dispose: () => sim.dispose(),
    }),
  };
}
