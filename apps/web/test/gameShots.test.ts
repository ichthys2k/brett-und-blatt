import { describe, expect, it } from 'vitest';
import { shotsOf } from '../src/lib/gameShots';

describe('Bildschirmfotos der Spielseite (#717)', () => {
  const index = { spiele: { skat: ['handy-hell', 'handy-dunkel', 'tv-hell', 'tv-dunkel', 'unbekannt'] } };

  it('ohne Liste oder für ein Spiel ohne Bilder: keine', () => {
    expect(shotsOf(null, 'skat', false)).toEqual([]);
    expect(shotsOf(index, 'uno', false)).toEqual([]);
  });

  it('nimmt nur bekannte Bilder im Farbmodus des Geräts', () => {
    // Nur der eingestellte Farbmodus, Fernseher vor Handy.
    expect(shotsOf(index, 'skat', false).map((shot) => shot.key)).toEqual(['tv-hell', 'handy-hell']);
    expect(shotsOf(index, 'skat', true).map((shot) => shot.key)).toEqual(['tv-dunkel', 'handy-dunkel']);
    expect(shotsOf(index, 'skat', true)[1]).toMatchObject({ format: 'handy', scheme: 'dunkel', src: expect.stringMatching(/bildschirmfotos\/skat\/handy-dunkel\.webp$/) });
  });

  it('ohne Bilder im eingestellten Modus die anderen', () => {
    expect(shotsOf({ spiele: { go: ['handy-hell'] } }, 'go', true).map((shot) => shot.key)).toEqual(['handy-hell']);
  });
});
