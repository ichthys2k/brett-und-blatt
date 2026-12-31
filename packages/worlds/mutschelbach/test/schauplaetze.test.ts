import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHARED_MINES } from '../src/abbauberge';
import { flussDistance } from '../src/geo/heimat';
import { WASSER_Y, buildRelief } from '../src/geo/hoehe';
import { begrenze } from '../src/geo/ferne';
import { TRASSEN, TRASSE_STREIFEN, ZAHNSTANGE } from '../src/geo/trassen';
import { BRUECKEN } from '../src/geo/bruecken';
import { linienAbstand } from '../src/linie';
import { ORTE } from '../src/orte';
import { SCHAUPLAETZE, aufSchauplatz, schauplatzSperren, type Schauplatz } from '../src/schauplaetze';
import { VORKOMMEN, vorkommenRadius } from '../src/vorkommen';

/** Angelegt, aber nicht angeboten: ohne Schauplatz. */
const OHNE = ['record-year', 'tinker-workshop'];

/** Raster über das Quadrat samt Rand, höchstens 2 m weit. */
function punkte({ x, z, halb }: Schauplatz): [number, number][] {
  const n = Math.ceil(halb);
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i += 1) for (let j = 0; j <= n; j += 1) out.push([x - halb + (2 * halb * i) / n, z - halb + (2 * halb * j) / n]);
  return out;
}

const schneidet = (p: Schauplatz, x0: number, z0: number, x1: number, z1: number): boolean => x0 < p.x + p.halb && x1 > p.x - p.halb && z0 < p.z + p.halb && z1 > p.z - p.halb;

describe('Spiel-Schauplätze', () => {
  it('haben eindeutige Kennungen', () => {
    expect(new Set(SCHAUPLAETZE.map((p) => p.id)).size).toBe(SCHAUPLAETZE.length);
  });

  it('verteilen jedes angebotene Spiel genau einmal', () => {
    const angeboten = readdirSync(new URL('../../../games', import.meta.url)).filter((id) => !OHNE.includes(id));
    expect(SCHAUPLAETZE.flatMap((p) => p.spiele).sort()).toEqual(angeboten.sort());
  });

  it('enthalten jedes Ortsportal mit seinem Spiel', () => {
    for (const o of ORTE) {
      if (o.art !== 'portal' || o.gruppe !== 'ortschaft' || o.ziel.startsWith('figurenzauber')) continue;
      const p = SCHAUPLAETZE.find((q) => q.spiele.includes(o.ziel))!;
      expect(Math.max(Math.abs(o.x - p.x), Math.abs(o.z - p.z)), o.name).toBeLessThan(p.halb);
    }
  });

  it('liegen auf begehbarem, trockenem Land', () => {
    const relief = buildRelief();
    for (const p of SCHAUPLAETZE) {
      for (const [x, z] of punkte(p)) {
        expect(begrenze(x, z), `${p.name} (${x}, ${z})`).toEqual([x, z]);
        expect(relief.y(x, z), `${p.name} (${x}, ${z})`).toBeGreaterThan(WASSER_Y + 0.25);
      }
    }
  });

  it('meiden Flüsse, Brücken, Bahntrassen, Lager und Abbauberge', () => {
    const linien = [...TRASSEN.map((t) => t.punkte), ZAHNSTANGE];
    for (const p of SCHAUPLAETZE) {
      for (const [x, z] of punkte(p)) {
        expect(flussDistance(x, z), p.name).toBeGreaterThanOrEqual(8);
        for (const l of linien) expect(linienAbstand(x, z, l), p.name).toBeGreaterThanOrEqual(TRASSE_STREIFEN / 2);
        for (const v of VORKOMMEN) expect(Math.hypot(x - v.x, z - v.z), `${p.name}: ${v.id}`).toBeGreaterThan(vorkommenRadius(v) * 1.16);
      }
      for (const b of BRUECKEN) expect(schneidet(p, b.x - 12, b.z - 12, b.x + 12, b.z + 12), `${p.name}: ${b.id}`).toBe(false);
      for (const m of SHARED_MINES) {
        const xs = m.outline.map(([x]) => x);
        const zs = m.outline.map(([, z]) => z);
        expect(schneidet(p, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)), `${p.name}: ${m.name}`).toBe(false);
      }
    }
  });

  it('überlappen sich nicht', () => {
    SCHAUPLAETZE.forEach((p, i) => {
      for (const q of SCHAUPLAETZE.slice(i + 1)) expect(schneidet(p, q.x - q.halb, q.z - q.halb, q.x + q.halb, q.z + q.halb), `${p.name} / ${q.name}`).toBe(false);
    });
  });

  it('melden ihre Flächen als Sperren', () => {
    expect(schauplatzSperren()).toHaveLength(SCHAUPLAETZE.length);
    for (const p of SCHAUPLAETZE) expect(aufSchauplatz(p.x, p.z), p.name).toBe(true);
    expect(aufSchauplatz(0, 200)).toBe(false);
  });
});
