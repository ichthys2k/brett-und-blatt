import type { OpenRoomListing } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { PORTALE } from '../../../packages/worlds/dorf/src/karte';
import { threeDGames } from '../src/lib/dreiD';
import { PORTAL_ZIELE_GEPRUEFT, portalSlot, portalSpielende, portalText, portalZiele, portalZuordnung } from '../src/lib/dorfPortale';

let n = 0;
function room(over: Partial<OpenRoomListing>): OpenRoomListing {
  n += 1;
  return { code: `P${n}`, gameId: 'x', gameName: 'x', gameEmoji: 'x', hostName: 'Fuchs 1', hostAvatar: '🦊', totalSeats: 8, filledSeats: 1, createdAt: n, updatedAt: n, ...over };
}

describe('Portale im Dorf (D3 #1897)', () => {
  it('leitet die Ziele aus den 3D-Spielen ab, ohne das Dorf selbst und nur geprüfte', () => {
    const ids = portalZiele(threeDGames()).map((g) => g.id);
    expect(ids).not.toContain('dorf');
    expect(ids).toEqual(expect.arrayContaining(['gipfelhuepfer', 'rumpelpfad', 'bewegungslabor', 'brezelbach-3d']));
    for (const id of ids) expect(PORTAL_ZIELE_GEPRUEFT).toContain(id);
    // eine nicht geprüfte Welt wird nicht angeboten
    const fremd = { ...threeDGames()[0]!, id: 'neue-welt' };
    expect(portalZiele([fremd])).toEqual([]);
  });

  it('belegt jeden Torbogen mit einem anderen Ziel und wechselt täglich reihum', () => {
    const ziele = portalZiele(threeDGames());
    expect(ziele.length).toBeGreaterThan(PORTALE.length);
    const gesehen = new Set<string>();
    for (let slot = 0; slot < ziele.length; slot += 1) {
      const heute = portalZuordnung(ziele, slot);
      expect(heute.length).toBe(PORTALE.length);
      expect(new Set(heute.map((g) => g.id)).size, `Tag ${slot}`).toBe(PORTALE.length);
      for (const g of heute) gesehen.add(g.id);
    }
    expect(gesehen.size).toBe(ziele.length);
    expect(portalZuordnung(ziele, 5)).toEqual(portalZuordnung(ziele, 5));
    expect(portalZuordnung(ziele, 0).map((g) => g.id)).not.toEqual(portalZuordnung(ziele, 1).map((g) => g.id));
    expect(portalSlot(Date.UTC(2026, 11, 18, 23, 59))).toBe(portalSlot(Date.UTC(2026, 11, 18, 0, 1)));
  });

  it('bleibt bei wenigen Zielen fest und übersteht eine leere Liste', () => {
    expect(portalZuordnung(['a', 'b'], 7)).toEqual(['a', 'b']);
    expect(portalZuordnung([], 3)).toEqual([]);
    expect(portalZuordnung(['a', 'b', 'c', 'd'], -1).length).toBe(3);
  });

  it('zählt Leute in offenen Runden des Ziels und fällt sonst auf die Spielerzahl zurück', () => {
    const rooms = [room({ hub: 'gipfelhuepfer', filledSeats: 2 }), room({ hub: 'gipfelhuepfer', filledSeats: 1 }), room({ hub: 'rumpelpfad', filledSeats: 4 }), room({ gameId: 'chess' })];
    expect(portalSpielende(rooms, 'gipfelhuepfer')).toBe(3);
    expect(portalSpielende(null, 'gipfelhuepfer')).toBeNull();
    const g = { id: 'gipfelhuepfer', meta: '3D-Jump’n’Run · 1–8 Spieler', online: true };
    expect(portalText(g, rooms)).toBe('3D-Jump’n’Run · 1–8 Spieler · 3 Personen an offenen Tischen');
    expect(portalText(g, null)).toBe(g.meta);
    expect(portalText(g, [])).toBe(g.meta);
    expect(portalText({ ...g, online: false }, rooms)).toBe(g.meta);
  });
});
