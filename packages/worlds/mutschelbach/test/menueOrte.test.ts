import { describe, expect, it } from 'vitest';
import { MITMACH_WEGE, ortsGruppen } from '../src/menueOrte';
import { LANDZIELE } from '../src/reiseziele';
import { SCHNELLREISE } from '../src/schnellreise';
import type { WegZiel } from '../src/wegweiser';

const weg = (id: string, name: string): WegZiel => ({ id, name, x: 0, z: 0, zeichen: 'flagge', farbe: '#000000' });
const reisen = [...SCHNELLREISE, ...LANDZIELE].map((z) => ({ id: z.id, name: z.name, go: () => undefined }));

describe('Orte im Weltmenü', () => {
  it('jeder Name steht nur einmal, mit beiden Möglichkeiten an einer Zeile', () => {
    const gruppen = ortsGruppen(reisen, [weg('viertel-markt', 'Markt'), weg('dorf-betzingen', 'Betzingen'), weg('ort-rathaus', 'Rathaus')]);
    const alle = gruppen.flatMap((g) => g.orte);
    expect(new Set(alle.map((o) => o.name)).size).toBe(alle.length);
    for (const { name } of reisen) expect(alle.map((o) => o.name)).toContain(name);
    const markt = alle.find((o) => o.name === 'Markt')!;
    expect(markt.reise).toBeDefined();
    expect(markt.weg?.id).toBe('viertel-markt');
  });

  it('teilt in Stadt, Dörfer, Natur und Ferne', () => {
    const gruppen = ortsGruppen(reisen, [weg('ort-rathaus', 'Rathaus')]);
    const namen = (id: string) => gruppen.find((g) => g.id === id)!.orte.map((o) => o.name);
    expect(namen('stadt')).toEqual(expect.arrayContaining(['Markt', 'Rathaus']));
    expect(namen('doerfer')).toContain('Betzingen');
    expect(namen('natur')).toContain('Achalm');
    expect(namen('ferne')).toContain('Savanne');
  });

  it('Mitmach-Ziele sind Kartenziele, keine Reiseziele', () => {
    for (const id of MITMACH_WEGE) expect(reisen.map((r) => r.id)).not.toContain(id);
  });
});
