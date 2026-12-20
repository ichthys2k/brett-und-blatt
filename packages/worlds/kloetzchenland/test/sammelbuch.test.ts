import { collectionCount, collectionTotals } from '@brett-und-blatt/hud/light';
import { PASS_PETS } from '@brett-und-blatt/engine';
import { ITEM_ICONS } from '@brett-und-blatt/ui/farbig';
import { describe, expect, it } from 'vitest';
import { ANIMAL_KINDS } from '../src/tiere';
import { SAMMELBUCH_TIERE_DATEN, gesehenTierarten, kloetzchenSammelbuch } from '../src/sammelbuch';

const EMOJI = /\p{Extended_Pictographic}/u;
const leer = { gesammelt: {}, gebastelt: {}, tiere: null } as const;

describe('Sammelbuch Klötzchenland', () => {
  it('zeigt alle Fundstücke ohne Werkzeuge, Mutschel und Gebasteltes im Abschnitt Funde, Rezepte als Gebastelt', () => {
    const book = kloetzchenSammelbuch(leer);
    const funde = book.sections.find((s) => s.id === 'funde')!;
    const gebastelt = book.sections.find((s) => s.id === 'gebastelt')!;
    expect(funde.entries.map((e) => e.id)).toEqual(expect.arrayContaining(['holz', 'stein', 'erde', 'sand', 'laub', 'zweig']));
    expect(funde.entries.some((e) => e.id === 'brezel' || e.id.includes('spitzhacke') || e.id === 'planken')).toBe(false);
    expect(gebastelt.entries.map((e) => e.id)).toEqual(expect.arrayContaining(['planken', 'glas', 'werkbank']));
    expect(book.sections.some((s) => s.id === 'tiere')).toBe(false);
    expect(collectionTotals(book).found).toBe(0);
  });

  it('findet nach dem Stand: gesammelt, gebastelt, ohne doppelte Kennungen', () => {
    const book = kloetzchenSammelbuch({ gesammelt: { holz: 12, stein: 1 }, gebastelt: { planken: 4 }, tiere: null });
    const funde = book.sections.find((s) => s.id === 'funde')!;
    expect(funde.entries.find((e) => e.id === 'holz')).toMatchObject({ found: true, count: 12 });
    expect(funde.entries.find((e) => e.id === 'sand')?.found).toBe(false);
    expect(collectionCount(funde).found).toBe(2);
    expect(book.sections.find((s) => s.id === 'gebastelt')!.entries.find((e) => e.id === 'planken')).toMatchObject({ found: true, count: 4 });
    for (const s of book.sections) expect(new Set(s.entries.map((e) => e.id)).size).toBe(s.entries.length);
  });

  it('Tiere erscheinen nur, wenn es welche gibt, und folgen der Merkliste', () => {
    const book = kloetzchenSammelbuch({ ...leer, tiere: new Set(['hase']) });
    const tiere = book.sections.find((s) => s.id === 'tiere')!;
    expect(tiere.entries).toHaveLength(ANIMAL_KINDS.length);
    expect(tiere.entries.find((e) => e.id === 'hase')?.found).toBe(true);
    expect(tiere.entries.find((e) => e.id === 'fuchs')?.found).toBe(false);
  });

  it('Mini-Icons gibt es im Symbolsatz, Namen stimmen mit den Passtieren, keine Emoji, kein Druck', () => {
    const book = kloetzchenSammelbuch({ ...leer, tiere: new Set() });
    for (const s of book.sections) {
      for (const e of s.entries) {
        if (e.icon?.kind === 'item') expect(Object.keys(ITEM_ICONS), `${s.id}/${e.id}`).toContain(e.icon.name);
        expect(EMOJI.test(e.name + (e.text ?? '')), e.id).toBe(false);
        expect(/nur noch|verpasst|verlierst|beeil/i.test(e.name + (e.text ?? ''))).toBe(false);
      }
    }
    for (const kind of ANIMAL_KINDS) expect(PASS_PETS.some((p) => p.id === kind) && SAMMELBUCH_TIERE_DATEN[kind], kind).toBeTruthy();
  });

  it('gesehen sind nur Tiere in Sichtweite', () => {
    const tiere = [{ kind: 'hase', x: 3, z: 4 }, { kind: 'fuchs', x: 40, z: 0 }, { kind: 'unbekannt', x: 0, z: 0 }];
    expect(gesehenTierarten(tiere, { x: 0, z: 0 })).toEqual(['hase']);
  });
});
