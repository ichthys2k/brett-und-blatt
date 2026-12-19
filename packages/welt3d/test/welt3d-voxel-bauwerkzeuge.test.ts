import { describe, expect, it } from 'vitest';
import {
  AUSWAHL_KANTE,
  BAU_VERLAUF_MAX,
  BLOCK_BAND_NORD,
  BLOCK_BAND_OST,
  BLOCK_BAND_SUED,
  BLOCK_BAND_WEST,
  BLOCK_HALBSTUFE_PLANKEN,
  BLOCK_PLANKS,
  BLOCK_STONE,
  BLOCK_TREPPE_PLANKEN,
  BauVerlauf,
  META_TOP,
  auswahlAnzahl,
  auswahlAus,
  drehe,
  dreheZustand,
  kopiere,
  makeMeta,
  metaFacing,
  planeEinfuegen,
  planeErsetzen,
  planeFuellen,
  planeHuelle,
  planeLeeren,
  spiegele,
  spiegeleZustand,
  umkehrZellen,
  vorlageInWelt,
  wendeBauZellenAn,
  type BauLeser,
  type BauWert,
} from '../src/light';

/** Kleine Welt als Zuordnung „x,y,z“ → Block und Zustand. */
function welt() {
  const cells = new Map<string, BauWert>();
  const read: BauLeser = (x, y, z) => cells.get(`${x},${y},${z}`) ?? [0, 0];
  const write = (x: number, y: number, z: number, block: number, meta: number) => {
    if (y <= 0) return false; // Grundgestein
    if (block === 0) cells.delete(`${x},${y},${z}`);
    else cells.set(`${x},${y},${z}`, [block, meta]);
    return true;
  };
  return { cells, read, write };
}

describe('Bauwerkzeuge: Auswahl (3.E, #1845)', () => {
  it('Rahmen aus zwei Ecken in beliebiger Reihenfolge, Grenzen eingeschlossen', () => {
    const { auswahl, begrenzt } = auswahlAus([5, 3, 9], [2, 4, 7]);
    expect(auswahl).toEqual({ min: [2, 3, 7], max: [5, 4, 9] });
    expect(auswahlAnzahl(auswahl)).toBe(4 * 2 * 3);
    expect(begrenzt).toBe(false);
  });

  it('zu große Rahmen rücken an die erste Ecke heran (16 allein, 8 im Raum)', () => {
    const gross = auswahlAus([0, 1, 0], [40, 30, -40]);
    expect(gross.begrenzt).toBe(true);
    expect(gross.auswahl).toEqual({ min: [0, 1, -15], max: [15, 16, 0] });
    expect(auswahlAnzahl(gross.auswahl)).toBe(AUSWAHL_KANTE ** 3);
    const klein = auswahlAus([10, 10, 10], [0, 0, 0], 8);
    expect(klein.auswahl).toEqual({ min: [3, 3, 3], max: [10, 10, 10] });
  });
});

describe('Bauwerkzeuge: Füllen, Hülle, Leeren, Ersetzen', () => {
  const s = auswahlAus([0, 1, 0], [2, 3, 2]).auswahl; // 3 × 3 × 3

  it('Füllen setzt jede Zelle, schon passende entfallen, Geschütztes bleibt', () => {
    const w = welt();
    w.write(1, 1, 1, BLOCK_PLANKS, 0);
    w.write(2, 2, 2, 99, 0);
    const zellen = planeFuellen(s, BLOCK_PLANKS, 0, w.read, { geschuetzt: (_x, _y, _z, [b]) => b === 99 });
    expect(zellen).toHaveLength(27 - 2);
    // von unten nach oben
    expect(zellen[0]!.y).toBe(1);
    expect(zellen.at(-1)!.y).toBe(3);
  });

  it('Hülle lässt das Innere stehen, Leeren räumt alles, Ersetzen nur eine Art', () => {
    const w = welt();
    expect(planeHuelle(s, BLOCK_STONE, 0, w.read)).toHaveLength(26);
    for (const c of planeFuellen(s, BLOCK_STONE, 0, w.read)) w.write(c.x, c.y, c.z, c.block, c.meta);
    w.write(1, 2, 1, BLOCK_PLANKS, 0);
    const ersetzt = planeErsetzen(s, BLOCK_STONE, BLOCK_PLANKS, 0, w.read);
    expect(ersetzt).toHaveLength(26);
    expect(ersetzt.every((c) => c.block === BLOCK_PLANKS)).toBe(true);
    expect(planeLeeren(s, w.read)).toHaveLength(27);
  });
});

describe('Bauwerkzeuge: Kopieren, Einfügen, Drehen, Spiegeln', () => {
  it('Kopie nimmt Zustand mit, ohne Luft, und lässt sich an anderer Stelle einfügen', () => {
    const w = welt();
    w.write(4, 1, 4, BLOCK_STONE, 0);
    w.write(5, 1, 4, BLOCK_TREPPE_PLANKEN, makeMeta(1));
    w.write(5, 2, 4, BLOCK_HALBSTUFE_PLANKEN, META_TOP);
    const kopie = kopiere(auswahlAus([3, 1, 3], [6, 3, 6]).auswahl, w.read)!;
    expect(kopie.groesse).toEqual([2, 2, 1]);
    expect(kopie.bloecke).toEqual([
      [0, 0, 0, BLOCK_STONE],
      [1, 0, 0, BLOCK_TREPPE_PLANKEN, makeMeta(1)],
      [1, 1, 0, BLOCK_HALBSTUFE_PLANKEN, META_TOP],
    ]);
    const zellen = planeEinfuegen(vorlageInWelt(kopie, 0, 21, 1, 20), w.read);
    expect(zellen.map((c) => [c.x, c.y, c.z, c.block, c.meta])).toEqual([
      [20, 1, 20, BLOCK_STONE, 0],
      [21, 1, 20, BLOCK_TREPPE_PLANKEN, makeMeta(1)],
      [21, 2, 20, BLOCK_HALBSTUFE_PLANKEN, META_TOP],
    ]);
    expect(kopiere(auswahlAus([30, 1, 30], [31, 2, 31]).auswahl, w.read)).toBeNull();
  });

  it('Drehen dreht Richtung von Treppen und Förderbändern mit; Halbstufen bleiben', () => {
    expect(dreheZustand(BLOCK_TREPPE_PLANKEN, makeMeta(0, true), 1)).toEqual([BLOCK_TREPPE_PLANKEN, makeMeta(1, true)]);
    expect(dreheZustand(BLOCK_TREPPE_PLANKEN, makeMeta(3), 2)).toEqual([BLOCK_TREPPE_PLANKEN, makeMeta(1)]);
    expect(dreheZustand(BLOCK_BAND_NORD, 0, 1)).toEqual([BLOCK_BAND_OST, 0]);
    expect(dreheZustand(BLOCK_BAND_OST, 0, 1)).toEqual([BLOCK_BAND_SUED, 0]);
    expect(dreheZustand(BLOCK_HALBSTUFE_PLANKEN, META_TOP, 1)).toEqual([BLOCK_HALBSTUFE_PLANKEN, META_TOP]);
    const v = { id: 't', name: 'T', kategorie: 'x', groesse: [2, 1, 1] as const, bloecke: [[1, 0, 0, BLOCK_TREPPE_PLANKEN, makeMeta(1)] as const] };
    const q = drehe(v, 1);
    expect(q.groesse).toEqual([1, 1, 2]);
    expect(q.bloecke).toEqual([[0, 0, 1, BLOCK_TREPPE_PLANKEN, makeMeta(2)]]);
    // viermal gedreht = unverändert
    let r = { ...v } as typeof v & { bloecke: readonly (readonly number[])[] };
    for (let i = 0; i < 4; i += 1) r = { ...r, ...drehe(r as never, 1) } as never;
    expect(r.bloecke).toEqual(v.bloecke);
  });

  it('Spiegeln tauscht Ost/West bzw. Nord/Süd und die Lage', () => {
    expect(spiegeleZustand(BLOCK_BAND_OST, 0, 'x')).toEqual([BLOCK_BAND_WEST, 0]);
    expect(spiegeleZustand(BLOCK_BAND_OST, 0, 'z')).toEqual([BLOCK_BAND_OST, 0]);
    expect(metaFacing(spiegeleZustand(BLOCK_TREPPE_PLANKEN, makeMeta(0), 'z')[1])).toBe(2);
    const v = { id: 't', name: 'T', kategorie: 'x', groesse: [3, 1, 1] as const, bloecke: [[0, 0, 0, BLOCK_TREPPE_PLANKEN, makeMeta(3)] as const] };
    expect(spiegele(v, 'x').bloecke).toEqual([[2, 0, 0, BLOCK_TREPPE_PLANKEN, makeMeta(1)]]);
    expect(spiegele(spiegele(v, 'x'), 'x').bloecke).toEqual(v.bloecke);
  });
});

describe('Bauwerkzeuge: Rückgängig und Wiederholen', () => {
  it('nimmt nur zurück, was seither niemand geändert hat, und Wiederholen baut es wieder', () => {
    const w = welt();
    const verlauf = new BauVerlauf();
    const s = auswahlAus([0, 1, 0], [1, 1, 1]).auswahl; // 4 Zellen
    const fuell = wendeBauZellenAn(planeFuellen(s, BLOCK_STONE, 0, w.read), w.read, w.write);
    expect(fuell.geaendert).toHaveLength(4);
    verlauf.neu(fuell.geaendert);
    // Jemand anderes baut an einer Zelle weiter.
    w.write(1, 1, 1, BLOCK_PLANKS, 0);
    const step = verlauf.nimmRueckgaengig()!;
    const rueck = wendeBauZellenAn(umkehrZellen(step), w.read, w.write);
    expect(rueck.fremd).toBe(1);
    expect(rueck.geaendert).toHaveLength(3);
    expect(w.read(1, 1, 1)).toEqual([BLOCK_PLANKS, 0]);
    expect(w.read(0, 1, 0)).toEqual([0, 0]);
    verlauf.nachRueckgaengig(rueck.geaendert);
    expect(verlauf.kannRueckgaengig).toBe(false);
    const wieder = wendeBauZellenAn(umkehrZellen(verlauf.nimmWiederholen()!), w.read, w.write);
    expect(wieder.geaendert).toHaveLength(3);
    verlauf.nachWiederholen(wieder.geaendert);
    expect(w.read(0, 1, 0)).toEqual([BLOCK_STONE, 0]);
    expect(verlauf.kannRueckgaengig).toBe(true);
  });

  it('merkt sich höchstens 20 Schritte; ein neuer Schritt leert Wiederholen', () => {
    const verlauf = new BauVerlauf();
    for (let i = 0; i < BAU_VERLAUF_MAX + 5; i += 1) verlauf.neu([{ x: i, y: 1, z: 0, vorher: [0, 0], nachher: [1, 0] }]);
    expect(verlauf.schritte).toBe(BAU_VERLAUF_MAX);
    verlauf.nachRueckgaengig(verlauf.nimmRueckgaengig()!);
    expect(verlauf.kannWiederholen).toBe(true);
    verlauf.neu([{ x: 0, y: 2, z: 0, vorher: [0, 0], nachher: [1, 0] }]);
    expect(verlauf.kannWiederholen).toBe(false);
    verlauf.neu([]);
    expect(verlauf.schritte).toBe(BAU_VERLAUF_MAX);
  });
});
