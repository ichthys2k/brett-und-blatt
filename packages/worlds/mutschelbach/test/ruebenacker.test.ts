import { describe, expect, it } from 'vitest';
import { echazAuen } from '../src/auen';
import { bauSperren } from '../src/bausperren';
import { baueBiome } from '../src/biome';
import { BIOME } from '../src/biome/index';
import { TRACK_LENGTH } from '@brett-und-blatt/game-turnip-patch';
import { botZug, neuePartie, vorbei, ziehe } from '../src/ruebenacker/partie';
import { FUSS_R, HOEHE, MITTE, RUEBENACKER, TISCH, basisHoehe, feldXZ, huegelColliders, huegelNetz, huegelY, imAcker } from '../src/ruebenacker/huegel';
import { holeSpielWelt } from '../src/welt';

const welt = holeSpielWelt();

describe('Rübenhügel', () => {
  it('liegt auf freier Wiese und wird vom Bauschutz freigehalten', () => {
    const trifft = (b: { x0: number; z0: number; x1: number; z1: number }) => b.x0 < RUEBENACKER.x1 && b.x1 > RUEBENACKER.x0 && b.z0 < RUEBENACKER.z1 && b.z1 > RUEBENACKER.z0;
    expect(welt.teile.filter((t) => imAcker(t.pos[0], t.pos[2]))).toEqual([]);
    expect(welt.blocker.filter(trifft)).toEqual([]);
    // Bewuchs der Landschaften steckt nicht in `welt.teile`.
    const bewuchs = [...echazAuen(welt).teile, ...baueBiome(welt, BIOME).gross, ...baueBiome(welt, BIOME).klein];
    expect(bewuchs.filter((b) => imAcker(b.pos[0], b.pos[2]))).toEqual([]);
    for (const s of bauSperren().filter((r) => r.name !== 'Rübenhügel')) expect(trifft(s), s.name).toBe(false);
    expect(bauSperren().find((s) => s.name === 'Rübenhügel')?.ganz).toBe(true);
  });

  it('hat alle Felder auf dem Hang und den Tisch davor, alles in der Fläche', () => {
    for (let f = 1; f <= TRACK_LENGTH; f += 1) {
      const [x, z] = feldXZ(f);
      expect(Math.hypot(x - MITTE.x, z - MITTE.z), `Feld ${f}`).toBeLessThan(FUSS_R);
    }
    expect(imAcker(TISCH.x, TISCH.z, -1)).toBe(true);
    for (const w of [0, 0.5, 1, 1.5]) expect(imAcker(MITTE.x + Math.cos(w * Math.PI) * FUSS_R, MITTE.z + Math.sin(w * Math.PI) * FUSS_R)).toBe(true);
  });

  it('ist begehbar: flacher als 25 Grad, Netz passt zur Höhe', () => {
    const basis = basisHoehe(welt.relief.y);
    expect(huegelY(basis, MITTE.x, MITTE.z)).toBeCloseTo(basis + HOEHE);
    const { vertices, indices } = huegelNetz(basis);
    expect(indices.length % 3).toBe(0);
    for (let i = 0; i < vertices.length; i += 3) {
      const h = huegelY(basis, vertices[i]!, vertices[i + 2]!);
      if (h > -Infinity) expect(vertices[i + 1]).toBeCloseTo(h, 2);
    }
    for (let r = 0; r < FUSS_R - 1; r += 1) expect(huegelY(basis, MITTE.x + r, MITTE.z) - huegelY(basis, MITTE.x + r + 1, MITTE.z)).toBeLessThan(Math.tan((25 * Math.PI) / 180));
    expect(huegelColliders(welt.relief.y).map((c) => c.id)).toContain('ruebenhuegel');
  });

  it('spielt ganze Partien in beiden Spielarten zu Ende', () => {
    for (const variant of ['turn', 'mole'] as const)
      for (let n = 0; n < 5; n += 1) {
        let p = neuePartie({ plaetze: 3, menschen: 1, variant }, `${variant}-${n}`);
        let zug = 0;
        while (!vorbei(p) && zug < 600) p = ziehe(p, botZug(p, `${n}-${(zug += 1)}`));
        expect(vorbei(p), `${variant}-${n}`).toBe(true);
        expect(p.meldung).toMatch(/Rübe erreicht|unentschieden/);
      }
  });
});
