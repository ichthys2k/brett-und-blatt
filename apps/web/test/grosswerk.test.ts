/* Großwerk selbst bauen (#2577, Z3): die Abschnitte zur Probe. */
import { describe, expect, it } from 'vitest';
import { REMOVE, START, WORKS, currentStep, isFinished, place, type Build, type Work } from '../src/console/grosswerk/plan';
import { planFor } from '../src/console/grosswerk/projectWorks';

const [gate, lift, tower] = WORKS;

const set = (work: Work, build: Build, ...ids: string[]): Build => ids.reduce((b, id) => {
  const result = place(work, b, id, work.spots.find((s) => s.id === id)!.part);
  expect(result.kind, `${id}: ${result.text}`).toBe('set');
  return result.build;
}, build);

const stones = ['fund-l', 'fund-r', 'pfeiler-l1', 'pfeiler-l2', 'pfeiler-l3', 'pfeiler-r1', 'pfeiler-r2', 'pfeiler-r3'];
const arch = ['bogen-l1', 'bogen-l2', 'bogen-l3', 'bogen-r1', 'bogen-r2', 'bogen-r3'];

describe('Großwerke', () => {
  it('lassen sich alle Schritt für Schritt nach der Schrittliste fertig bauen', () => {
    for (const work of WORKS) {
      let build = START;
      work.steps.forEach((step, i) => {
        expect(currentStep(work, build), `${work.id}: ${step.label}`).toBe(i);
        if (step.spots.length === 0) {
          const free = place(work, build, work.temp!.spot, REMOVE);
          expect(free.kind).toBe('free');
          build = free.build;
        } else build = set(work, build, ...step.spots);
      });
      expect(isFinished(work, build), work.id).toBe(true);
      expect(currentStep(work, build)).toBe(work.steps.length);
    }
  });

  it('braucht das Gerüst, bis der Schlussstein sitzt', () => {
    const open = set(gate, START, ...stones);
    expect(place(gate, open, 'bogen-l1', 'bogen').kind).toBe('no');
    const some = set(gate, open, 'geruest', 'bogen-l1', 'bogen-l2');
    const fallen = place(gate, some, 'geruest', REMOVE);
    expect(fallen.kind).toBe('fall');
    expect([...fallen.build.done].sort()).toEqual([...stones].sort());
    expect(set(gate, fallen.build, 'geruest', 'bogen-l1').done.has('bogen-l1')).toBe(true);
  });

  it('sagt vor dem Dach, dass das Gerüst heraus muss', () => {
    const roofless = set(gate, START, ...stones, 'geruest', ...arch, 'schluss', 'mauer-l', 'mauer-r');
    expect(place(gate, roofless, 'balken-l', 'ziegel').text).toContain('Wegnehmen');
  });

  it('nimmt nur das passende Teil und nur auf etwas Festes', () => {
    expect(place(gate, START, 'fund-l', 'quader').kind).toBe('no');
    expect(place(gate, START, 'pfeiler-l1', 'quader').kind).toBe('no');
    expect(place(gate, START, 'geruest', REMOVE).kind).toBe('no');
    expect(place(lift, set(lift, START, 'platte', 'mast-1', 'mast-2', 'mast-3'), 'ausleger', 'ausleger').kind).toBe('no');
    const half = set(tower, START, 'sockel', 'wand-l1', 'wand-l2', 'wand-r1', 'wand-r2');
    expect(place(tower, half, 'wand-l3', 'quader').kind).toBe('no');
    expect(place(tower, set(tower, half, 'stange'), 'stange', REMOVE).kind).toBe('no');
  });
});

describe('Baupläne der Großprojekte', () => {
  it('gibt es erst, wenn der passende Abschnitt steht', () => {
    expect(planFor('wall', 2)).toBeNull();
    expect(planFor('wall', 3)?.id).toBe('tor');
    expect(planFor('church', 3)).toBeNull();
    expect(planFor('church', 4)?.id).toBe('turm');
    expect(planFor('lift', 4)?.id).toBe('aufzug');
    expect(planFor('castle', 5)).toBeNull();
  });
});
