import { JOURNAL_DAYS } from '@brett-und-blatt/werkort';
import { LEAD } from '@brett-und-blatt/werkort/live';
import { describe, expect, it } from 'vitest';
import { LEAD_ID, SPANS, areaLabel, personMeta, personName, revertText, type CityPerson } from '../src/lib/cityLead';

const mia: CityPerson = { who: '0a1b2c3d', name: 'Mia', places: 1, last: 1_800_000_000_000, place: 'Kalkberg', until: 0 };

describe('Ansicht der Leitung in der gemeinsamen Stadt', () => {
  it('nennt Person, Umfang, Ort und Sperre in Worten', () => {
    expect(personMeta(mia, mia.last)).toMatch(/^1 Stelle · meist bei Kalkberg · zuletzt .+ Uhr$/);
    expect(personMeta({ ...mia, places: 1234, until: mia.last + 1 }, mia.last)).toMatch(/^Bausperre bis .+ Uhr · 1\.234 Stellen/);
    expect(personMeta({ ...mia, places: 0, last: 0, place: null }, mia.last)).toBe('Hat in dieser Zeit nichts verändert');
    expect([mia, { ...mia, name: null }, { ...mia, who: LEAD_ID, name: null }].map((p) => personName(p))).toEqual(['Mia', 'Nicht mehr dabei', 'Zurückgenommen von der Leitung']);
    expect(personName({ ...mia, name: null }, 'offen')).toBe('Ohne Namen (0a1b2c3d)');
  });

  it('nennt je Gebiet den Umfang', () => {
    expect(areaLabel({ place: 'Kalkberg', places: 1200 })).toBe('Kalkberg (1.200 Stellen)');
  });

  it('sagt vor dem Zurücknehmen, was bleibt', () => {
    expect(revertText({ places: 1, kept: 0 })).toMatch(/^1 Stelle wird wieder so, wie sie vorher war\. Was schon/);
    expect(revertText({ places: 5, kept: 2 })).toMatch(/^5 Stellen werden .+ waren\. 2 Stellen bleiben, weil/);
  });

  it('kennt die Leitung und die Frist wie der Server', () => {
    expect(LEAD_ID).toBe(LEAD);
    expect(SPANS.month.ms).toBe(JOURNAL_DAYS * 86_400_000);
  });
});
