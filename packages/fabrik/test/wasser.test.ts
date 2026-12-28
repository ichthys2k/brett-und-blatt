import { describe, expect, it } from 'vitest';
import {
  BUILDING, applyCommand, catchUp, createFactory, createSite, factoryFingerprint, loadFactory, advanceFactory, saveFactory, siteFingerprint,
} from '../src';
import type { BuildingKey, Command, Site } from '../src';
import { builder, randomSite, testSite } from '../src/testing';
import { compareWithOracle } from './helfer';

const house = (site: Site, x: number, y: number) => site.buildings.get(site.owner[y * site.width + x]!)!;

/** Acker → Mühle → Ziel, Rad oben, die Welle läuft über die Bahn zur Mühle. */
function werk(withWheel = true): Site {
  const site = createSite(testSite(24, 16));
  const { place, belt } = builder(site);
  for (const [x, y] of [[0, 8], [0, 11]] as const) place('field', x, y);
  place('mill', 8, 8);
  place('target', 14, 8);
  belt([[2, 8], [7, 8]]);
  belt([[2, 11], [4, 11], [4, 9], [7, 9]]);
  belt([[10, 8], [13, 8]]);
  belt([[5, 6], [12, 6]]);
  if (withWheel) {
    place('water-wheel', 8, 2);
    // Wellen bis über die Bahn in Zeile 6.
    for (const y of [4, 5, 7]) place('shaft', 8, y);
  }
  return site;
}

describe('Wasserkraft', () => {
  it('verdoppelt das Tempo, auch über ein Bahnfeld hinweg, ohne Antrieb läuft es normal', () => {
    const mit = werk();
    const ohne = werk(false);
    expect(house(mit, 8, 8).powered).toBe(true);
    expect(house(ohne, 8, 8).powered).toBe(false);
    expect(house(mit, 0, 8).powered).toBe(false);
    for (const site of [mit, ohne]) advanceFactory(createFactory([site]), 12_000);
    // Zwei Äcker geben 60 Korn je Minute: eine Mühle schafft 15, angetrieben 30.
    expect(ohne.delivered.reduce((a, b) => a + b)).toBeGreaterThan(140);
    expect(mit.delivered.reduce((a, b) => a + b)).toBeGreaterThan(280);
  });

  it('gilt nur, solange die Welle zusammenhängt, und kommt bei der Rücknahme wieder', () => {
    const site = werk();
    const r = applyCommand(site, { kind: 'remove', cells: [5 * site.width + 8] });
    expect(house(site, 8, 8).powered).toBe(false);
    if (!r.ok) throw new Error(r.reason);
    applyCommand(site, { kind: 'edit', edit: r.undo });
    expect(house(site, 8, 8).powered).toBe(true);
  });

  it('schließt keine Bahn an Rad und Welle an', () => {
    const site = werk();
    const { belt, place } = builder(site);
    place('shaft', 20, 3);
    belt([[21, 3], [22, 3]]);
    belt([[18, 3], [19, 3]]);
    for (const s of site.strands.values()) {
      for (const node of [s.from, s.to]) expect(node?.kind === 'building' && site.buildings.get((node as unknown as { id: number }).id)!.type.kind === 'shaft').toBe(false);
    }
  });

  it('rechnet wie die Vergleichsrechnung, auch mit Rädern und Wellen in Zufallsfabriken', () => {
    let angetrieben = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const { site, random } = randomSite(seed, 45);
      for (let i = 0; i < 70; i++) {
        const key: BuildingKey = i < 4 ? 'water-wheel' : 'shaft';
        applyCommand(site, { kind: 'place', type: BUILDING[key], at: random(site.width * site.height) });
      }
      angetrieben += [...site.buildings.values()].filter((b) => b.powered).length;
      const factory = createFactory([site]);
      expect(compareWithOracle(factory, 900, 37), `Saat ${seed}`).toBeNull();
    }
    expect(angetrieben).toBeGreaterThan(20);
  });

  it('bleibt nach Sichern und Laden gleich', () => {
    const factory = createFactory([werk()]);
    advanceFactory(factory, 3001);
    const spec = factory.sites[0]!.spec;
    const loaded = loadFactory([spec], saveFactory(factory));
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(siteFingerprint(loaded.factory.sites[0]!)).toBe(siteFingerprint(factory.sites[0]!));
    for (const f of [factory, loaded.factory]) advanceFactory(f, 5000);
    expect(factoryFingerprint(loaded.factory)).toBe(factoryFingerprint(factory));
  });

  it('holt Abwesenheit mit Wasserkraft genau nach, auch wenn die Teile getrennt rechnen', () => {
    const build = () => {
      const site = werk();
      // Ein zweiter Teil ohne Verbindung.
      const { place, belt } = builder(site, 0, 13);
      place('well', 0, 0);
      place('target', 8, 0);
      belt([[2, 0], [7, 0]]);
      return createFactory([site]);
    };
    const [genau, geholt] = [build(), build()];
    advanceFactory(genau, 144_000);
    const r = catchUp(geholt, 144_000);
    expect(r.parts).toBeGreaterThan(1);
    expect(r.estimated).toBe(0);
    expect(factoryFingerprint(r.factory)).toBe(factoryFingerprint(genau));
  });

  it.each([1, 2, 3, 4])('liest Fabriken der Kernfassung %i', (version) => {
    const factory = createFactory([werk(false)]);
    advanceFactory(factory, 500);
    const saved = saveFactory(factory);
    saved.kopf = saved.kopf!.replace(/"kernel":\d+,"catalog":\d+/, `"kernel":${version},"catalog":${version}`);
    expect(saved.kopf).toContain(`"kernel":${version},`);
    expect(loadFactory([factory.sites[0]!.spec], saved).ok).toBe(true);
  });
});
