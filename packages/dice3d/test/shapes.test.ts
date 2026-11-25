import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bounce, layoutDice, poseAt, THROW_MS, type DieThrow } from '../src/motion';
import { buildDieShape, groupFaces, percentDice, restHeight, restingQuaternion, SHAPED_SIDES, type DieFaces } from '../src/shapes';

const UP = new Vector3(0, 1, 0);
const AWAY = new Vector3(0, 0, -1);

/** Beschriftung, die nach der Drehung am höchsten liegt (für den W4: die Zahlen an der oberen Ecke). */
function topLabels(sides: number, faces: DieFaces, q: Quaternion) {
  const shape = buildDieShape(sides, faces);
  const placed = shape.labels.map((l) => ({ text: l.text, pos: l.position.clone().applyQuaternion(q), normal: l.normal.clone().applyQuaternion(q), up: l.up.clone().applyQuaternion(q) }));
  return placed;
}

describe('Würfelformen (#811)', () => {
  it('hat die richtige Zahl an Seiten', () => {
    expect(groupFaces(buildDieShape(4).geometry)).toHaveLength(4);
    expect(groupFaces(buildDieShape(6).geometry)).toHaveLength(6);
    expect(groupFaces(buildDieShape(8).geometry)).toHaveLength(8);
    expect(groupFaces(buildDieShape(10).geometry)).toHaveLength(10);
    expect(groupFaces(buildDieShape(12).geometry)).toHaveLength(12);
    expect(groupFaces(buildDieShape(20).geometry)).toHaveLength(20);
  });

  it('der W10 ist ein echtes Trapezoeder (Drachenvierecke sind eben)', () => {
    const faces = groupFaces(buildDieShape(10).geometry);
    for (const f of faces) expect(f.vertices).toHaveLength(4);
  });

  it('jeder Wert kommt vor, Gegenseiten ergeben n + 1', () => {
    for (const sides of [6, 8, 10, 12, 20]) {
      const shape = buildDieShape(sides);
      const values = Object.keys(shape.targets).map(Number).sort((a, b) => a - b);
      expect(values).toEqual(Array.from({ length: sides }, (_, i) => i + 1));
      for (const [v, ts] of Object.entries(shape.targets)) {
        const opposite = shape.targets[sides + 1 - Number(v)]![0]!.dir;
        expect(ts[0]!.dir.clone().add(opposite).length(), `W${sides} ${v}`).toBeLessThan(1e-3);
      }
    }
  });

  for (const sides of SHAPED_SIDES) {
    it(`W${sides}: nach dem Wurf liegt genau der geworfene Wert oben und steht aufrecht`, () => {
      const shape = buildDieShape(sides);
      for (let value = 1; value <= sides; value++) {
        for (const pick of [0, 1]) {
          const q = restingQuaternion(shape, value, 0, pick);
          const labels = topLabels(sides, 'standard', q);
          if (sides === 4) {
            // Die Zahl an der oberen Ecke: alle drei Beschriftungen nahe der Spitze zeigen den Wert.
            const top = [...labels].sort((a, b) => b.pos.y - a.pos.y).slice(0, 3);
            expect(top.map((l) => l.text)).toEqual([String(value), String(value), String(value)]);
          } else {
            const top = labels.reduce((a, b) => (b.normal.dot(UP) > a.normal.dot(UP) ? b : a));
            expect(top.normal.dot(UP)).toBeGreaterThan(0.999);
            expect(top.text.replace('.', '')).toBe(sides === 3 ? String(value) : String(value));
            // Aufrecht: Oberkante der Zahl zeigt vom Betrachter weg.
            expect(top.up.dot(AWAY), `W${sides} ${value}`).toBeGreaterThan(0.99);
          }
          // Der Würfel liegt auf dem Tisch auf (Ruhehöhe positiv, kleiner als der Kugelradius).
          const rest = restHeight(shape, q);
          expect(rest).toBeGreaterThan(0.05);
          expect(rest).toBeLessThanOrEqual(shape.radius + 1e-6);
        }
      }
    });
  }

  it('W3 nutzt einen Würfel mit 1–3 doppelt', () => {
    const shape = buildDieShape(3);
    expect(shape.labels.map((l) => l.text).sort()).toEqual(['1', '1', '2', '2', '3', '3']);
    expect(shape.targets[2]).toHaveLength(2);
  });

  it('Prozentwürfel: Zehner 00–90 und Einer 0–9 liegen richtig oben', () => {
    for (const value of [1, 7, 10, 42, 57, 99, 100]) {
      const { tens, ones } = percentDice(value);
      const tq = restingQuaternion(buildDieShape(10, 'percent-tens'), tens);
      const oq = restingQuaternion(buildDieShape(10, 'percent-ones'), ones);
      const up = (faces: DieFaces, q: Quaternion) => topLabels(10, faces, q).reduce((a, b) => (b.normal.dot(UP) > a.normal.dot(UP) ? b : a)).text;
      const t = up('percent-tens', tq);
      const o = up('percent-ones', oq);
      const shown = Number(t) + Number(o);
      expect(shown === 0 ? 100 : shown, String(value)).toBe(value);
    }
  });

  it('ungewöhnliche Seitenzahlen werden eine Kugel mit wechselnder Zahl', () => {
    const shape = buildDieShape(7);
    expect(shape.labels).toHaveLength(1);
    expect(shape.labels[0]!.dynamic).toBe(true);
    expect(Object.keys(shape.targets)).toHaveLength(7);
  });
});

describe('Wurfbewegung (#811)', () => {
  const shape = buildDieShape(20);
  const finalQ = restingQuaternion(shape, 17, 0.2);
  const th: DieThrow = {
    from: new Vector3(-6, 0, 4),
    to: new Vector3(1, 0, 0.5),
    restY: restHeight(shape, finalQ),
    radius: shape.radius,
    finalQ,
    spinAxis: new Vector3(1, 0.3, 0.2).normalize(),
    spinTurns: 3,
    delayMs: 80,
    durationMs: THROW_MS,
  };

  it('endet genau in der Ruhelage', () => {
    const end = poseAt(th, th.delayMs + th.durationMs + 50);
    expect(end.position.distanceTo(new Vector3(1, th.restY, 0.5))).toBeLessThan(1e-6);
    expect(Math.abs(end.quaternion.dot(finalQ))).toBeGreaterThan(1 - 1e-9);
  });

  it('beginnt oben am Rand und versinkt nie im Tisch', () => {
    const start = poseAt(th, 0);
    expect(start.position.x).toBeCloseTo(-6);
    expect(start.position.y).toBeGreaterThan(2);
    for (let ms = 0; ms <= th.delayMs + th.durationMs; ms += 20) expect(poseAt(th, ms).position.y).toBeGreaterThanOrEqual(th.restY - 1e-6);
  });

  it('springt zweimal auf', () => {
    expect(bounce(0)).toBe(1);
    expect(bounce(0.42)).toBeCloseTo(0);
    expect(bounce(0.56)).toBeCloseTo(0.32);
    expect(bounce(0.95)).toBe(0);
  });

  it('verteilt Würfel ohne Überlappung', () => {
    for (const n of [1, 2, 5, 10, 31]) {
      const { spots } = layoutDice(n, 1.6, Math.random);
      expect(spots).toHaveLength(n);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(spots[i]!.distanceTo(spots[j]!)).toBeGreaterThan(1.6);
    }
  });
});
