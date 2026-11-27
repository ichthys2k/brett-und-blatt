import { beforeEach, describe, expect, it, vi } from 'vitest';

// Speicher wie im Browser, damit Einstellung, Klassen-Schalter und Adressüberschreibung echt laufen.
const local = new Map<string, string>();
const session = new Map<string, string>();
const store = (map: Map<string, string>) => ({
  getItem: (k: string) => map.get(k) ?? null,
  setItem: (k: string, v: string) => void map.set(k, v),
  removeItem: (k: string) => void map.delete(k),
});
const location = { search: '', hash: '' };
vi.stubGlobal('window', { localStorage: store(local), sessionStorage: store(session), location, addEventListener() {}, removeEventListener() {} });

const { currentSeasonEvent, seasonEventsEnabled, setSeasonEventsEnabled, testSeasonEvent } = await import('../apps/web/src/lib/seasonEvent');
const { setClassSeasons } = await import('../apps/web/src/lib/classFlags');

const WINTER = new Date(2026, 11, 20, 12);
const SUMMER = new Date(2026, 6, 20, 12);

describe('Jahreszeiten-Event heute (#886)', () => {
  beforeEach(() => {
    local.clear();
    session.clear();
    location.search = '';
    location.hash = '';
  });

  it('folgt dem Kalender', () => {
    expect(currentSeasonEvent(WINTER)).toBe('weihnacht');
    expect(currentSeasonEvent(SUMMER)).toBeNull();
  });

  it('der Pass kann die Events abschalten', () => {
    expect(seasonEventsEnabled()).toBe(true);
    setSeasonEventsEnabled(false);
    expect(seasonEventsEnabled()).toBe(false);
    expect(currentSeasonEvent(WINTER)).toBeNull();
    setSeasonEventsEnabled(true);
    expect(currentSeasonEvent(WINTER)).toBe('weihnacht');
  });

  it('die Leitung einer Klasse des Passes kann sie abschalten', () => {
    local.set('brett-und-blatt:klassen', JSON.stringify([{ code: 'ABC123', name: 'Klasse 6b' }]));
    expect(currentSeasonEvent(WINTER)).toBe('weihnacht');
    setClassSeasons('ABC123', false);
    expect(currentSeasonEvent(WINTER)).toBeNull();
    // eine Klasse, die nicht zum Pass gehört, zählt nicht
    local.set('brett-und-blatt:klassen', JSON.stringify([{ code: 'XYZ999', name: 'Andere' }]));
    expect(currentSeasonEvent(WINTER)).toBe('weihnacht');
    local.set('brett-und-blatt:klassen', JSON.stringify([{ code: 'ABC123', name: 'Klasse 6b' }]));
    setClassSeasons('ABC123', true);
    expect(currentSeasonEvent(WINTER)).toBe('weihnacht');
  });

  it('?saison=weihnacht überschreibt das Datum zum Ausprobieren, ?saison=aus hebt es auf, nichts wird gespeichert', () => {
    expect(currentSeasonEvent(SUMMER)).toBeNull();
    location.hash = '#/brezelbach?saison=weihnacht';
    expect(testSeasonEvent()).toBe('weihnacht');
    expect(currentSeasonEvent(SUMMER)).toBe('weihnacht');
    // später ohne Zusatz in der Adresse: bleibt für die Sitzung
    location.hash = '#/brezelbach';
    expect(currentSeasonEvent(SUMMER)).toBe('weihnacht');
    expect(local.size).toBe(0);
    location.search = '?saison=aus';
    expect(currentSeasonEvent(SUMMER)).toBeNull();
    // auch der Test-Schalter achtet auf die Abschaltung
    location.hash = '#/x?saison=weihnacht';
    setSeasonEventsEnabled(false);
    expect(currentSeasonEvent(SUMMER)).toBeNull();
  });
});
