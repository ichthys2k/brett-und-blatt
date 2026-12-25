import { describe, expect, it } from 'vitest';
import { BUILD_SITE_MAX_PER_SENDER, BUILD_SITE_MAX_SOCKETS, buildSiteAccepts, decodePath, tournamentHelloAttachment } from '../src/attachments';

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
