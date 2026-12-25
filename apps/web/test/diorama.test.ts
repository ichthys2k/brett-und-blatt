/** Probekulisse aus einer Datei: Teile sind bekannt, das Brett bleibt frei, das Netz ist gültig. */
import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import doc from '../../../packages/tisch3d/src/kulissen/diorama/bauernhof.json';
import { lesen, VORLAGEN } from '../../../packages/tisch3d/src/kulissen/diorama/bauen';
import { gelaendeNetz, hoehe, nass, platzierungen, type KulisseDoc } from '../../../packages/tisch3d/src/kulissen/diorama/doc';

const hof = doc as unknown as KulisseDoc;

describe('Kulissendatei Bauernhof', () => {
  const teile = platzierungen(hof);

  it('nennt nur Modelle aus dem Manifest', () => {
    const genannt = [...hof.streu.flatMap((s) => s.modelle), ...hof.reihen.map((r) => r.modell), ...hof.zaeune.map((z) => z.modell)];
    for (const name of genannt) {
      const [kit, model] = name.split('/') as [string, string];
      expect(hasKenneyModel({ kit, model }), name).toBe(true);
    }
    for (const t of [...hof.gruppen.flatMap((g) => g.teile), ...hof.tiere.map((x) => ({ kit: 'cube-pets', model: x.art }))]) expect(hasKenneyModel(t), `${t.kit}/${t.model}`).toBe(true);
  });

  it('hält den Platz um das Brett frei und eben', () => {
    for (const t of teile) expect(Math.hypot(t.pos[0], t.pos[2]), t.model).toBeGreaterThanOrEqual(hof.gelaende.frei - 1);
    for (const tier of hof.tiere) expect(Math.hypot(tier.x, tier.z) - tier.r, tier.art).toBeGreaterThanOrEqual(hof.gelaende.frei - 4);
    expect(Math.abs(hoehe(hof, 4, -4))).toBe(0);
  });

  it('hebt die flachen Furchen über den Boden, damit nichts flimmert', () => {
    const furchen = teile.filter((t) => t.model.startsWith('crops_dirt'));
    expect(furchen.length).toBeGreaterThan(0);
    for (const t of furchen) expect(t.pos[1] - hoehe(hof, t.pos[0], t.pos[2])).toBeGreaterThan(0.05);
  });

  it('baut bei jedem Aufruf dasselbe, mit gültigem Netz', () => {
    expect(platzierungen(hof)).toEqual(teile);
    const netz = gelaendeNetz(hof);
    expect(netz.positions.length).toBe(netz.farben.length);
    expect(netz.positions.every(Number.isFinite)).toBe(true);
  });
});

describe('Kulisse Pirateninsel', () => {
  const insel = VORLAGEN.find((v) => v.id === 'insel')!.doc();
  const teile = platzierungen(insel);

  it('hat eine trockene, ebene Insel ums Brett und Wasser darum', () => {
    expect(nass(insel, 4, -4)).toBe(false);
    expect(Math.abs(hoehe(insel, 4, -4))).toBe(0);
    for (const [x, z] of [[0, 36], [36, 0], [-36, 0]] as const) expect(nass(insel, x, z), `${x}/${z}`).toBe(true);
  });

  it('lässt Schiffe schwimmen und pflanzt nichts ins Wasser', () => {
    const schiff = teile.find((t) => t.model === 'ship-pirate-large')!;
    expect(nass(insel, schiff.pos[0], schiff.pos[2])).toBe(true);
    expect(schiff.pos[1]).toBeGreaterThan(hoehe(insel, schiff.pos[0], schiff.pos[2]));
    for (const t of teile.filter((p) => p.model.startsWith('palm'))) expect(nass(insel, t.pos[0], t.pos[2])).toBe(false);
    for (const tier of insel.tiere) expect(nass(insel, tier.x, tier.z), tier.art).toBe(false);
  });

  it('stellt Turm, Schatz und Lager an Land', () => {
    for (const g of insel.gruppen.filter((h) => ['Wachturm', 'Schatz', 'Lagerplatz'].includes(h.name!)))
      for (const t of g.teile) expect(nass(insel, g.x + t.pos[0], g.z + t.pos[2]), `${g.name}: ${t.model}`).toBe(false);
  });

  it('übersteht Speichern und Einlesen', () => {
    const wieder = lesen(JSON.parse(JSON.stringify(insel)))!;
    expect(platzierungen(wieder)).toEqual(teile);
  });
});
