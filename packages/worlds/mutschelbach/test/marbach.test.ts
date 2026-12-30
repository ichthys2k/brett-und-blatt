import { describe, expect, it } from 'vitest';
import { BAUSPERREN_LISTE } from '../src/bausperren';
import { kantenAbstand } from '../src/geo/trauf';
import { Kollision } from '../src/kollision';
import { BAEUME, GESTUET, GESTUET_ANKUNFT, HAEUSER, HERDE, marbachBlocker, STALLMEISTERIN, ZAEUNE } from '../src/pferd/marbach';
import { VORKOMMEN } from '../src/vorkommen';
import { buildRelief } from '../src/relief';

const relief = buildRelief();
const punkte = [
  ...HAEUSER.flatMap((h) => [-0.5, 0.5].flatMap((i) => [-0.5, 0.5].map((j) => [h.x + i * h.w, h.z + j * h.d] as const))),
  ...ZAEUNE.flatMap((s) => [s.von, s.bis]),
  ...BAEUME,
];

describe('Gestüt Marbach', () => {
  it('steht auf ebenem Gelände der Albhochfläche, fern von Lagern und anderen Orten', () => {
    const hoehen = punkte.map(([x, z]) => relief.y(x, z));
    expect(Math.max(...hoehen) - Math.min(...hoehen)).toBeLessThan(6);
    for (const [x, z] of punkte) {
      expect(kantenAbstand(x, z)).toBeGreaterThan(20);
      expect(VORKOMMEN.every((v) => Math.hypot(v.x - x, v.z - z) > 40)).toBe(true);
      expect(BAUSPERREN_LISTE.every(([, bx, bz]) => Math.hypot(bx - x, bz - z) > 40)).toBe(true);
    }
  });

  it('lässt Pferd, Stallmeisterin, Ankunft und Weidepferde frei', () => {
    const k = new Kollision(marbachBlocker(relief.y));
    for (const [x, z] of [GESTUET, [GESTUET[0], GESTUET[1] + 4], STALLMEISTERIN, GESTUET_ANKUNFT, ...HERDE.map((p) => [p.x, p.z])] as [number, number][]) {
      expect(k.blockedAt(x, z, 0.35, relief.y(x, z) + 0.35), `${x}/${z}`).toBe(false);
    }
  });

  it('ist zu Fuß von der Ankunft bis zum Pferd offen', () => {
    const k = new Kollision(marbachBlocker(relief.y));
    let [x, z]: [number, number] = [...GESTUET_ANKUNFT];
    for (const [zx, zz] of [[GESTUET_ANKUNFT[0], GESTUET_ANKUNFT[1] + 14], GESTUET] as const) {
      for (let i = 0; i < 400 && Math.hypot(zx - x, zz - z) > 0.5; i += 1) {
        const d = Math.hypot(zx - x, zz - z);
        [x, z] = k.move(x, z, ((zx - x) / d) * 0.25, ((zz - z) / d) * 0.25, 0.35);
      }
    }
    expect(Math.hypot(GESTUET[0] - x, GESTUET[1] - z)).toBeLessThan(1);
  });
});
