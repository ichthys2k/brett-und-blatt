import { describe, expect, it } from 'vitest';
import { STREAM_FOG, STREAM_RADIUS, STREAM_RADIUS_MIN, STREAM_RADIUS_VR, createViewDistance, fogForRadius } from '../src/streaming';

function run(c: ReturnType<typeof createViewDistance>, fps: number, seconds: number): number[] {
  const out: number[] = [];
  for (let t = 0; t < seconds * fps; t += 1) {
    const r = c.frame(1 / fps);
    if (r !== null) out.push(r);
  }
  return out;
}

describe('dynamische Sichtweite', () => {
  it('Nebel bei Standardradius entspricht STREAM_FOG', () => {
    expect(fogForRadius(STREAM_RADIUS)).toEqual(STREAM_FOG);
  });
  it('wächst bei stabilen 60 fps schrittweise bis zur Obergrenze', () => {
    const c = createViewDistance(5);
    const steps = run(c, 60, 60);
    expect(steps).toEqual([4, 5]);
  });
  it('schrumpft bei schwacher Bildrate bis zur Untergrenze', () => {
    const c = createViewDistance();
    run(c, 30, 60);
    expect(c.radius).toBe(STREAM_RADIUS_MIN);
  });
  it('kurze Einbrüche und Ausreißer ändern nichts', () => {
    const c = createViewDistance(4);
    run(c, 60, 4);
    c.frame(2);
    expect(c.radius).toBe(STREAM_RADIUS);
  });
  it('hält zwischen 45 und 58 fps die Sicht', () => {
    const c = createViewDistance();
    expect(run(c, 52, 60)).toEqual([]);
  });
});

describe('Sichtweite in der Brille (#2111)', () => {
  it('deckelt sofort und wächst danach nicht über den Deckel', () => {
    const c = createViewDistance(5);
    expect(c.cap(STREAM_RADIUS_VR)).toBe(STREAM_RADIUS_VR);
    expect(c.radius).toBe(STREAM_RADIUS_VR);
    expect(run(c, 60, 60)).toEqual([]);
    expect(c.cap(STREAM_RADIUS_VR)).toBeNull();
  });
  it('wächst nach Aufheben des Deckels wieder', () => {
    const c = createViewDistance(5);
    c.cap(STREAM_RADIUS_VR);
    c.cap(null);
    expect(run(c, 60, 60)).toEqual([3, 4, 5]);
  });
});

describe('Nebel-Übergang', () => {
  it('zieht sich langsam zurück und erreicht das Ziel genau', async () => {
    const { easeFog, fogForRadius } = await import('../src/streaming');
    let f = fogForRadius(3);
    const target = fogForRadius(4);
    f = easeFog(f, target, 0.016);
    expect(f[1]).toBeGreaterThan(fogForRadius(3)[1]);
    expect(f[1]).toBeLessThan(target[1]);
    for (let i = 0; i < 600; i += 1) f = easeFog(f, target, 0.016);
    expect(f).toEqual(target);
  });
});
