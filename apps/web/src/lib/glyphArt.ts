import { setGlyphImageResolver } from '@brett-und-blatt/ui';
import symbole from '../../../../packages/games/symbol-match/src/ui/symbole.json';
import { avatarUrl } from './avatarArt';

/**
 * Gemalte Bilder für Emoji im Text und in Symbolplätzen (#1513): zuerst der gemalte Avatar (Tiere), dann die freigestellten
 * Symbole von „Fix gefunden!“. Was weder Bild noch Symbol hat, zeigt `RichText` als Platzhalter, nie als Systememoji.
 */
const FILES = import.meta.glob<string>('../../../../packages/games/symbol-match/src/ui/symbole/*.webp', { eager: true, query: '?url', import: 'default' });
const MAP = symbole as Record<string, string>;

setGlyphImageResolver((glyph) => {
  const id = MAP[glyph];
  const own = id ? FILES[`../../../../packages/games/symbol-match/src/ui/symbole/${id}.webp`] : undefined;
  return own ?? avatarUrl(glyph);
});
