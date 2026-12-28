import { COLLECTION_MAX_SECTIONS, addCollected, parseCollectionBook } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { AUFBAUBUCH, AUFBAUBUCH_ABSCHNITTE, AUFBAUBUCH_WORLD, Fundsucher, aufbauBuch, aufbauZahl, fundMeldung, fundeAusTaten, fundplaetze, neueFunde } from '../src/aufbaubuch';
import { DEPOSITS } from '../src/grabgebiete';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const sucher = new Fundsucher(welt);

describe('Sammelbuch des Aufbauspiels', () => {
  it('passt in die Ablage und hat eindeutige Kennungen mit genau einer Fundregel', () => {
    expect(AUFBAUBUCH_ABSCHNITTE.length).toBeLessThanOrEqual(COLLECTION_MAX_SECTIONS);
    expect(new Set(AUFBAUBUCH.map((s) => s.id)).size).toBe(AUFBAUBUCH.length);
    let buch = {};
    for (const s of AUFBAUBUCH) {
      expect([s.tat, s.modell, s.ort, s.dorf].filter(Boolean), s.id).toHaveLength(1);
      buch = addCollected(buch, AUFBAUBUCH_WORLD, s.abschnitt, [s.id])!;
    }
    expect(Object.values(parseCollectionBook(JSON.stringify(buch))[AUFBAUBUCH_WORLD]!).flat()).toHaveLength(AUFBAUBUCH.length);
  });

  it('kennt jeden genannten Ort', () => {
    const stellen = fundplaetze().map((p) => p.sache.id);
    expect(stellen).toEqual(AUFBAUBUCH.filter((s) => s.ort || s.dorf).map((s) => s.id));
    for (const p of fundplaetze()) expect(sucher.an(p.x, p.z), p.sache.id).toContain(p.sache);
  });

  it('findet jede Pflanze und jeden Stein irgendwo in der Welt', () => {
    const offen = new Set(AUFBAUBUCH.filter((s) => s.modell).map((s) => s.id));
    const probe = (x: number, z: number) => sucher.an(x, z).forEach((s) => offen.delete(s.id));
    for (const t of welt.teile) if (offen.size) probe(t.pos[0], t.pos[2]);
    // Die Heimat und alle fernen Länder in Schritten von 9 m.
    for (let x = -2000; x <= 2200 && offen.size; x += 9) for (let z = -2100; z <= 2700 && offen.size; z += 9) probe(x, z);
    expect([...offen]).toEqual([]);
  }, 240_000);

  it('trägt Taten ein und zählt jeden Fund einmal', () => {
    const funde = fundeAusTaten([{ kind: 'dug', i: 0, j: 0, material: 2, units: 5, wares: 0 }]);
    expect(funde.map((s) => s.id)).toEqual(['lehm', 'graben']);
    const stand = { boden: ['lehm'] };
    expect(neueFunde(stand, funde).map((s) => s.id)).toEqual(['graben']);
    expect(aufbauZahl(stand)).toBe(1);
    expect(fundMeldung(funde)).toBe('Neu im Sammelbuch: Lehm und Das erste Loch');
  });

  it('verrät offen nur den Weg, gefunden auch das Wissen', () => {
    const [boden] = aufbauBuch({ boden: ['erde'] }).sections;
    expect(boden!.entries[0]).toMatchObject({ found: true, text: AUFBAUBUCH[0]!.wissen });
    expect(boden!.entries[1]).toMatchObject({ found: false, icon: null, text: AUFBAUBUCH[1]!.hinweis });
  });

  it('beginnt am Hang nicht schon halb voll', () => {
    expect(sucher.an(DEPOSITS.start.x, DEPOSITS.start.z).length).toBeLessThan(6);
  });
});
