import { DEFAULT_FIGURE, serializePlayerFigure } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { seatReactionShow, SEAT_REACTION_MS } from '../src/lib/seatReaction';

describe('seatReactionShow', () => {
  const figure = serializePlayerFigure(DEFAULT_FIGURE);
  const clip = { clip: 'winken', play: 2 };
  it('zeigt nichts ohne Figur, ohne Clip oder bei reduzierter Bewegung', () => {
    expect(seatReactionShow(null, clip, 0, false)).toBeNull();
    expect(seatReactionShow('kaputt', undefined, 0, false)).toBeNull();
    expect(seatReactionShow(figure, clip, 0, true)).toBeNull();
  });
  it('zeigt keine Reaktion, die schon beim Einhängen da war', () => {
    expect(seatReactionShow(figure, clip, 2, false)).toBeNull();
  });
  it('zeigt eine neue Reaktion mit Figur', () => {
    expect(seatReactionShow(figure, clip, 1, false)).toMatchObject({ clip: 'winken', play: 2 });
  });
  it('dauert etwa zwei Sekunden', () => {
    expect(SEAT_REACTION_MS).toBe(2000);
  });
});
