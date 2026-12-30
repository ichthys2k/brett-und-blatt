/* Großwerk selbst bauen (#2577, Z3): das Tor zur Probe. */
import { describe, expect, it } from 'vitest';
import { REMOVE, SPOTS, START, isFinished, place, type Build } from '../src/console/grosswerk/plan';

const set = (build: Build, ...ids: string[]): Build => ids.reduce((b, id) => {
  const result = place(b, id, SPOTS.find((s) => s.id === id)!.part);
  expect(result.kind, `${id}: ${result.text}`).toBe('set');
  return result.build;
}, build);

const stones = ['fund-l', 'fund-r', 'pfeiler-l1', 'pfeiler-l2', 'pfeiler-l3', 'pfeiler-r1', 'pfeiler-r2', 'pfeiler-r3'];
const arch = ['bogen-l1', 'bogen-l2', 'bogen-l3', 'bogen-r1', 'bogen-r2', 'bogen-r3'];

describe('Tor', () => {
  it('lässt sich von unten nach oben fertig bauen', () => {
    let build = set(START, ...stones, 'geruest', ...arch, 'schluss', 'mauer-l', 'mauer-r');
    expect(place(build, 'balken-l', 'balken').kind).toBe('no');
    const free = place(build, 'geruest', REMOVE);
    expect(free.kind).toBe('free');
    build = set(free.build, 'balken-l', 'balken-r', 'ziegel-l', 'ziegel-r');
    expect(isFinished(build)).toBe(true);
  });

  it('braucht das Gerüst, bis der Schlussstein sitzt', () => {
    const open = set(START, ...stones);
    expect(place(open, 'bogen-l1', 'bogen').kind).toBe('no');
    const some = set(open, 'geruest', 'bogen-l1', 'bogen-l2');
    const fallen = place(some, 'geruest', REMOVE);
    expect(fallen.kind).toBe('fall');
    expect([...fallen.build.done].sort()).toEqual([...stones].sort());
    expect(set(fallen.build, 'geruest', 'bogen-l1').done.has('bogen-l1')).toBe(true);
  });

  it('nimmt nur das passende Teil und nur auf etwas Festes', () => {
    expect(place(START, 'fund-l', 'quader').kind).toBe('no');
    expect(place(START, 'pfeiler-l1', 'quader').kind).toBe('no');
    expect(place(START, 'geruest', REMOVE).kind).toBe('no');
  });
});
