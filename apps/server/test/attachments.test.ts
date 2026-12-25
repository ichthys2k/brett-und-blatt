import { describe, expect, it } from 'vitest';
import { BUILD_SITE_MAX_PER_SENDER, BUILD_SITE_MAX_SOCKETS, buildSiteAccepts, buildSiteHello, buildSiteWatcherAccepts, decodePath, tournamentHelloAttachment, OPEN_LIST_MAX_PER_SENDER, OPEN_LIST_MAX_SOCKETS, openListAccepts, partyAccepts } from '../src/attachments';

describe('Anhang einer Turnier-Verbindung', () => {
  it('die Anmeldung behält den gemerkten Absender', () => {
    const hello = { token: 'kennung-0123456789', name: 'Anna', avatar: '🦊' };
    expect(tournamentHelloAttachment({ token: null, sender: 'absender-1' }, hello)).toEqual({ ...hello, sender: 'absender-1' });
    // Auch eine zweite Anmeldung auf derselben Verbindung.
    expect(tournamentHelloAttachment({ token: 'alt', name: 'Alt', avatar: '🐻', sender: 'absender-1' }, { ...hello, name: 'Neu' }).sender).toBe('absender-1');
  });

  it('ohne gemerkten Absender bleibt das Feld weg', () => {
    const hello = { token: 'kennung-0123456789', name: 'Anna', avatar: '🦊' };
    expect(tournamentHelloAttachment(null, hello)).toEqual(hello);
    expect(tournamentHelloAttachment({ token: null, sender: 7 }, hello)).toEqual(hello);
  });
});

describe('Verbindungen zur gemeinsamen Baustelle', () => {
  it('ein Absender belegt nur einen Teil der Plätze', () => {
    expect(buildSiteAccepts(0, 0)).toBe(true);
    expect(buildSiteAccepts(BUILD_SITE_MAX_PER_SENDER, BUILD_SITE_MAX_PER_SENDER)).toBe(false);
    // Andere Absender kommen daneben weiter hinein, bis die Gesamtgrenze erreicht ist.
    expect(buildSiteAccepts(BUILD_SITE_MAX_PER_SENDER, 0)).toBe(true);
    expect(buildSiteAccepts(BUILD_SITE_MAX_SOCKETS, 0)).toBe(false);
    // Eine Schulklasse hinter einer Adresse passt hinein.
    expect(BUILD_SITE_MAX_PER_SENDER).toBeGreaterThanOrEqual(40);
    expect(BUILD_SITE_MAX_PER_SENDER * 4).toBeLessThan(BUILD_SITE_MAX_SOCKETS);
  });
});

describe('Pfadteile', () => {
  it('fehlerhaft kodierte Teile ergeben den leeren Text', () => {
    expect(decodePath('%F0%9F%8D%95')).toBe('🍕');
    expect(decodePath('ABCD')).toBe('ABCD');
    expect(decodePath('%E0%A4%A')).toBe('');
  });
});

describe('Anmeldung an der gemeinsamen Baustelle', () => {
  it('den Stand gibt es einmal, ein zweites Mal nur beim Wechsel zum Bauen', () => {
    expect(buildSiteHello({ greeted: false, builder: false }, false)).toBe(true);
    expect(buildSiteHello({ greeted: true, builder: false }, false)).toBe(false);
    expect(buildSiteHello({ greeted: true, builder: false }, true)).toBe(true);
    expect(buildSiteHello({ greeted: true, builder: true }, true)).toBe(false);
  });

  it('Zusehende lassen Plätze für Bauende frei', () => {
    expect(buildSiteWatcherAccepts(BUILD_SITE_MAX_SOCKETS - 25, 24)).toBe(true);
    expect(buildSiteWatcherAccepts(BUILD_SITE_MAX_SOCKETS - 24, 24)).toBe(false);
  });
});

describe('Verbindungen zur Liste offener Runden und zur Party', () => {
  it('die Liste begrenzt je Absender und insgesamt', () => {
    expect(openListAccepts(0, 0)).toBe(true);
    expect(openListAccepts(100, OPEN_LIST_MAX_PER_SENDER)).toBe(false);
    expect(openListAccepts(OPEN_LIST_MAX_SOCKETS, 0)).toBe(false);
    expect(OPEN_LIST_MAX_PER_SENDER).toBeGreaterThanOrEqual(40);
  });

  it('eine Party nimmt ein Mehrfaches ihrer Plätze an', () => {
    expect(partyAccepts(15, 6)).toBe(true);
    expect(partyAccepts(16, 6)).toBe(false);
  });
});
