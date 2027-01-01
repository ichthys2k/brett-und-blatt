/*
 * Schnellreise, Wegweiser und Weltmenü unter `stadt=neu`: die sieben neuen Viertel mit begehbaren Ankunftspunkten.
 */
import { MUTSCHELBACH_TRAVEL_TARGETS, WORLD_POSE_FLAG_TELEPORT, WorldMotionTracker } from '@brett-und-blatt/online';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=neu' } });
});

const { SCHNELLREISE, imRaumErreichbar, linkAnkunft } = await import('../src/schnellreise');
const { PFOSTEN, wegZiele } = await import('../src/wegweiser');
const { mitNeuerStadt } = await import('../src/stadtNeu/viertel');
const { QUARTIERE, viertelName } = await import('../src/stadtNeu/plan');
const { holeSpielWelt } = await import('../src/welt');

describe('Reisen in der neuen Stadt', () => {
  const welt = mitNeuerStadt(holeSpielWelt(), true);

  it('Schnellreise nennt die sieben Viertel und kommt frei stehend darin an', () => {
    expect(SCHNELLREISE.map((z) => z.name)).toEqual(QUARTIERE.map((q) => q.name));
    for (const z of SCHNELLREISE) {
      expect(viertelName(z.x, z.z), z.id).toBe(z.name);
      expect(welt.kollision.blockedAt(z.x, z.z, 0.4, welt.relief.y(z.x, z.z) + 0.5), z.id).toBe(false);
    }
    for (const id of ['markt', 'brettgasse', 'abenteuer', 'gelehrte', 'kirche']) expect(linkAnkunft(welt, `reise-${id}`), id).not.toBeNull();
  });

  it('im Raum gehen alle sieben Viertel, und der Raum nimmt den Sprung an', () => {
    const da = SCHNELLREISE.filter((z) => imRaumErreichbar(z.x, welt.relief.y(z.x, z.z), z.z)).map((z) => z.id);
    expect(da).toEqual(SCHNELLREISE.map((z) => z.id));
    for (const z of SCHNELLREISE) {
      const raum = new WorldMotionTracker();
      raum.check([0, 0, 5.4], 0, 0, [], MUTSCHELBACH_TRAVEL_TARGETS);
      expect(raum.check([z.x, welt.relief.y(z.x, z.z), z.z], WORLD_POSE_FLAG_TELEPORT, 3000, [], MUTSCHELBACH_TRAVEL_TARGETS).ok, z.id).toBe(true);
    }
  });

  it('die drei neuen Ziele sind auch ohne den Schalter freies, ebenes Land', () => {
    const alt = holeSpielWelt();
    for (const id of ['kirche', 'gelehrte', 'tor']) {
      const { x, z } = SCHNELLREISE.find((s) => s.id === id)!;
      expect(alt.kollision.blockedAt(x, z, 0.4, alt.relief.y(x, z) + 0.5), id).toBe(false);
      expect(alt.relief.steigung(x, z), id).toBeLessThan(0.45);
    }
  });

  it('Wegweiser und Weltmenü kennen nur die neuen Namen, und jedes Brett hat ein Ziel', () => {
    const ziele = wegZiele(welt);
    expect(ziele.filter((z) => z.id.startsWith('viertel-')).map((z) => z.name).sort()).toEqual(QUARTIERE.map((q) => q.name).sort());
    const ids = new Set(ziele.map((z) => z.id));
    for (const p of PFOSTEN) for (const id of p.ziele) expect(ids.has(id), `${p.id}: ${id}`).toBe(true);
    const texte = new Set(welt.wegweiser!.filter((s) => s.pfeil).map((s) => s.text));
    for (const name of ['Kirchviertel', 'Gelehrtenviertel']) expect(texte.has(name), name).toBe(false);
    for (const name of ['Spielgärten', 'Kirchberg', 'Torviertel', 'Gelehrtenhof']) expect(texte.has(name), name).toBe(true);
    for (const id of ['markt', 'nord', 'sued', 'ost', 'west', 'nordtor', 'suedtor', 'gartentor']) {
      expect(welt.wegweiser!.filter((s) => s.id === `pfosten-${id}-0`), id).toHaveLength(1);
    }
  });
});
