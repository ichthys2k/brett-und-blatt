/* „Überall bauen“: Steht eine Fabrik auf dem Platz eines Auftrags, zieht er als Ganzes um. */
import { describe, expect, it } from 'vitest';
import { auftragsBau } from '../packages/worlds/mutschelbach/src/auftraege';
import { AUFTRAEGE, auftragMitId } from '../packages/worlds/mutschelbach/src/auftragsDaten';
import { FremdBauten } from '../packages/worlds/mutschelbach/src/fremdbauten';
import { holeSpielWelt } from '../packages/worlds/mutschelbach/src/welt';

describe('Aufträge weichen der Fabrik', () => {
  const welt = holeSpielWelt();
  const halle = ([x, z]: readonly [number, number], halb = 4) => ({ x0: x - halb, z0: z - halb, x1: x + halb, z1: z + halb });

  it('ohne Fabrik auf dem Platz bleibt alles, wo es ist', () => {
    const daten = auftragMitId('mehlsaecke')!;
    const fern = { ...welt, fremd: [halle([900, 900])] };
    expect(auftragsBau(fern, daten)!.stationen).toEqual(auftragsBau(welt, daten)!.stationen);
  });

  it.each(AUFTRAEGE.map((a) => a.id))('%s zieht um, wenn auf der Person gebaut wird', (id) => {
    const daten = auftragMitId(id)!;
    const box = halle(daten.geber.platz);
    const bau = auftragsBau({ ...welt, fremd: [box] }, daten);
    expect(bau).not.toBeNull();
    for (const s of Object.values(bau!.stationen)) expect(s.x > box.x0 && s.x < box.x1 && s.z > box.z0 && s.z < box.z1).toBe(false);
  });

  it('ist weit und breit alles verbaut, fehlt der Ort in der Welt', () => {
    const daten = auftragMitId('mehlsaecke')!;
    expect(auftragsBau({ ...welt, fremd: [halle(daten.geber.platz, 300)] }, daten)).toBeNull();
  });

  it('meldet nur Änderungen', () => {
    const f = new FremdBauten();
    let n = 0;
    f.subscribe(() => n++);
    f.set([halle([0, 0])]);
    f.set([halle([0, 0])]);
    f.set([]);
    expect(n).toBe(2);
  });
});
