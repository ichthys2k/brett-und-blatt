import { describe, expect, it } from 'vitest';
import { CHAPTERS, FARM_WARES, SPOIL_WARES, WARES } from '../src';
import type { WareKey } from '../src';
import type { Goods } from '../src';
import { TRADE } from '../src/techbaum';
import { formatReport, machinesFor, playChapters } from '../src/testing/player';

describe('Testspieler', () => {
  let cached: ReturnType<typeof playChapters> | undefined;
  const played = (): ReturnType<typeof playChapters> => (cached ??= playChapters());

  it('plant Gebäude aus den Lieferraten', () => {
    expect(machinesFor({ board: 4, limestone: 4 }, 1)).toEqual({ board: 1, wood: 1 });
    expect(machinesFor({ limestone: 4 }, 2)).toEqual({ limestone: 1 });
  });

  it('schafft alle Kapitel aus leerem Lager und hält dabei die Regeln', () => {
    const { chapters, faults } = played();
    // `FABRIK_BERICHT=1` gibt den Bericht aus (`scripts/testspieler.mjs`).
    if (process.env.FABRIK_BERICHT) console.log(formatReport(played()));
    expect(faults).toEqual([]);
    expect(chapters.map((c) => c.chapter)).toEqual(CHAPTERS.map((c) => c.chapter));
  });

  it('baut Kalkstein in Kapitel 1 nur von Hand ab', () => {
    const [first] = played().chapters;
    // 240 fürs erste Haus und 5 fürs Steinwerkzeug.
    expect(first!.byHand).toEqual({ limestone: 65 });
  });

  it('holt Fernwaren erst ab Kapitel 5', () => {
    for (const c of played().chapters) {
      const got = Object.keys(c.far);
      if (c.chapter <= 4) expect(got, `Kapitel ${c.chapter}`).toEqual([]);
      for (const ware of got) expect(TRADE.wares).toContain(ware);
    }
    expect(Object.keys(played().chapters[4]!.far)).toEqual(['copper-ore']);
    // Der Sand der Wüste kommt aus der Sandgrube, nicht über den Handel.
    expect(played().made['quartz-sand']).toBeGreaterThan(0);
  });

  it('stellt jede Ware her und verbraucht jede', () => {
    const { made, used } = played();
    const missing = (list: Goods): string[] => WARES.filter((w) => !FARM_WARES.includes(w.key as WareKey) && !SPOIL_WARES.includes(w.key as WareKey) && !list[w.key as keyof Goods]).map((w) => w.key);
    expect(missing(made)).toEqual([]);
    expect(missing(used)).toEqual([]);
  });
});
