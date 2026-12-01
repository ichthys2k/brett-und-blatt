import { AVATARS, AVATAR_SOUNDS, type Avatar } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { startNameOpen, suggestProfile } from '../src/lib/startProfile';

describe('Startprofil (#1081)', () => {
  it('schlägt ein Tier mit seinem Namen vor', () => {
    for (const roll of [0, 0.25, 0.5, 0.999999]) {
      const profile = suggestProfile(() => roll);
      expect(AVATARS).toContain(profile.avatar);
      expect(profile.name).toBe(AVATAR_SOUNDS[profile.avatar as Avatar].label);
      expect(profile.name.length).toBeLessThanOrEqual(16);
    }
  });
  it('fragt nur nach, solange der Name noch der vorgeschlagene ist', () => {
    const profile = { name: 'Fuchs', avatar: '🦊' };
    expect(startNameOpen(profile, 'Fuchs')).toBe(true);
    expect(startNameOpen({ ...profile, name: 'Anna' }, 'Fuchs')).toBe(false);
    expect(startNameOpen(profile, null)).toBe(false);
    expect(startNameOpen(null, 'Fuchs')).toBe(false);
  });
});
