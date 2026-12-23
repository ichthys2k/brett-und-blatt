import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { anwenden, drehen, drehenAuswahl, leeresBau, lesen, schreiben, setzen, winkel } from '../src';

const mauer = { kit: 'castle-kit', model: 'wall', pos: [10, 0, 10] as [number, number, number], rotY: 0, scale: 2.4, solid: true };

describe('freies Drehen', () => {
  it('normalisiert Winkel und dreht in Schritten', () => {
    expect([winkel(-15), winkel(360), winkel(37.54)]).toEqual([345, 0, 37.5]);
    expect([drehen(0, -1, 15), drehen(350, 1, 15), drehen(270)]).toEqual([345, 5, 0]);
  });

  it('behält krumme Winkel beim Speichern und lässt Vierteldrehungen, wie sie sind', () => {
    for (const grad of [37.5, 90, 270]) {
      const doc = setzen(leeresBau('mutschelbach', 'x'), [{ ...mauer, rotY: grad }]).doc;
      expect(lesen(JSON.parse(schreiben(doc)!), 'mutschelbach', 'x').doc.neu[0]!.rotY).toBe(grad);
    }
  });

  it('dreht eine Auswahl um beliebige Winkel und zurück', () => {
    const doc = setzen(leeresBau('mutschelbach', 'x'), [mauer, { ...mauer, pos: [14, 0, 10] }]).doc;
    const teile = (d: typeof doc) => anwenden([], [], d).teile;
    const hin = drehenAuswahl(doc, teile(doc), 45);
    expect(hin.neu.map((t) => t.rotY)).toEqual([45, 45]);
    const zurueck = drehenAuswahl(hin, teile(hin), -45);
    zurueck.neu.forEach((t, i) => t.pos.forEach((v, k) => expect(v).toBeCloseTo(doc.neu[i]!.pos[k]!, 2)));
  });

  it('gibt schrägen Mauern eine schmale Kollision statt einer großen Box', () => {
    const doc = setzen(leeresBau('mutschelbach', 'x'), [{ ...mauer, rotY: 45 }]).doc;
    const { blocker } = anwenden([], [], doc);
    const box = placementBox(doc.neu[0]!);
    const summe = blocker.reduce((n, b) => n + (b.x1 - b.x0) * (b.z1 - b.z0), 0);
    expect(blocker.length).toBeGreaterThan(1);
    expect(summe).toBeLessThan((box.max[0] - box.min[0]) * (box.max[2] - box.min[2]));
    for (const b of blocker) expect(b.x0).toBeGreaterThanOrEqual(box.min[0] - 0.001);
  });
});
