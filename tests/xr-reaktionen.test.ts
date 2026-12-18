/**
 * VR-App (#1585): Rad-Reaktionen aus dem `signal` (`clip`) werden zur Geste der Figur; ohne `clip` bleibt es beim Emoji.
 */
import { describe, expect, it } from 'vitest';
import { FIGURE_REACTIONS, figureClipFor } from '../packages/engine/src';
import { emoteForSignal, KENNEY_FOR_CLIP } from '../apps/xr/src/reaction-emote';

describe('emoteForSignal', () => {
  it('ohne Kennung oder mit unbekannter Kennung nur Emoji', () => {
    expect(emoteForSignal(undefined)).toBeNull();
    expect(emoteForSignal('gibt-es-nicht')).toBeNull();
  });
  it('Winken: Katalog-Clip und Kenney-Bewegung', () => {
    expect(emoteForSignal('winken')).toEqual({ clip: 'interact-right', catalog: 'winken' });
  });
  it('jede Rad-Reaktion liefert einen Katalog-Clip, den die Klötzchen-Figur kennt', () => {
    for (const reaction of FIGURE_REACTIONS) {
      const emote = emoteForSignal(reaction.id);
      expect(emote?.catalog, reaction.id).toBeTruthy();
      expect(figureClipFor(emote!.catalog!), reaction.id).toBeDefined();
    }
  });
  it('die Kenney-Zuordnung nennt nur bekannte Katalog-Clips', () => {
    for (const id of Object.keys(KENNEY_FOR_CLIP)) expect(figureClipFor(id), id).toBeDefined();
  });
});
