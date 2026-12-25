import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import { MechanismLog, SwitchTracker, mechanismPlatforms, moverPositionAt, validateMechanism } from '@brett-und-blatt/physik3d/mechanism';
import { describe, expect, it } from 'vitest';
import {
  GIPFEL_COURSES,
  SCHALTERPFAD,
  SP_MECHANISM,
  buildCourseSensors,
  buildCourseStaticColliders,
  courseCheckpointOrder,
  courseFeatures,
  isValidGipfelEvent,
  isValidGipfelSnapshot,
} from '../src/index';

/*
 * Schalterpfad (#2109): Daten der Level-Mechanik und die ganze Strecke mit der echten Rapier-Simulation. Die Uhr der
 * Plattformen ist die Schrittzeit; das Betreten der Schalter erzeugt Ereignisse wie in der Bühne (`SwitchTracker`).
 */

const C = SCHALTERPFAD;

describe('Schalterpfad: Daten', () => {
  it('Beschreibung stimmt, Kurs ist eingetragen und zeigt die Mechanik', () => {
    expect(validateMechanism(SP_MECHANISM)).toEqual([]);
    expect(GIPFEL_COURSES.schalterpfad).toBe(C);
    expect(courseFeatures(C).has('mechanism')).toBe(true);
    expect(courseCheckpointOrder(C)).toEqual(['sp-cp-1', 'sp-cp-2']);
    expect(buildCourseSensors(C).some((s) => s.kind === 'goal')).toBe(true);
    const ids = [...C.blocks, ...C.checkpoints, ...C.stars, ...SP_MECHANISM.switches, ...SP_MECHANISM.movers].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('Netzereignisse der Mechanik werden nur für diesen Kurs und bekannte Schalter angenommen', () => {
    const ev = { type: 'mech', courseId: 'schalterpfad', switchId: 'sp-hebel', t: 12.5, press: true, by: 'ich' };
    expect(isValidGipfelEvent(ev)).toBe(true);
    expect(isValidGipfelEvent({ ...ev, switchId: 'x' })).toBe(false);
    expect(isValidGipfelEvent({ ...ev, courseId: 'wiesenpfad' })).toBe(false);
    expect(isValidGipfelEvent({ ...ev, t: 'jetzt' })).toBe(false);
    const snap = { rev: 1, courseId: 'schalterpfad', collectedStars: [], unlockedGates: [], activeSwitches: [], finishes: [], mech: [{ switchId: 'sp-hebel', t: 1, press: true, by: 'a' }] };
    expect(isValidGipfelSnapshot(snap)).toBe(true);
    expect(isValidGipfelSnapshot({ ...snap, mech: [{ switchId: 'zz', t: 1, press: true, by: 'a' }] })).toBe(false);
    // Kurse ohne Mechanik schicken eine leere Liste mit: Nachzügler müssen den Stand trotzdem annehmen.
    expect(isValidGipfelSnapshot({ ...snap, courseId: 'muehlental', mech: [] })).toBe(true);
    expect(isValidGipfelSnapshot({ ...snap, courseId: 'muehlental' })).toBe(false);
    expect(isValidGipfelSnapshot({ ...snap, courseId: 'wiesenpfad' })).toBe(false);
  });
});

describe('Schalterpfad: Strecke mit Rapier', () => {
  it('Start bis Ziel allein nur mit Gehen und Springen: Hebel, Tür, Fahrstuhl, Knopf, Gitter', async () => {
    const log = new MechanismLog();
    const tracker = new SwitchTracker(SP_MECHANISM, 'ich');
    const sim = await WorldPhysicsSimulation.create({
      spawn: [C.spawn[0], C.spawn[1], C.spawn[2]],
      colliders: buildCourseStaticColliders(C),
      platforms: mechanismPlatforms(SP_MECHANISM, log),
      sensors: buildCourseSensors(C),
      profile: 'precise',
    });
    let st: CharacterMotionState = sim.getState();
    let t = 100; // beliebiger Uhrenstand
    let reached = false;
    let liftTopSeen = false;
    for (let i = 0; i < 60 * 70; i += 1) {
      for (const ev of tracker.update(st.pos, t)) log.add(ev);
      const x = st.pos[0];
      const jump = st.grounded && i % 45 === 0 && x > 25; // kleine Hüpfer auf der Hochfläche ändern nichts
      st = sim.step({ moveX: x < 66 ? 1 : 0, moveZ: 0, jumpHeld: jump, jumpPressed: jump }, FIXED_STEP, [], t).state;
      t += FIXED_STEP;
      if (st.pos[1] > 4.6 && x > 21 && x < 24) liftTopSeen = true;
      if (x > 63 && st.pos[1] > 4.5) {
        reached = true;
        break;
      }
    }
    sim.dispose();
    expect(liftTopSeen).toBe(true);
    expect(reached).toBe(true);
    // Der Hebel hält die erste Tür offen (Wechselschalter).
    expect(moverPositionAt(SP_MECHANISM, SP_MECHANISM.movers[0]!, log, t)[1]).toBeLessThan(0);
  }, 120_000);

  it('ohne Schalter bleiben Tür und Aufzug zu: man kommt nicht vorbei', async () => {
    const log = new MechanismLog();
    const sim = await WorldPhysicsSimulation.create({
      spawn: [C.spawn[0], C.spawn[1], C.spawn[2]],
      colliders: buildCourseStaticColliders(C),
      platforms: mechanismPlatforms(SP_MECHANISM, log),
      sensors: buildCourseSensors(C),
      profile: 'precise',
    });
    let st = sim.getState();
    let t = 0;
    // Ohne Spurfolger entstehen keine Schalter-Ereignisse: die Tür bleibt zu und die Figur steht an ihr.
    for (let i = 0; i < 60 * 12; i += 1) {
      st = sim.step({ moveX: 1, moveZ: 0, jumpHeld: false, jumpPressed: false }, FIXED_STEP, [], t).state;
      t += FIXED_STEP;
    }
    sim.dispose();
    expect(st.pos[0]).toBeGreaterThan(5);
    expect(st.pos[0]).toBeLessThan(6.2);
  }, 60_000);
});
