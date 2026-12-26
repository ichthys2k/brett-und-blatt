import { hasKenneyModel, kenneyModelBox, kenneyScale } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { gesperrt } from '../src/biome';
import { fernOrte } from '../src/fernKacheln';
import { felsTeil } from '../src/felsen/ersatz';
import { felsNetz, type FelsForm } from '../src/felsen/form';
import { FELSKRANZ, MASSIVE } from '../src/felsen/landmarken';
import { buildWelt } from '../src/welt';

const welt = buildWelt();

describe('Felsen der Lobbywelt', () => {
  it('füllen genau den Einheitskasten mit wenigen Dreiecken', () => {
    for (const form of ['kiesel', 'brocken', 'turm', 'block'] as FelsForm[]) {
      for (let stufe = 0; stufe < 4; stufe += 1) {
        const n = felsNetz({ form, stufe, farbe: [200, 190, 170], moos: 0.5, variante: stufe });
        expect(n.positions.length / 9).toBeLessThanOrEqual(320);
        const achse = (k: number) => [...n.positions].filter((_, i) => i % 3 === k);
        for (const [k, min] of [[0, -0.5], [1, 0], [2, -0.5]] as const) {
          expect(Math.min(...achse(k))).toBeCloseTo(min, 5);
          expect(Math.max(...achse(k))).toBeCloseTo(min + 1, 5);
        }
        expect([...n.normals, ...n.colors].every(Number.isFinite)).toBe(true);
      }
    }
  });

  it('ersetzen nur das Aussehen: gleicher Kasten, Gebautes und anderes bleibt', () => {
    const alt = { id: 'a', from: 'biom', kit: 'nature-kit', model: 'rock_tallA', pos: [3, 2, 1] as const, scale: 6 };
    const neu = felsTeil(alt);
    expect(neu.kit).toBe('felsen');
    const box = kenneyModelBox(alt);
    const s = kenneyScale(neu);
    expect(s[1]).toBeCloseTo((box.max[1] - box.min[1]) * 6);
    expect(neu.pos[1]).toBeCloseTo(2 + box.min[1] * 6);
    const gesetzt = { ...alt, from: 'bau' };
    expect(felsTeil(gesetzt)).toBe(gesetzt);
    const baum = { ...alt, model: 'tree_oak' };
    expect(felsTeil(baum)).toBe(baum);
  });

  it('stellen den Felskranz am Albtrauf ganz auf', () => {
    const teile = fernOrte(welt).gross;
    for (const ort of FELSKRANZ) expect(teile.filter((t) => t.id.startsWith(`biom-albweg-${ort.id}-`)).length, ort.id).toBe(ort.teile.length);
  });

  it('stellen die Massive ganz auf, abseits der Wege', () => {
    const teile = fernOrte(welt).gross;
    for (const ort of MASSIVE) {
      expect(teile.filter((t) => t.id.startsWith(`biom-albweg-${ort.id}-`)).length, ort.id).toBe(ort.teile.length);
      expect(gesperrt(ort.teile[0]!.x, ort.teile[0]!.z), ort.id).toBe(false);
    }
  });

  it('weichen allem, was jemand in ihren Umriss gebaut hat, auch neben der Fläche', () => {
    // Ein Weg ohne Kollision vor dem Fuß des ersten Pfeilers, außerhalb der Ortsfläche.
    const ort = FELSKRANZ[1]!;
    const fuss = ort.teile[2]!;
    expect(fuss.z).toBeLessThan(ort.flaeche[1]);
    const bau = { id: 'n1', kit: 'nature-kit', model: 'fence_simple', pos: [fuss.x, welt.relief.y(fuss.x, fuss.z), fuss.z] as [number, number, number], scale: 1, from: 'bau' };
    const teile = fernOrte({ ...welt, teile: [...welt.teile, bau] }).gross;
    expect(teile.some((t) => t.id.startsWith(`biom-albweg-${ort.id}-`))).toBe(false);
    expect(teile.some((t) => t.id.startsWith(`biom-albweg-${FELSKRANZ[5]!.id}-`))).toBe(true);
  });
});
