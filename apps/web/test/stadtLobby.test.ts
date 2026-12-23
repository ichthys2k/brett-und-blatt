import type { OpenRoomListing } from '@brett-und-blatt/online';
import { ORTE, ankunftVon, ortMitId, tischSpiel } from '@brett-und-blatt/world-mutschelbach';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PARTY_FOLLOW_MS, inDerStadt, partyFollow } from '../src/lib/partyFollow';
import { STADT_ANKUNFT_KEY, ankunftNehmen } from '../src/lib/mutschelbachPortale';
import { stadtFensterAnkunft, stadtFensterFuer, stadtOrtAuskunft } from '../src/lib/stadtOrte';
import { STADT_ADRESSE, STADT_RUECKWEG_KEY, stadtRueckwegMerken } from '../src/lib/stadtRueckweg';
import { tischOrtVonSpiel, tischZaehlWelten, tischeVerteilen, wartendeTische } from '../src/lib/stadtTische';
import { tafelTurniere } from '../src/lib/stadtTurniere';
import type { KnownTournament } from '../src/lib/storage';
import { WORLD_RETURN_KEY } from '../src/console/ConsoleFrame';

function runde(code: string, extra: Partial<OpenRoomListing> = {}): OpenRoomListing {
  return { code, gameId: 'x', gameName: `Turnier ${code}`, gameEmoji: 'x', hostName: 'Anna', hostAvatar: 'x', totalSeats: 8, filledSeats: 2, createdAt: 1, updatedAt: 1, ...extra };
}

describe('Tische der Stadt (Paket D1, #2161)', () => {
  it('findet zu jedem Tisch das Spiel und über das Spiel wieder einen Tisch', () => {
    const jetzt = Date.UTC(2026, 11, 21, 12);
    const tische = ORTE.filter((o) => o.art === 'tisch');
    expect(tische).toHaveLength(12);
    for (const tisch of tische) {
      const spiel = tischSpiel(tisch, jetzt);
      const ort = tischOrtVonSpiel(spiel, jetzt);
      expect(ort, spiel).not.toBeNull();
      // Ein Spiel kann an mehreren Tischen liegen; der gefundene Tisch zeigt dasselbe Spiel und hat einen Ankunftspunkt.
      expect(tischSpiel(ortMitId(ort!)!, jetzt)).toBe(spiel);
      expect(ankunftVon(ort!)).not.toBeNull();
    }
  });

  it('kennt kein Spiel, das an keinem Tisch liegt', () => {
    expect(tischOrtVonSpiel('gibt-es-nicht')).toBeNull();
  });

  it('zählt Tische der Stadt auch für die Dorftisch-Quest, andere Welten nur für sich', () => {
    expect(tischZaehlWelten('mutschelbach')).toEqual(['mutschelbach', 'dorf']);
    expect(tischZaehlWelten('dorf')).toEqual(['dorf']);
  });
});

describe('Wartende Tische an freien Plätzen der Stadt', () => {
  const jetzt = Date.UTC(2026, 11, 21, 12);
  const tische = ORTE.filter((o) => o.art === 'tisch');
  const heute = tischSpiel(tische[0]!, jetzt);
  const wartet = (code: string, createdAt: number, gameId = heute) => ({ code, gameId, createdAt });

  it('nimmt nur offene, freie, ungebundene öffentliche Tische', () => {
    const rooms = [
      runde('A'),
      runde('B', { running: true }),
      runde('C', { filledSeats: 8 }),
      runde('D', { tournament: true }),
      runde('E', { hub: 'rumpelpfad' }),
      runde('F', { table: { stadt: 1, ort: 'tisch-brett-1' } }),
    ];
    expect(wartendeTische(rooms).map((r) => r.code)).toEqual(['A']);
  });

  it('setzt den Tisch an den Platz mit seinem Spiel, unabhängig von der Reihenfolge der Liste', () => {
    const liste = [wartet('AAAA', 1), wartet('BBBB', 2), wartet('CCCC', 3)];
    const erst = tischeVerteilen(liste, new Set(), jetzt);
    expect(tischeVerteilen([...liste].reverse(), new Set(), jetzt)).toEqual(erst);
    const ort = Object.keys(erst).find((o) => erst[o]!.code === 'AAAA')!;
    expect(tischSpiel(ortMitId(ort)!, jetzt)).toBe(heute);
    expect(Object.keys(erst)).toHaveLength(3);
  });

  it('belegt keinen besetzten Platz und verschiebt Ältere nicht, wenn Neue dazukommen', () => {
    const belegt = new Set([tische[0]!.id]);
    const eins = tischeVerteilen([wartet('AAAA', 1)], belegt, jetzt);
    const zwei = tischeVerteilen([wartet('AAAA', 1), wartet('BBBB', 2)], belegt, jetzt);
    expect(zwei).toMatchObject(eins);
    expect(Object.keys(zwei)).not.toContain(tische[0]!.id);
  });

  it('lässt ausgeschlossene Spiele und überzählige Tische nur in der Liste', () => {
    expect(tischeVerteilen([wartet('AAAA', 1, 'poker'), wartet('BBBB', 2, 'scrabble')], new Set(), jetzt)).toEqual({});
    const viele = Array.from({ length: 15 }, (_, i) => wartet(`R${i}`, i));
    const plaetze = Object.values(tischeVerteilen(viele, new Set(), jetzt)).map((t) => t.code);
    expect(plaetze).toHaveLength(12);
    expect(plaetze).not.toContain('R12');
  });
});

describe('Rückweg und Ankunft (Paket D1)', () => {
  beforeEach(() => {
    const speicher = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => speicher.get(k) ?? null,
      setItem: (k: string, v: string) => void speicher.set(k, v),
      removeItem: (k: string) => void speicher.delete(k),
    });
  });

  it('nutzt denselben Schlüssel wie die Konsole', () => {
    expect(STADT_RUECKWEG_KEY).toBe(WORLD_RETURN_KEY);
    expect(STADT_ANKUNFT_KEY).toBe('brett-und-blatt:stadt-ankunft');
  });

  it('merkt die Stadt als Rückweg und den Ankunftsort, lesbar genau einmal', () => {
    stadtRueckwegMerken('ort-rathaus', '#/welt/mutschelbach?x=1');
    expect(sessionStorage.getItem(STADT_RUECKWEG_KEY)).toBe('#/welt/mutschelbach');
    expect(ankunftNehmen()).toBe('ort-rathaus');
    expect(ankunftNehmen()).toBeNull();
  });

  it('fällt auf die Stadt zurück, wenn man nicht in einer Welt steht', () => {
    stadtRueckwegMerken(null, '#/spiele');
    expect(sessionStorage.getItem(STADT_RUECKWEG_KEY)).toBe(STADT_ADRESSE);
    expect(ankunftNehmen()).toBeNull();
  });
});

describe('Fenster der Orte (Paket D1)', () => {
  it('öffnet für Rathaus und Turniertafel Fenster, für die übrigen Orte nicht', () => {
    expect(stadtFensterFuer('rathaus', 'party')).toEqual({ art: 'rathaus', abschnitt: 'party' });
    expect(stadtFensterFuer('rathaus', 'runden')).toEqual({ art: 'rathaus', abschnitt: 'runden' });
    expect(stadtFensterFuer('rathaus', 'turniere')).toEqual({ art: 'rathaus', abschnitt: 'turniere' });
    expect(stadtFensterFuer('rathaus', 'questbuch')).toEqual({ art: 'rathaus', abschnitt: 'questbuch' });
    expect(stadtFensterFuer('turniertafel', 'turniere')).toEqual({ art: 'turniertafel' });
    expect(stadtFensterFuer('brett', 'heute')).toBeNull();
    // Das Brett bietet zuerst die Gesuche, dann den Ausrufer; beides öffnet kein Stadtfenster.
    expect(stadtOrtAuskunft('brett', [])!.actions).toEqual([
      { id: 'gesuche', label: 'Gesuche ansehen' },
      { id: 'heute', label: 'Ausrufer' },
    ]);
    expect(stadtFensterFuer('brett', 'gesuche')).toBeNull();
    expect(stadtFensterFuer('laden', 'laden:hut')).toBeNull();
    expect(stadtFensterFuer('spiegel', 'spiegel')).toBeNull();
  });

  it('öffnet für jede Aktion, die die Orte anbieten, ein Fenster, wo es eins geben soll', () => {
    for (const ort of ['rathaus', 'turniertafel']) {
      for (const a of stadtOrtAuskunft(ort, [])!.actions) expect(stadtFensterFuer(ort, a.id), `${ort}:${a.id}`).not.toBeNull();
    }
  });

  it('lässt nach einer ganzen Seite am Ort des Fensters ankommen', () => {
    for (const art of ['rathaus', 'turniertafel'] as const) expect(ortMitId(stadtFensterAnkunft(art)), art).not.toBeNull();
  });
});

describe('Turniere an der Tafel (Paket D1)', () => {
  const bekannt: KnownTournament[] = [
    { code: 'AAAA', name: 'Fertig', phase: 'finished' },
    { code: 'BBBB', name: 'Läuft', phase: 'running', leader: true },
    { code: 'CCCC', name: 'Archiviert', archived: true },
    { code: 'LOKAL-ABC123', name: 'Vor Ort' },
    { code: 'DDDD', name: 'Anmeldung', phase: 'signup' },
  ];

  it('zeigt eigene Turniere, laufende zuerst, ohne Archiv und ohne Turniere vor Ort', () => {
    const liste = tafelTurniere(bekannt, null);
    expect(liste.map((t) => t.code)).toEqual(['BBBB', 'DDDD', 'AAAA']);
    expect(liste[0]).toMatchObject({ quelle: 'mein', hinweis: 'Du leitest es' });
  });

  it('ergänzt öffentliche Ausschreibungen ohne Doppelte und ohne ausgeblendete, nie normale Runden', () => {
    const offen = [runde('BBBB', { tournament: true }), runde('EEEE', { tournament: true }), runde('FFFF', { tournament: true }), runde('GGGG')];
    const liste = tafelTurniere(bekannt, offen, ['FFFF']);
    expect(liste.map((t) => t.code)).toEqual(['BBBB', 'DDDD', 'AAAA', 'EEEE']);
    expect(liste.at(-1)).toMatchObject({ quelle: 'offen', phase: 'signup', hinweis: 'Anna · 2/8' });
  });

  it('kommt ohne Liste der offenen Runden aus', () => {
    expect(tafelTurniere([], null)).toEqual([]);
  });
});

describe('Angebot „Mitkommen“ (Paket D1)', () => {
  it('verfällt nach einer Minute und lässt sich ablehnen', () => {
    partyFollow.set({ href: '#/welt/sammelfieber/ABCD', ankunft: 'portal-sammelfieber', ziel: 'in eine Welt' }, 1000);
    expect(partyFollow.current(1000 + PARTY_FOLLOW_MS - 1)?.href).toBe('#/welt/sammelfieber/ABCD');
    expect(partyFollow.current(1000 + PARTY_FOLLOW_MS)).toBeNull();
    partyFollow.clear();
    expect(partyFollow.current(1001)).toBeNull();
  });

  it('bietet es nur Mitgliedern an, die in der Stadt stehen', () => {
    expect(inDerStadt('#/welt/mutschelbach', 'mutschelbach')).toBe(true);
    expect(inDerStadt('#/welt/dorf/ABCD', 'mutschelbach')).toBe(false);
    expect(inDerStadt('#/spiele', 'mutschelbach')).toBe(false);
  });
});
