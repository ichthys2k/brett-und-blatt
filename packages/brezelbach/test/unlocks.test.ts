import { describe, expect, it } from 'vitest';
import { BREZELBACH_FEATURES, BUILDINGS, bookReward, buy, click, createBrezelbach, revealedBuildings, unlockedFeatures, type BrezelbachState } from '../src';

/** Ein Dorf mit `earned` gebackenen Brezeln und den gekauften Gebäuden, ohne Ausgaben. */
const village = (earned: number, bought: BrezelbachState['devices'][string]['bought'] = {}, extra: Partial<BrezelbachState['devices'][string]> = {}): BrezelbachState => ({
  version: 1,
  devices: { a: { earned, spent: 0, clicks: 0, bought, lastTick: 0, days: {}, ...extra } },
  credited: [],
});

describe('Einstieg ohne Überforderung (#1029)', () => {
  it('ein neues Dorf zeigt nur Backstube und Gebäude, dazu den Hinweis für Umsteiger', () => {
    expect([...unlockedFeatures(createBrezelbach())]).toEqual(['importHint']);
  });

  it('die erste Mutschel allein schaltet noch nichts frei', () => {
    let s = createBrezelbach();
    for (let i = 0; i < 5; i++) s = click(s, 'a', 1000 + i);
    expect([...unlockedFeatures(s)]).toEqual(['importHint']);
  });

  it('das erste Gebäude bringt nur Ausrufer und Backzeit', () => {
    let s = createBrezelbach();
    for (let i = 0; i < 10; i++) s = click(s, 'a', 1000 + i);
    s = buy(s, 'a', 'dough-bowl');
    expect([...unlockedFeatures(s)].sort()).toEqual(['earn', 'herald', 'importHint']);
  });

  it('danach Schritt für Schritt: Bewohner, Backbuch mit Stempeln, Feste', () => {
    const at = (earned: number) => unlockedFeatures(village(earned, { 'dough-bowl': 1 }, { clicks: 10 }));
    expect(at(59).has('residents')).toBe(false);
    expect(at(60).has('residents')).toBe(true);
    expect(at(99).has('book')).toBe(false);
    expect(at(100).has('book')).toBe(true);
    expect(at(100).has('stamps')).toBe(true);
    expect(at(199).has('fests')).toBe(false);
    expect(at(200).has('fests')).toBe(true);
    expect(at(200).has('advent')).toBe(true);
    // Ohne Gebäude ziehen noch keine Bewohner ein, auch mit vielen Brezeln.
    expect(unlockedFeatures(village(500)).has('residents')).toBe(false);
  });

  it('Gebäck und Hof folgen nach gebackenen Mutscheln', () => {
    expect(unlockedFeatures(village(200, { oven: 1 })).has('treats')).toBe(true);
    expect(unlockedFeatures(village(500)).has('treats')).toBe(true);
    expect(unlockedFeatures(village(1000)).has('hof')).toBe(true);
    expect(unlockedFeatures(village(1000)).has('importHint')).toBe(false);
  });

  it('die erste Partie zeigt den Hof und das Backbuch sofort', () => {
    const s = bookReward(createBrezelbach(), 'a', { sessionId: 'p1', gameId: 'chess', seconds: 60, pretzels: 5, now: 1000 });
    const f = unlockedFeatures(s);
    expect(f.has('hof')).toBe(true);
    expect(f.has('book')).toBe(true);
    expect(f.has('earn')).toBe(true);
  });

  it('die goldene Mutschel wird erklärt, sobald eine abgeholt wurde', () => {
    expect(unlockedFeatures(village(10, {}, { goldenCount: 1 })).has('golden')).toBe(true);
  });

  it('nach dem Stadtrecht ist alles frei, ohne den Hinweis für Umsteiger', () => {
    const s = village(0, {}, { rank: 1 });
    const f = unlockedFeatures(s);
    expect(f.size).toBe(BREZELBACH_FEATURES.length - 1);
    expect(f.has('importHint')).toBe(false);
  });

  it('wer schon etwas gesammelt hat, sieht die Sammlung', () => {
    expect(unlockedFeatures(village(0, {}, { fest: { ostern: 1 } })).has('fests')).toBe(true);
    expect(unlockedFeatures(village(0, {}, { crib: 1 })).has('advent')).toBe(true);
    expect(unlockedFeatures(village(0, {}, { treats: 1 })).has('treats')).toBe(true);
  });
});

describe('Sichtbare Gebäude (#1029)', () => {
  it('am Anfang die Teigschüssel und ein Umriss', () => {
    const r = revealedBuildings(createBrezelbach());
    expect(r.shown.map((b) => b.id)).toEqual(['dough-bowl']);
    expect(r.teaser?.id).toBe('oven');
  });

  it('ein Gebäude wird sichtbar, sobald die Hälfte seines Grundpreises gebacken ist', () => {
    expect(revealedBuildings(village(59)).shown.length).toBe(1);
    expect(revealedBuildings(village(60)).shown.map((b) => b.id)).toEqual(['dough-bowl', 'oven']);
    expect(revealedBuildings(village(60)).teaser?.id).toBe('pretzel-shop');
  });

  it('gekaufte Gebäude bleiben sichtbar, auch wenn wenig gebacken wurde', () => {
    expect(revealedBuildings(village(0, { mill: 1 })).shown.map((b) => b.id)).toEqual(['dough-bowl', 'oven', 'pretzel-shop', 'mill']);
  });

  it('am Ende gibt es keinen Umriss mehr', () => {
    const r = revealedBuildings(village(1e30));
    expect(r.shown.length).toBe(BUILDINGS.length);
    expect(r.teaser).toBeNull();
  });
});
