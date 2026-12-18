import { describe, expect, it } from 'vitest';
import { KLOETZCHEN_STORAGE_KEY, createStarterKloetzchenDoc, parseKloetzchenDoc } from '../src/storage';
import { KLOETZCHEN_VARIANT, lobbyBuildEnabled, nearestSiteIndex } from '../src/variante';

describe('Ausprägungen der Voxel-Bühne (#1836)', () => {
  it('Klötzchenland bleibt die Standardausprägung mit freiem Bauen und dem alten Speicherschlüssel', () => {
    expect(KLOETZCHEN_VARIANT.id).toBe('kloetzchenland');
    expect(KLOETZCHEN_VARIANT.lobby).toBe(false);
    expect(KLOETZCHEN_VARIANT.allowGuestsBuild).toBe(true);
    expect(KLOETZCHEN_VARIANT.storageKey).toBe(KLOETZCHEN_STORAGE_KEY);
    expect(KLOETZCHEN_VARIANT.spawn).toEqual([8, 8]);
  });

  it('findet den nächsten Tischplatz innerhalb des Radius', () => {
    const sites = KLOETZCHEN_VARIANT.tableSites;
    expect(nearestSiteIndex(sites, 13.5, 8.5)).toBe(1);
    expect(nearestSiteIndex(sites, 13.5, 5.5)).toBe(0);
    expect(nearestSiteIndex(sites, 0, 0)).toBeNull();
  });

  it('frische und beschädigte Stände folgen dem Profil (Seed, Gäste-Recht)', () => {
    const profile = { seed: 'dorf-1', allowGuestsBuild: false };
    expect(createStarterKloetzchenDoc('dorf-1', false).allowGuestsBuild).toBe(false);
    expect(parseKloetzchenDoc('{kaputt', profile)).toMatchObject({ seed: 'dorf-1', allowGuestsBuild: false });
    expect(parseKloetzchenDoc(null, profile).seed).toBe('dorf-1');
    expect(parseKloetzchenDoc('{"v":1,"rev":2,"deltas":[]}', profile)).toMatchObject({ seed: 'dorf-1', allowGuestsBuild: false });
    // Ohne Profil bleibt alles wie bisher
    expect(parseKloetzchenDoc('{kaputt').seed).toBe('kloetzchenland-1');
    expect(parseKloetzchenDoc(null).allowGuestsBuild).toBe(true);
  });

  it('Bauen in der Lobby ist nur mit ausdrücklichem Schalter an', () => {
    expect(lobbyBuildEnabled('')).toBe(false);
    expect(lobbyBuildEnabled('#/welt/dorf?bauen=1')).toBe(true);
    expect(lobbyBuildEnabled('?bauen=0')).toBe(false);
  });
});
