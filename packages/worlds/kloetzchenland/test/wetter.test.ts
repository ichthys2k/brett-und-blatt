import { describe, expect, it } from 'vitest';
import {
  WETTER_ARTEN,
  WETTER_MAX_TEILCHEN,
  WETTER_SLOT_MS,
  WetterSync,
  gelandet,
  isWetterUhr,
  teilchenAnzahl,
  teilchenPose,
  wetterAt,
  wetterEnabled,
  wetterStimmung,
  wetterZustand,
  type WetterBiom,
} from '../src/wetter';
import { Teilchen, TEILCHEN_POOL } from '../src/ui/teilchen';

const BIOME: WetterBiom[] = ['wiese', 'wald', 'wueste', 'schnee', 'sumpf'];

describe('Wetter (3.H, #1849)', () => {
  it('ist deterministisch je Seed und Tag', () => {
    for (let tag = 0; tag < 50; tag += 1) expect(wetterAt('welt', tag)).toBe(wetterAt('welt', tag));
    const a = Array.from({ length: 40 }, (_, t) => wetterAt('a', t)).join();
    const b = Array.from({ length: 40 }, (_, t) => wetterAt('b', t)).join();
    expect(a).not.toBe(b);
  });

  it('kennt alle Arten, aber Schnee nur im Schnee-Biom', () => {
    const seen = new Set<string>();
    for (const biom of BIOME) {
      for (let tag = 0; tag < 400; tag += 1) {
        const w = wetterAt('seed', tag, biom);
        seen.add(w);
        if (biom !== 'schnee') expect(w).not.toBe('schnee');
        if (biom === 'schnee') expect(w).not.toBe('regen');
      }
    }
    expect([...seen].sort()).toEqual([...WETTER_ARTEN].sort());
    // dieselbe Wetterlage, nur anders ausgespielt
    for (let tag = 0; tag < 100; tag += 1) {
      const dry = wetterAt('x', tag) === 'regen';
      expect(wetterAt('x', tag, 'schnee') === 'schnee').toBe(dry);
    }
  });

  it('hat kein Gewitter und keinen Blitz', () => {
    expect(WETTER_ARTEN.join()).toBe('klar,bewoelkt,regen,schnee');
    expect(WETTER_ARTEN.some((a) => /gewitter|blitz/i.test(a))).toBe(false);
  });

  it('wechselt stetig und dunkelt nie stark ab', () => {
    let prev = wetterZustand('s', 0);
    for (let ms = 1000; ms < 30 * WETTER_SLOT_MS; ms += 1000) {
      const z = wetterZustand('s', ms);
      expect(Math.abs(z.wolken - prev.wolken)).toBeLessThan(0.1);
      expect(Math.abs(z.staerke - prev.staerke)).toBeLessThan(0.1);
      expect(wetterStimmung(z).hell).toBeGreaterThanOrEqual(0.78);
      prev = z;
    }
  });

  it('Schnee im Zustand nur im Schnee-Biom', () => {
    for (let ms = 0; ms < 40 * WETTER_SLOT_MS; ms += 20_000) {
      for (const biom of BIOME) {
        const z = wetterZustand('seed', ms, biom);
        if (biom !== 'schnee') expect(z.schnee).toBe(false);
      }
    }
  });

  it('Gast folgt der Wetteruhr des Hosts, auch bei falsch gehender Uhr', () => {
    const t = 7 * WETTER_SLOT_MS + 1234;
    const host = new WetterSync();
    const guest = new WetterSync();
    const guestNow = t + 9 * 60_000;
    expect(guest.synced).toBe(false);
    expect(guest.receive(host.uhr(t), guestNow)).toBe(true);
    expect(guest.synced).toBe(true);
    for (const d of [0, 45_000, 400_000]) {
      expect(guest.uhr(guestNow + d)).toBe(host.uhr(t + d));
      expect(wetterZustand('s', guest.uhr(guestNow + d))).toEqual(wetterZustand('s', host.uhr(t + d)));
    }
  });

  it('ungültige Uhren werden ignoriert', () => {
    const s = new WetterSync();
    for (const bad of [-1, NaN, Infinity, 1e15, '5', null, undefined]) {
      expect(isWetterUhr(bad)).toBe(false);
      expect(s.receive(bad, 1000)).toBe(false);
    }
    expect(s.synced).toBe(false);
    expect(s.uhr(1000)).toBe(1000);
  });

  it('Schalter ist standardmäßig aus', () => {
    expect(wetterEnabled({ search: '', hash: '' })).toBe(false);
    expect(wetterEnabled({ search: '?wetter=1', hash: '' })).toBe(true);
    expect(wetterEnabled({ search: '', hash: '#/welt?wetter=1' })).toBe(true);
    expect(wetterEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(wetterEnabled({ search: '?wetter=0', hash: '' }, '1')).toBe(false);
  });

  it('Teilchenzahl hält die Grenzen je Gerät, ruhig nur eine Andeutung', () => {
    expect(WETTER_MAX_TEILCHEN).toEqual({ quest: 800, handy: 1500, desktop: 3000 });
    expect(teilchenAnzahl('desktop', 1, false)).toBe(3000);
    expect(teilchenAnzahl('handy', 1, false)).toBe(1500);
    expect(teilchenAnzahl('quest', 1, false)).toBe(800);
    expect(teilchenAnzahl('desktop', 0, false)).toBe(0);
    expect(teilchenAnzahl('desktop', 1, true)).toBeLessThanOrEqual(120);
    expect(teilchenAnzahl('desktop', 5, false)).toBe(3000);
  });

  it('Teilchen bleiben im Quader um die Kamera und enden an der Oberfläche', () => {
    const cam = { x: 100.3, y: 20, z: -40.7 };
    for (const schnee of [false, true]) {
      for (let i = 0; i < 300; i += 1) {
        const p = teilchenPose(i, 12.5, cam, schnee);
        expect(Math.abs(p.x - cam.x)).toBeLessThanOrEqual(13.6);
        expect(Math.abs(p.z - cam.z)).toBeLessThanOrEqual(13.6);
        expect(p.y).toBeGreaterThanOrEqual(cam.y - 4);
        expect(p.y).toBeLessThan(cam.y + 12);
      }
    }
    expect(gelandet(5, 8)).toBe(true);
    expect(gelandet(9, 8)).toBe(false);
  });

  it('Regen fällt schneller als Schnee', () => {
    const cam = { x: 0, y: 20, z: 0 };
    const drop = (schnee: boolean) => ((teilchenPose(3, 0, cam, schnee).y - teilchenPose(3, 0.05, cam, schnee).y) % 16 + 16) % 16;
    expect(drop(false)).toBeGreaterThan(drop(true));
  });
});

describe('Teilchenpuffer (3.H)', () => {
  it('ein Objekt, feste Größe, Teilchen vergehen wieder', () => {
    const fx = new Teilchen();
    expect(fx.points.isPoints).toBe(true);
    expect(fx.points.geometry.getAttribute('position').count).toBe(TEILCHEN_POOL);
    fx.burst([1, 2, 3], '#aa5522', 8);
    expect(fx.points.visible).toBe(true);
    fx.update(0.1);
    expect(fx.active).toBeGreaterThan(0);
    expect(fx.active).toBeLessThanOrEqual(8);
    for (let i = 0; i < 20; i += 1) fx.update(0.1);
    expect(fx.active).toBe(0);
    expect(fx.points.visible).toBe(false);
    for (let i = 0; i < 40; i += 1) fx.burst([0, 0, 0], '#ffffff', 8); // läuft im Ring, wächst nie
    expect(fx.points.geometry.getAttribute('position').count).toBe(TEILCHEN_POOL);
    fx.dispose();
  });
});
