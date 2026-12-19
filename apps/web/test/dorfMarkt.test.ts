import { describe, expect, it } from 'vitest';
import { STAENDE } from '../../../packages/worlds/dorf/src/karte';
import releaseDates from '../src/lib/releaseDates.json';
import { gameInfos } from '../src/lib/modules';
import { heuteKurz, heuteZeilen, neuesteSpiele, ortAuskunft } from '../src/lib/dorfMarkt';

const order = { id: 'x', text: 'Der Ausrufer ruft', task: 'Spiele 2 Partien' } as never;

describe('Marktplatz-Leben (D4 #1905)', () => {
  it('baut die Zeilen „Heute“ und lässt Leeres weg', () => {
    const z = heuteZeilen({ herald: { order, paid: false }, neu: ['A', 'B'], tische: ['Mühle (Brettspiele)'], portale: ['Gipfelhüpfer'] });
    expect(z.map((x) => x.id)).toEqual(['auftrag', 'neu', 'tische', 'portale']);
    expect(heuteZeilen({ herald: null, neu: [], tische: [], portale: [] })).toEqual([]);
    expect(heuteZeilen({ herald: { order, paid: true }, neu: [], tische: [], portale: [] })[0]!.text).toMatch(/erledigt/);
    expect(heuteKurz(z)).toContain('Neu: A, B');
    expect(heuteKurz([])).toMatch(/keine Neuigkeiten/);
  });

  it('nennt die drei jüngsten angebotenen Spiele mit Datum', () => {
    const neu = neuesteSpiele(gameInfos, releaseDates);
    expect(neu).toHaveLength(3);
    const infos = [
      { id: 'a', name: 'Alt' },
      { id: 'b', name: 'Mitte' },
      { id: 'c', name: 'Neu' },
      { id: 'd', name: 'Entwurf', draft: true },
      { id: 'e', name: 'Ohne Datum' },
    ];
    expect(neuesteSpiele(infos as never, { a: '2026-01-01', b: '2026-02-01', c: '2026-03-01', d: '2026-04-01' }, 2)).toEqual(['Neu', 'Mitte']);
  });

  it('gibt Auskunft zu Spiegel, Rathaus, Brett und jedem Stand (Kauf am Stand, kein Tausch unter Spielern)', () => {
    const z = heuteZeilen({ herald: null, neu: ['A'], tische: [], portale: [] });
    expect(ortAuskunft('spiegel', z)!.actions[0]!.id).toBe('spiegel');
    expect(ortAuskunft('rathaus', z)!.actions[0]!.id).toBe('questbuch');
    expect(ortAuskunft('brett', z)!.text).toContain('Neu: A');
    for (const s of STAENDE) {
      const a = ortAuskunft(`stand-${s.id}`, z)!;
      expect(a.actions).toHaveLength(1);
      expect(a.actions[0]!.id).toMatch(/^laden:[a-z]+$/);
      // Händler am Stand ja (Kauf mit Backzeit zu festen Preisen), Tausch oder Handel unter Spielern nie anbieten.
      expect(a.actions[0]!.label).toMatch(/kaufen/);
      expect(a.actions[0]!.label).not.toMatch(/tauschen|handeln/i);
    }
    expect(ortAuskunft('buehne', z)).toBeNull();
  });
});
