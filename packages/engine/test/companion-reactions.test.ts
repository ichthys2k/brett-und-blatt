import { describe, expect, it } from 'vitest';
import { COMPANION_CLIPS, COMPANION_REACTIONS, companionClipFor, figureClipFor } from '../src';

describe('Begleiter-Reaktionen (#1600)', () => {
  it('jede Reaktion hat eine abrufbare Bewegung', () => {
    for (const reaction of COMPANION_REACTIONS) {
      expect(figureClipFor(companionClipFor(reaction)), reaction).toBeTruthy();
      expect(COMPANION_CLIPS[reaction]).toBeTruthy();
    }
  });
  it('keine Schadensbewegungen', () => {
    for (const clip of Object.values(COMPANION_CLIPS)) expect(['getroffen', 'schwindelig', 'heimlaufen']).not.toContain(clip);
  });
});
