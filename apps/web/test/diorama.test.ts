/** Probekulisse aus einer Datei: Teile sind bekannt, das Brett bleibt frei, das Netz ist gültig. */
import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import doc from '../../../packages/tisch3d/src/kulissen/diorama/bauernhof.json';
import { gelaendeNetz, hoehe, platzierungen, type KulisseDoc } from '../../../packages/tisch3d/src/kulissen/diorama/doc';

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
