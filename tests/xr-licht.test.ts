/**
 * VR-Taverne T1 (#908): Lichtatlas (gebackenes Licht). Die Zuordnung Raum → Atlas muss eindeutig
 * und überschneidungsfrei sein, und der gebackene Atlas muss zum heutigen Raumplan passen
 * (sonst: `node scripts/xr/licht-backen.mjs`).
 */
import { describe, expect, it } from 'vitest';
import { ATLAS, lightmapUV, regionOf, type Region } from '../apps/xr/src/lightmap';
import { ROOM, type Vec3 } from '../apps/xr/src/world';
import licht from '../apps/xr/src/licht.json';

interface Node {
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
  statSync(path: string): { size: number };
  mkdtempSync(prefix: string): string;
  rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
const proc = (globalThis as unknown as { process: { getBuiltinModule(name: string): unknown } }).process;
const fs = proc.getBuiltinModule('node:fs') as Node;
const { execFileSync } = proc.getBuiltinModule('node:child_process') as { execFileSync(cmd: string, args: string[]): Uint8Array };
const { createHash } = proc.getBuiltinModule('node:crypto') as { createHash(alg: string): { update(d: Uint8Array): { digest(enc: 'hex'): string } } };
const { tmpdir } = proc.getBuiltinModule('node:os') as { tmpdir(): string };

const inside = (uv: [number, number], r: Region) => {
  const a = ATLAS[r];
  return uv[0] > a.u && uv[0] < a.u + a.w && uv[1] > a.v && uv[1] < a.v + a.h;
};

describe('Lichtatlas der Taverne (T1)', () => {
  it('Bereiche liegen im Bild und überschneiden sich nicht', () => {
    const list = Object.values(ATLAS);
    for (const a of list) {
      expect(a.u >= 0 && a.v >= 0 && a.u + a.w <= 1 && a.v + a.h <= 1).toBe(true);
    }
    for (let i = 0; i < list.length; i += 1)
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i]!;
        const b = list[j]!;
        const apart = a.u + a.w <= b.u || b.u + b.w <= a.u || a.v + a.h <= b.v || b.v + b.h <= a.v;
        expect(apart).toBe(true);
      }
  });

  it('Boden, Decke und Wände landen in ihrem Bereich, auch in den Ecken', () => {
    const { halfX, halfZ, height } = ROOM;
    const cases: [Vec3, Vec3, Region][] = [
      [[0, 0, 0], [0, 1, 0], 'boden'],
      [[-halfX, 0, -halfZ], [0, 1, 0], 'boden'],
      [[1, height, 1], [0, -1, 0], 'decke'],
      [[-halfX, 1, -halfZ], [0, 0, 1], 'hinten'],
      [[-halfX, 1, -halfZ], [1, 0, 0], 'links'],
      [[halfX, 2, halfZ], [0, 0, -1], 'vorn'],
      [[halfX, 2, halfZ], [-1, 0, 0], 'rechts'],
      // Deckenbalken mitten im Raum (Seitenfläche): zur Decke
      [[0, height - 0.1, -0.9], [0, 0, 1], 'decke'],
      // Leiste an der hinteren Wand (Oberseite): zur Wand
      [[1, 1.03, -halfZ + 0.04], [0, 1, 0], 'hinten'],
    ];
    for (const [p, n, r] of cases) {
      expect(regionOf(p, n), `${p} ${n}`).toBe(r);
      expect(inside(lightmapUV(p, n), r), `${p} ${n}`).toBe(true);
    }
  });

  it('gleiche Lage, gleicher Punkt im Atlas; verschiedene Lagen verschieden', () => {
    const a = lightmapUV([1, 0, 1], [0, 1, 0]);
    expect(lightmapUV([1, 0, 1], [0, 1, 0])).toEqual(a);
    expect(lightmapUV([2, 0, 1], [0, 1, 0])).not.toEqual(a);
  });

  it('der Atlas ist gebacken, klein und passt zum heutigen Raumplan', () => {
    const file = 'apps/xr/public/licht/taverne.webp';
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.statSync(file).size).toBeLessThan(1024 * 1024);
    expect(licht.faktor).toBeGreaterThan(0);
    const dir = fs.mkdtempSync(`${tmpdir()}/bub-licht-test-`);
    try {
      execFileSync('node', ['scripts/xr/lichtszene.mjs', `${dir}/szene.json`]);
      const hash = createHash('sha256').update(fs.readFileSync(`${dir}/szene.json`)).digest('hex').slice(0, 16);
      expect(hash, 'Raumplan geändert: node scripts/xr/licht-backen.mjs').toBe(licht.szene);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
