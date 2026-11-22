import { describe, expect, it } from 'vitest';
import { shotsOf } from '../src/lib/gameShots';

describe('Bildschirmfotos der Spielseite (#717)', () => {
  const index = { spiele: { skat: ['handy-hell', 'handy-dunkel', 'tv-hell', 'tv-dunkel', 'unbekannt'] } };

  it('ohne Liste oder für ein Spiel ohne Bilder: keine', () => {
    expect(shotsOf(null, 'skat', false)).toEqual([]);
    expect(shotsOf(index, 'uno', false)).toEqual([]);
  });

  it('nimmt nur bekannte Bilder und zeigt den Farbmodus des Geräts zuerst', () => {
    expect(shotsOf(index, 'skat', false).map((shot) => shot.key)).toEqual(['handy-hell', 'tv-hell', 'handy-dunkel', 'tv-dunkel']);
    expect(shotsOf(index, 'skat', true).map((shot) => shot.key)).toEqual(['handy-dunkel', 'tv-dunkel', 'handy-hell', 'tv-hell']);
    expect(shotsOf(index, 'skat', true)[0]).toMatchObject({ format: 'handy', scheme: 'dunkel', src: expect.stringMatching(/bildschirmfotos\/skat\/handy-dunkel\.webp$/) });
  });
});
