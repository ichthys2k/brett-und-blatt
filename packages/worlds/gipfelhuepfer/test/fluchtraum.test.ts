import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import { MechanismLog, SwitchTracker, mechanismPlatforms, moverPositionAt, validateMechanism } from '@brett-und-blatt/physik3d/mechanism';
import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import {
  worldModule,
  FLUCHTRAUM,
  FR_MECHANISM,
  GIPFEL_COURSES,
  buildCourseSensors,
  buildCourseStaticColliders,
  courseCheckpointOrder,
  courseFeatures,
  getGipfelCourse,
} from '../src/index';

/*
 * Fluchtraum (#2113): Daten und die ganze Strecke mit der echten Rapier-Simulation. Die Brücken der Rätseltore sind
 * Kollisionsblöcke, die erst nach der Lösung mitgerechnet werden; der Lauf ohne sie bleibt in der ersten Grube.
 */

const C = FLUCHTRAUM;

async function run(opts: { withBridges: boolean; maxSteps: number; stopX: number }) {
  const log = new MechanismLog();
  const tracker = new SwitchTracker(FR_MECHANISM, 'ich');
  const bridgeIds = new Set(C.bridges.map((b) => b.id));
  const sim = await WorldPhysicsSimulation.create({
    spawn: [C.spawn[0], C.spawn[1], C.spawn[2]],
    colliders: buildCourseStaticColliders(C).filter((c) => opts.withBridges || !bridgeIds.has(c.id)),
    platforms: mechanismPlatforms(FR_MECHANISM, log),
    sensors: buildCourseSensors(C),
    profile: 'precise',
  });
  let st: CharacterMotionState = sim.getState();
  let t = 100;
  let maxX = st.pos[0];
  let reached = false;
  for (let i = 0; i < opts.maxSteps; i += 1) {
    for (const ev of tracker.update(st.pos, t)) log.add(ev);
    // kleine Hüpfer wie beim Schalterpfad: von der Fahrstuhl-Fläche auf die Empore
    const jump = st.grounded && i % 45 === 0 && st.pos[0] > 80;
    st = sim.step({ moveX: 1, moveZ: 0, jumpHeld: jump, jumpPressed: jump }, FIXED_STEP, [], t).state;
    t += FIXED_STEP;
    maxX = Math.max(maxX, st.pos[0]);
    if (st.pos[1] < C.fallY + 1) {
      // sanfter Rücksprung gibt es nur im Spiel; im Test zählt: wer fällt, ist nicht weiter gekommen
      break;
    }
    if (st.pos[0] > opts.stopX && st.pos[1] > 4.5) {
      reached = true;
      break;
    }
  }
  sim.dispose();
  return { reached, maxX, log, t };
}

describe('Fluchtraum: Daten', () => {
  it('Kurs ist eingetragen, Beschreibung stimmt, Pflicht-Rätsel, Kenney-Teile vorhanden', () => {
    expect(GIPFEL_COURSES.fluchtraum).toBe(C);
    expect(getGipfelCourse('fluchtraum')).toBe(C);
    expect(validateMechanism(FR_MECHANISM)).toEqual([]);
    expect(courseFeatures(C).has('mechanism')).toBe(true);
    expect(C.riddlesRequired).toBe(true);
    expect(courseCheckpointOrder(C)).toEqual(['fr-cp-1', 'fr-cp-2', 'fr-cp-3', 'fr-cp-4']);
    expect(C.riddleGates).toHaveLength(3);
    for (const p of C.kenney!) expect(hasKenneyModel(p), `${p.kit}/${p.model}`).toBe(true);
    expect(C.blocks.every((b) => b.hidden)).toBe(true);
    const ids = [...C.blocks, ...C.bridges, ...C.checkpoints, ...C.stars, ...C.riddleGates, ...FR_MECHANISM.switches, ...FR_MECHANISM.movers].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Jedes Tor gehört zu genau einer Brücke.
    for (const g of C.riddleGates) expect(C.bridges.filter((b) => b.unlockKey === g.id && b.id === g.bridgeBlockId)).toHaveLength(1);
  });

  it('das Rätselhäkchen gilt nicht: die Tore stehen auch mit riddles=0 im Spiel', () => {
    const state = worldModule.setup(1, { course: 'fluchtraum', riddles: '0' }, 'x');
    expect(state.riddlesEnabled).toBe(true);
  });
});

describe('Fluchtraum: Strecke mit Rapier', () => {
  it('allein von Start bis Ziel: Brücken, Hebel, zwei Platten, Fahrstuhl, Knopf', async () => {
    const r = await run({ withBridges: true, maxSteps: 60 * 120, stopX: 114 });
    expect(r.reached).toBe(true);
    // Beide Platten und der Hebel wurden betreten.
    const ids = new Set(r.log.all().map((e) => e.switchId));
    for (const id of ['fr-hebel', 'fr-platte-a', 'fr-platte-b', 'fr-fahrstuhl', 'fr-knopf']) expect(ids.has(id)).toBe(true);
    expect(moverPositionAt(FR_MECHANISM, FR_MECHANISM.movers[0]!, r.log, r.t)[1]).toBeLessThan(0);
  }, 180_000);

  it('ohne gelöstes Rätsel kommt man nicht über die erste Grube', async () => {
    const r = await run({ withBridges: false, maxSteps: 60 * 25, stopX: 114 });
    expect(r.reached).toBe(false);
    expect(r.maxX).toBeLessThan(18);
  }, 60_000);
});
