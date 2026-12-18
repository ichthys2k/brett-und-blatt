import { describe, expect, it } from 'vitest';
import { ROOM_EMOJIS } from '@brett-und-blatt/online';
import { NOTICE_BOARD } from '../src/notices';
import { WORLD_PORTAL_BOARD, WORLD_PORTAL_ENTRIES, worldPortalUrl } from '../src/world-portal';

describe('VR-Taverne Welten-Portal (#1621)', () => {
  it('bietet die drei freigegebenen 3D-Welten an', () => {
    expect(WORLD_PORTAL_ENTRIES.map((e) => e.id)).toEqual(['gipfelhuepfer', 'brezelbach-3d', 'kloetzchenland', 'sammelfieber', 'dorf']);
  });

  it('baut Welt-Links ohne und mit gültigem 4-Bilder-Raumcode', () => {
    expect(worldPortalUrl('gipfelhuepfer', null)).toBe('https://spiele.lipponer.de/#/welt/gipfelhuepfer');
    expect(worldPortalUrl('kloetzchenland', 'ungueltig')).toBe('https://spiele.lipponer.de/#/welt/kloetzchenland');
    const validCode = ROOM_EMOJIS.slice(0, 4).join('');
    expect(worldPortalUrl('brezelbach-3d', validCode, 'https://spiele.lipponer.de')).toBe(
      `https://spiele.lipponer.de/#/welt/brezelbach-3d/${encodeURIComponent(validCode)}`,
    );
  });

  it('überschneidet sich an der linken Wand nicht mit der Anschlagtafel', () => {
    const gap = Math.abs(NOTICE_BOARD.position[2] - WORLD_PORTAL_BOARD.position[2]) - (NOTICE_BOARD.width + WORLD_PORTAL_BOARD.width) / 2;
    expect(gap).toBeGreaterThan(0.05);
  });
});
