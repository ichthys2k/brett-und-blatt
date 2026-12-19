import { describe, expect, it } from 'vitest';
import { GIPFEL_COURSES } from '../src/courses';
import { applyGipfelEvent, createGipfelSharedProgress, gipfelTeleportTargets } from '../src/net';

describe('Sprungziele der Strecke (#1940)', () => {
  it('meldet Start und alle Checkpoints', () => {
    for (const course of Object.values(GIPFEL_COURSES)) {
      const list = gipfelTeleportTargets(course);
      expect(list.length).toBe(course.checkpoints.length + 1);
      expect(list[0]).toEqual([...course.spawn]);
    }
  });

  it('Gäste ignorieren das Ereignis, der Spielstand bleibt', () => {
    const p = createGipfelSharedProgress('wiesenpfad');
    const vorher = JSON.stringify(p);
    expect(applyGipfelEvent(p, { type: 'checkpoints', courseId: 'wiesenpfad', list: [[0, 0, 0]], by: 'x' })).toBe(false);
    expect(JSON.stringify(p)).toBe(vorher);
  });
});
