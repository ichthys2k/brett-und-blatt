import { WARE, type Goods, type WareKey } from '@brett-und-blatt/fabrik';
import { MINED, playChapters } from '@brett-und-blatt/fabrik/testing';
import { MATERIALS, UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { digPlace } from '../src/graben';
import { VORKOMMEN, lagerPunkte, type VorkommenStufe } from '../src/vorkommen';
import { buildWelt } from '../src/welt';

/*
 * Wie weit reichen die Lager (Masterplan V4)? Der Testspieler der Fabrik sagt, was gebraucht wird, das Gelände, was sich holen lässt:
 * Was unter Wegen, Bauten und Wasser liegt, zählt nicht mit. `FABRIK_BERICHT=1` gibt die Tabelle aus (`scripts/testspieler.mjs`).
 */
const { mayChange } = digPlace(buildWelt());

/** Waren je Stoff und Stufe, die frei liegen. */
function free(stage: VorkommenStufe): Goods {
  const out: Goods = {};
  for (const v of VORKOMMEN.filter((o) => o.stufe === stage)) {
    let units = 0;
    for (const { i, j, dicke } of lagerPunkte(v)) if (mayChange!(i, j)) units += dicke;
    const ware = MATERIALS.find((m) => m.id === v.stoff)!.ware as WareKey;
    expect(WARE[ware], v.id).toBeDefined();
    out[ware] = (out[ware] ?? 0) + Math.round(units / UNITS_PER_WARE);
  }
  return out;
}

const [start, middle, large] = (['start', 'mittel', 'gross'] as const).map(free) as [Goods, Goods, Goods];
const { chapters, ranOut } = playChapters({ reserves: start });
const taken = (chapter: number, ware: WareKey): number => chapters[chapter - 1]!.taken[ware] ?? 0;

describe('Reichweite der Lager', () => {
  it('Lehm und Sand im Startgebiet reichen bis Ende von Kapitel 3, das Erz gehört erst zu Kapitel 4', () => {
    if (process.env.FABRIK_BERICHT) {
      console.log(['Ware             Start  mittel   groß | gebraucht bis Ende von Kapitel 1 bis 8 | Startlager leer', ...MINED.map((ware) => {
        const out = ranOut[ware];
        return `${ware.padEnd(14)} ${[start, middle, large].map((g) => String(g[ware] ?? 0).padStart(7)).join('')} | ${chapters.map((c) => String(c.taken[ware] ?? 0).padStart(6)).join(' ')} | ${out && start[ware] ? `Kapitel ${out.chapter}, nach ${out.hours.toFixed(1).replace('.', ',')} h` : '-'}`;
      })].join('\n'));
    }
    for (const ware of ['clay', 'river-sand'] as const) expect(start[ware], ware).toBeGreaterThan(taken(3, ware));
    expect(taken(3, 'bog-iron')).toBe(0);
  });

  it('danach muss man weiterziehen: Kalk, Sand und Erz gehen in Kapitel 4 spätestens aus', () => {
    for (const ware of ['limestone', 'river-sand', 'bog-iron'] as const) expect(start[ware], ware).toBeLessThan(taken(4, ware));
  });

  it('Kalk reicht heute nur bis in die Mitte von Kapitel 3', () => {
    // Bekannte Lücke: Rund ein Achtel des Lagers liegt unter Wegen. Der Vorschlag dazu steht in docs/spiele/fabrik.md.
    expect(ranOut.limestone?.chapter).toBe(3);
    expect(start.limestone! / taken(3, 'limestone')).toBeCloseTo(0.61, 1);
  });

  it('die mittleren Lager tragen dann Kapitel 4 und 5, beim Kalk hilft in Kapitel 5 der Albtrauf aus', () => {
    for (const ware of ['clay', 'river-sand', 'bog-iron'] as const) expect(start[ware]! + middle[ware]!, ware).toBeGreaterThan(taken(5, ware));
    expect(start.limestone! + middle.limestone!).toBeGreaterThan(taken(4, 'limestone'));
  });
});
