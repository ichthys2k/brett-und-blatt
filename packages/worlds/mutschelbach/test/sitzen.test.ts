import { describe, expect, it } from 'vitest';
import { freierSitz, sitzplaetze } from '../src/sitzen';
import type { WeltTeil } from '../src/spec';
import { buildWelt } from '../src/welt';

const bank = (x: number, rotY: 0 | 90): WeltTeil => ({ kit: 'fantasy-town-kit', model: 'stall-bench', pos: [x, 0, 0], rotY, scale: 2, from: 'test', solid: false });

describe('Sitzen auf den Bänken', () => {
  it('hat zwei Plätze entlang der Längsachse und folgt der Drehung', () => {
    const [a, b] = sitzplaetze([bank(0, 0)]);
    expect([a!.x, b!.x]).toEqual([0, 0]);
    expect(b!.z - a!.z).toBeCloseTo(0.96);
    const [c, d] = sitzplaetze([bank(0, 90)]);
    expect(d!.x - c!.x).toBeCloseTo(0.96);
  });

  it('blickt zur Seite, von der man kommt, und weicht besetzten Plätzen aus', () => {
    const plaetze = sitzplaetze([bank(0, 0)]);
    const rechts = freierSitz(plaetze, 1, 0.4)!;
    const links = freierSitz(plaetze, -1, 0.4)!;
    expect(Math.sin(rechts.yaw)).toBeGreaterThan(0.9);
    expect(Math.sin(links.yaw)).toBeLessThan(-0.9);
    expect(freierSitz(plaetze, 1, 0.4, [[rechts.x, rechts.z]])!.z).not.toBeCloseTo(rechts.z);
    expect(freierSitz(plaetze, 5, 5)).toBeNull();
  });

  it('findet die Bänke der Stadt', () => {
    expect(sitzplaetze(buildWelt().teile).length).toBeGreaterThan(20);
  });
});
