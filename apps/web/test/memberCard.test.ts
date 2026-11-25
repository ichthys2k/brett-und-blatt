import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rescueCodeFromQr } from '../src/lib/memberCard';
import { forgetOrg, loadAllOrgEntries, loadOrgs, rememberOrg } from '../src/lib/orgServer';
import { mergeKnownClasses } from '../src/lib/classes';

describe('Mitglied per Karte eintragen (#816)', () => {
  it('liest den Rettungscode aus dem QR-Code der Rettungs- und Klassenkarte', () => {
    expect(rescueCodeFromQr('https://spiele.lipponer.de/#/rettung/ABCD2345EFGH6789')).toBe('ABCD2345EFGH6789');
    expect(rescueCodeFromQr('  http://localhost:5173/#/rettung/abcd-2345-efgh-6789 ')).toBe('ABCD2345EFGH6789');
    expect(rescueCodeFromQr('ABCD-2345-EFGH-6789')).toBe('ABCD2345EFGH6789');
  });

  it('verwirft andere QR-Codes', () => {
    expect(rescueCodeFromQr('https://spiele.lipponer.de/#/raum/%F0%9F%A6%8A')).toBeNull();
    expect(rescueCodeFromQr('https://spiele.lipponer.de/#/rettung/ZU-KURZ')).toBeNull();
    expect(rescueCodeFromQr('https://spiele.lipponer.de/#/rettung/%E0%A4')).toBeNull();
    expect(rescueCodeFromQr('')).toBeNull();
    expect(rescueCodeFromQr(`${'x'.repeat(400)}#/rettung/ABCD2345EFGH6789`)).toBeNull();
  });
});

describe('Merkliste der Gruppen reist mit dem Pass (#816)', () => {
  let store: Record<string, string> = {};
  beforeEach(() => {
    store = {};
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => void (store[k] = v),
        removeItem: (k: string) => void delete store[k],
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('Verlassen hinterlässt einen Löschvermerk, Wiederkommen hebt ihn auf', () => {
    rememberOrg({ code: '🦊🦊🦊🦊🦊🦊', name: 'SV Beispiel' });
    expect(loadOrgs()).toEqual([expect.objectContaining({ code: '🦊🦊🦊🦊🦊🦊', name: 'SV Beispiel' })]);
    forgetOrg('🦊🦊🦊🦊🦊🦊');
    expect(loadOrgs()).toEqual([]);
    expect(loadAllOrgEntries()[0]).toMatchObject({ code: '🦊🦊🦊🦊🦊🦊', removed: true });
    rememberOrg({ code: '🦊🦊🦊🦊🦊🦊', name: 'SV Beispiel' });
    expect(loadOrgs()).toHaveLength(1);
  });

  it('ein von der Leitung eingetragener Eintrag kommt beim Zusammenführen dazu', () => {
    const local = [{ code: '🐶🐶🐶🐶🐶🐶', name: 'Schach-AG', at: 10 }];
    const remote = [{ code: '🦊🦊🦊🦊🦊🦊', name: 'SV Beispiel', at: 20 }];
    expect(mergeKnownClasses(remote, local).map((o) => o.code).sort()).toEqual(['🐶🐶🐶🐶🐶🐶', '🦊🦊🦊🦊🦊🦊'].sort());
  });

  it('ältere Einträge ohne Zeitstempel bleiben lesbar', () => {
    window.localStorage.setItem('brett-und-blatt:organisationen', JSON.stringify([{ code: '🐸🐸🐸🐸🐸🐸', name: 'Alt' }, { nonsense: true }]));
    expect(loadOrgs()).toEqual([{ code: '🐸🐸🐸🐸🐸🐸', name: 'Alt' }]);
  });
});
