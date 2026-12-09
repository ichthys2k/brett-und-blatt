import { describe, expect, it } from 'vitest';
import { isNightScene, sceneUrl } from '../src/lib/gameScene';

describe('gameScene Nacht-Kulissen', () => {
  it('erkennt Nacht nach Uhrzeit (20–6 Uhr) oder Dunkelmodus', () => {
    expect(isNightScene(new Date(2026, 11, 9, 14, 0), false)).toBe(false);
    expect(isNightScene(new Date(2026, 11, 9, 14, 0), true)).toBe(true);
    expect(isNightScene(new Date(2026, 11, 9, 21, 30), false)).toBe(true);
    expect(isNightScene(new Date(2026, 11, 9, 5, 15), false)).toBe(true);
    expect(isNightScene(new Date(2026, 11, 9, 6, 0), false)).toBe(false);
  });

  it('liefert Nacht-URL für vorhandene Nacht-Kulissen und fällt sonst auf Tag zurück', () => {
    for (const id of ['acker', 'bach', 'hafen', 'marktplatz']) {
      const day = sceneUrl(id, false, false);
      const night = sceneUrl(id, false, true);
      expect(day).toBeTruthy();
      expect(night).toBeTruthy();
      expect(night).not.toBe(day);
      expect(sceneUrl(id, true, true)).not.toBe(sceneUrl(id, true, false));
    }
    expect(sceneUrl('schreibstube', false, true)).toBe(sceneUrl('schreibstube', false, false));
  });
});
