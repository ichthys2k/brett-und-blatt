import { FIGURE_REACTIONS, reactionEmoji } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { isClipId, parseClientMessage, REACTIONS } from '../src/protocol';

describe('Figuren-Reaktionen im Online-Signal (#1585)', () => {
  it('jede Rad-Reaktion hat eine gültige Kennung und ein erlaubtes Emoji', () => {
    for (const reaction of FIGURE_REACTIONS) {
      expect(isClipId(reaction.id)).toBe(true);
      expect((REACTIONS as readonly string[]).includes(reactionEmoji(reaction.id))).toBe(true);
    }
    expect(reactionEmoji('gibt-es-nicht')).toBe('👍');
  });

  it('der Parser behält nur gültige Kennungen und immer das Emoji', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'react', emoji: '👋', clip: 'winken' }))).toEqual({ type: 'react', emoji: '👋', clip: 'winken' });
    expect(parseClientMessage(JSON.stringify({ type: 'react', emoji: '👋', clip: 'Winken!' }))).toEqual({ type: 'react', emoji: '👋' });
    expect(parseClientMessage(JSON.stringify({ type: 'react', emoji: '👋' }))).toEqual({ type: 'react', emoji: '👋' });
  });
});
