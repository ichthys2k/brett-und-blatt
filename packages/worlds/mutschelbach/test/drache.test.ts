import { describe, expect, it } from 'vitest';
import { LADUNGEN, neuerDrache, RUHIG, schritt, TEMPO_MAX, type Drache, type Lenkung, type Umgebung } from '../src/drache/flug';

const FLACH: Umgebung = { unter: () => 0, boden: () => 0, frei: () => true, hang: () => 0, grenze: 3000 };
const flieg = (d: Drache, sek: number, l: Partial<Lenkung> = {}, u: Umgebung = FLACH) => {
  const aus: string[] = [];
  for (let i = 0; i < sek * 60; i += 1) aus.push(...schritt(d, { ...RUHIG, ...(i === 0 ? l : { ...l, aufwind: false, schwung: false, wirbel: false, bremsen: false }) }, u, 1 / 60));
  return aus;
};

describe('Drachenflug', () => {
  it('fliegt und läuft im Süden bis zur Südgrenze (Bodensee), nicht nur bis 2980', () => {
    const u: Umgebung = { ...FLACH, grenze: 2980, sued: 3480 };
    const luft = neuerDrache(0, 100, 2950, 0, true);
    luft.tempo = 45;
    flieg(luft, 5, {}, u);
    expect(luft.z).toBeGreaterThan(3100);
    const boden = neuerDrache(0, 0, 2970, 0);
    flieg(boden, 20, { vor: 1 }, u);
    expect(boden.z).toBeGreaterThan(3000);
    expect(boden.z).toBeLessThanOrEqual(3480);
  });

  it('hebt mit Aufwind ab', () => {
    const d = neuerDrache(0, 0, 0, 0);
    expect(flieg(d, 1, { aufwind: true })).toContain('abgehoben');
    expect(d.luft).toBe(true);
    expect(d.y).toBeGreaterThan(8);
  });

  it('gewinnt im Sturzflug Tempo und tauscht es beim Steigen gegen Höhe', () => {
    const d = neuerDrache(0, 250, 0, 0, true);
    d.zielNeigung = d.neigung = -0.8;
    flieg(d, 4);
    expect(d.tempo).toBeGreaterThan(50);
    expect(d.tempo).toBeLessThanOrEqual(TEMPO_MAX);
    const [y, tempo] = [d.y, d.tempo];
    d.zielNeigung = 0.6;
    flieg(d, 3);
    expect(d.y).toBeGreaterThan(y + 30);
    expect(d.tempo).toBeLessThan(tempo - 20);
  });

  it('gleitet waagerecht weit, verliert dabei nur langsam Tempo und Höhe', () => {
    const d = neuerDrache(0, 100, 0, 0, true);
    d.tempo = 45;
    flieg(d, 8);
    expect(d.z).toBeGreaterThan(230);
    expect(d.tempo).toBeGreaterThan(24);
    expect(d.y).toBeGreaterThan(90);
    expect(d.y).toBeLessThan(100);
  });

  it('verbraucht Kraft und lädt sie im Himmelsrausch schneller nach', () => {
    const d = neuerDrache(0, 200, 0, 0, true);
    for (let i = 0; i < LADUNGEN; i += 1) expect(schritt(d, { ...RUHIG, schwung: true }, FLACH, 1 / 60)).toContain('schwung');
    expect(schritt(d, { ...RUHIG, schwung: true }, FLACH, 1 / 60)).toContain('leer');
    expect(d.tempo).toBeGreaterThan(55);
    flieg(d, 4.5);
    expect(d.kraft).toBe(1);
  });

  it('setzt aus jedem Sinkflug auf, auch schnell und steil, ohne abzuprallen', () => {
    for (const [tempo, neigung] of [[18, -0.3], [34, -0.1], [50, -0.3], [65, -1.2]] as const) {
      const d = neuerDrache(0, 8, 0, 0, true);
      d.tempo = tempo;
      d.zielNeigung = d.neigung = neigung;
      const aus = flieg(d, 6);
      expect(aus, `Tempo ${tempo}, Neigung ${neigung}`).toContain('gelandet');
      expect(aus).not.toContain('rempler');
      expect([d.luft, d.y]).toEqual([false, 0]);
    }
  });

  it('streift im Himmelsrausch flach darüber hinweg', () => {
    const d = neuerDrache(0, 0.7, 0, 0, true);
    d.tempo = 60;
    flieg(d, 1);
    expect(d.luft).toBe(true);
  });

  it('weicht beim Aufsetzen auf den freien Fleck daneben aus', () => {
    const pfosten: Umgebung = { ...FLACH, frei: (x) => Math.abs(x) > 1.5 };
    const d = neuerDrache(0, 4, 0, 0, true);
    d.zielNeigung = d.neigung = -0.5;
    expect(flieg(d, 3, {}, pfosten)).toContain('gelandet');
    expect(Math.abs(d.x)).toBeGreaterThan(1.5);
  });

  it('wird über einer Wand hochgedrückt und bleibt in der Welt', () => {
    const wand: Umgebung = { ...FLACH, unter: (_, z) => (z > 20 ? 30 : 0), grenze: 100 };
    const d = neuerDrache(0, 10, 0, 0, true);
    d.tempo = 40;
    expect(flieg(d, 1, {}, wand)).toContain('rempler');
    expect(d.y).toBeGreaterThan(29);
    flieg(d, 12, {}, wand);
    expect(Math.abs(d.z)).toBeLessThanOrEqual(100);
    expect(Math.abs(d.x)).toBeLessThanOrEqual(100);
  });

  it('hebt auch vom höchsten Gipfel und bergauf sicher ab', () => {
    const gipfel: Umgebung = { ...FLACH, unter: () => 430, boden: () => 430 };
    const d = neuerDrache(0, 430, 0, 0);
    expect(flieg(d, 3, { aufwind: true }, gipfel)).not.toContain('gelandet');
    expect(d.luft).toBe(true);
    expect(d.y).toBeGreaterThan(435);
    const hangBoden = (_: number, z: number) => Math.max(0, z);
    const hang: Umgebung = { ...FLACH, unter: hangBoden, boden: hangBoden, hang: () => 1 };
    const e = neuerDrache(0, 0, 0, 0);
    expect(flieg(e, 4, { aufwind: true }, hang)).not.toContain('gelandet');
    expect(e.luft).toBe(true);
    expect(e.y - hang.boden(e.x, e.z)).toBeGreaterThan(8);
  });

  it('läuft keine steilen Berge hinauf, auch nicht schräg, aber sanfte', () => {
    const berg = (steigung: number): Umgebung => ({ ...FLACH, unter: (_, z) => Math.max(0, z) * steigung, boden: (_, z) => Math.max(0, z) * steigung, hang: () => steigung });
    for (const seite of [0, 0.9]) {
      const steil = neuerDrache(0, 0, 0, 0);
      flieg(steil, 3, { vor: 1, seite }, berg(1.2));
      expect(steil.y).toBeLessThan(0.5);
    }
    const sanft = neuerDrache(0, 0, 0, 0);
    flieg(sanft, 3, { vor: 1 }, berg(0.4));
    expect(sanft.y).toBeGreaterThan(8);
  });

  it('läuft am Boden, aber nicht durch Mauern', () => {
    const u: Umgebung = { ...FLACH, frei: (_, z) => z < 5 };
    const d = neuerDrache(0, 0, 0, 0);
    flieg(d, 2, { vor: 1 }, u);
    expect(d.z).toBeGreaterThan(4);
    expect(d.z).toBeLessThan(5);
    expect(d.luft).toBe(false);
  });
});
