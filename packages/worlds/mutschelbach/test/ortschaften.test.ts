import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { BAUFLAECHEN, ORTSCHAFTEN, inOrtschaft, ortschaft } from '../src/ortschaften';
import { HAEUSER_JE_ORT, hausFlaechen } from '../src/ortschaftenBau';
import { ankunftVon, naechsterOrt } from '../src/orte';
import { WASSER_Y, buildRelief } from '../src/relief';
import { buildWelt } from '../src/welt';

const relief = buildRelief();
const welt = buildWelt();

describe('Kleinstädte', () => {
  it('haben je etwa 15 Häuser, die sich nicht überschneiden und trocken stehen', () => {
    for (const o of ORTSCHAFTEN) {
      expect(HAEUSER_JE_ORT(o.id), o.id).toBe(15);
      const h = hausFlaechen(o.id);
      for (let i = 0; i < h.length; i += 1) {
        for (let j = i + 1; j < h.length; j += 1) {
          const [a, b] = [h[i]!, h[j]!];
          expect(a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0, `${o.id} ${i}/${j}`).toBe(false);
        }
        for (const [x, z] of [[h[i]!.x0, h[i]!.z0], [h[i]!.x1, h[i]!.z1], [h[i]!.x1, h[i]!.z0], [h[i]!.x0, h[i]!.z1]] as const) expect(relief.y(x, z), `${o.id} ${i}`).toBeCloseTo(0, 6);
      }
    }
  });

  it('halten die Bauflächen eben und frei (128 × 128 m)', () => {
    for (const [name, f] of Object.entries(BAUFLAECHEN)) {
      expect([f.x1 - f.x0, f.z1 - f.z0], name).toEqual([128, 128]);
      for (let x = f.x0; x <= f.x1; x += 4) for (let z = f.z0; z <= f.z1; z += 4) expect(relief.y(x, z), `${name} ${x}/${z}`).toBeCloseTo(0, 6);
      for (const t of welt.teile) {
        const [x, , z] = t.pos;
        expect(x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1, `${name}: ${t.model} ${x}/${z}`).toBe(false);
      }
    }
  });

  it('halten die Wege eben (Gütertrasse höchstens 5 %), bis auf die Brücke in Betzingen', () => {
    for (const o of ORTSCHAFTEN) {
      for (let i = o.ebenAb; i + 1 < o.weg.length; i += 1) {
        const [ax, az] = o.weg[i]!;
        const [bx, bz] = o.weg[i + 1]!;
        const lang = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t < lang; t += 2) {
          const [x, z] = [ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang];
          if (Math.abs(x + 362.5) < 22 && Math.abs(z + 105) < 4) continue;
          expect(relief.y(x, z), `${o.id} ${Math.round(x)}/${Math.round(z)}`).toBeCloseTo(0, 6);
        }
      }
    }
  });

  it('lassen sich vom Wegende bis zum Platz und zum Portal begehen', () => {
    const portale = { betzingen: 'pairs', pfullingen: 'whisper-wood', metzingen: 'color-and-shape' } as const;
    for (const o of ORTSCHAFTEN) {
      for (let i = 0; i + 1 < o.weg.length; i += 1) {
        const [ax, az] = o.weg[i]!;
        const [bx, bz] = o.weg[i + 1]!;
        const lang = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t < lang - 3; t += 1) {
          const [x, z] = [ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang];
          // Auf dem Platz steht der Brunnen in der Mitte.
          if (Math.hypot(x - o.x, z - o.z) < 3) continue;
          expect(welt.kollision.blockedAt(x, z, 0.4, 0.8), `${o.id} ${Math.round(x)}/${Math.round(z)}`).toBe(false);
        }
      }
      const a = ankunftVon(`portal-${portale[o.id]}`)!;
      expect(welt.kollision.blocked(a[0], a[1], 0.4), o.id).toBe(false);
      expect(naechsterOrt(a[0], a[1])?.id).toBe(`portal-${portale[o.id]}`);
    }
  });

  it('lassen keine Bäume in Orten wachsen und führen Wasser im Mühlkanal', () => {
    for (const t of welt.teile) if (t.from === 'wald') expect(inOrtschaft(t.pos[0], t.pos[2]), `${t.pos[0]}/${t.pos[2]}`).toBe(false);
    expect(relief.y(-372, -50)).toBeLessThan(WASSER_Y - 0.5);
    const rad = welt.teile.find((t) => t.from === 'betzingen-muehle' && t.model === 'watermill')!;
    expect(placementBox(rad).min[1]).toBeLessThan(WASSER_Y);
    expect(ortschaft('betzingen').name).toBe('Betzingen');
  });
});
