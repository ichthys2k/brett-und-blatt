import { WorldMotionTracker } from '@brett-und-blatt/online';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { describe, expect, it } from 'vitest';
import { BAMBUSWEGE } from '../src/bambus';
import { standHoehe, wasserSensoren } from '../src/bruecke';
import { FernKacheln, fernOrte } from '../src/fernKacheln';
import { LAND_WEGE } from '../src/kranz';
import { LAGEN, toWelt, type LandId } from '../src/lage';
import { dauerColliders, weltAbschnitte } from '../src/physik';
import { URWALDWEGE } from '../src/regenwald';
import { buildRelief } from '../src/relief';
import { buildWelt } from '../src/welt';
import { WEG_TEMPO, aufWeg } from '../src/wege';
import { WUESTENWEGE } from '../src/wueste';

const welt = buildWelt();
const relief = buildRelief();
const orte = fernOrte(welt);

/** Von der Stadt durch den Pass und auf dem ersten Weg des Landes bis an sein Ende. Nach Süden prüft `ferne.test.ts` den Albweg. */
const ZUGAENGE: readonly (readonly [string, LandId, keyof typeof LAND_WEGE, readonly (readonly [number, number])[]])[] = [
  ['in die Bambusberge', 'bambus', 'west', BAMBUSWEGE[0]!],
  ['in den Regenwald', 'regen', 'nord', URWALDWEGE[0]!],
  ['in die Wüste', 'wueste', 'ost', WUESTENWEGE[0]!],
];

describe('Zu Fuß von der Stadt in die Länder', () => {
  for (const [name, land, richtung, landweg] of ZUGAENGE) {
    it(`führt ohne Sprung ${name}, und der Raum nimmt jede Pose an`, async () => {
      const zugang = LAND_WEGE[richtung];
      const bis = Math.hypot(...zugang.at(-1)!) + 5;
      const punkte = [...zugang, ...landweg.map(([x, z]) => toWelt(LAGEN[land], x, z)).filter((p) => Math.hypot(...p) > bis)];
      const kacheln = new FernKacheln(welt);
      const [sx, sz] = punkte[0]!;
      const sim = await WorldPhysicsSimulation.create({
        spawn: [sx, standHoehe(relief, sx, sz) + 0.1, sz],
        colliders: dauerColliders(welt),
        sections: weltAbschnitte({ relief, blocker: [...welt.blocker, ...orte.blocker] }, undefined, (ix, iz) => kacheln.at(ix, iz)?.blocker ?? []),
        sensors: wasserSensoren(),
        character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
      });
      const pruefer = new WorldMotionTracker();
      let s = sim.getState();
      let ziel = 0;
      for (let i = 0; i < 60 * 400 && ziel < punkte.length; i += 1) {
        const [dx, dz] = [punkte[ziel]![0] - s.pos[0], punkte[ziel]![1] - s.pos[2]];
        const d = Math.hypot(dx, dz);
        if (d < 3) {
          ziel += 1;
          continue;
        }
        s = sim.step({ moveX: dx / d, moveZ: dz / d, jumpHeld: false, jumpPressed: false, sprintHeld: true, speedScale: aufWeg(relief, s.pos[0], s.pos[2]) ? WEG_TEMPO : 1 }, 1 / 60).state;
        if (i % 6 === 0) expect(pruefer.check(s.pos, 0, i * (1000 / 60)).ok, s.pos.join(' ')).toBe(true);
        if (i > 60) expect(Math.abs(s.pos[1] - standHoehe(relief, s.pos[0], s.pos[2])), s.pos.map(Math.round).join(' ')).toBeLessThan(1.6);
      }
      expect(ziel, s.pos.map(Math.round).join(' ')).toBe(punkte.length);
      sim.dispose();
    }, 240_000);
  }
});
