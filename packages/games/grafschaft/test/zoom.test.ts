import { describe, expect, it } from 'vitest';
import { stepZoom, ZOOM_LEVELS } from '../src/ui/zoom';

describe('Kartenvergrößerung', () => {
  it('bleibt in den Stufen', () => {
    expect(stepZoom(1, -1)).toBe(1);
    expect(stepZoom(1, 1)).toBe(1.5);
    expect(stepZoom(ZOOM_LEVELS.at(-1)!, 1)).toBe(ZOOM_LEVELS.at(-1));
  });
});
