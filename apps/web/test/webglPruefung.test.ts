import { afterEach, describe, expect, it, vi } from 'vitest';
import { canUseWebGL as diceWebGL } from '../../../packages/dice3d/src/light';
import { canUseWebGL as figureWebGL } from '../../../packages/figur3d/src/light';

afterEach(() => vi.unstubAllGlobals());

describe('WebGL-Prüfung', () => {
  it.each([
    ['Figuren', figureWebGL],
    ['Würfel', diceWebGL],
  ])('%s: prüft nur einmal und gibt den Probe-Kontext frei', (_name, canUseWebGL) => {
    const loseContext = vi.fn();
    const createElement = vi.fn(() => ({ getContext: () => ({ getExtension: () => ({ loseContext }) }) }));
    vi.stubGlobal('document', { createElement });
    expect([canUseWebGL(), canUseWebGL(), canUseWebGL()]).toEqual([true, true, true]);
    expect(createElement).toHaveBeenCalledTimes(1);
    expect(loseContext).toHaveBeenCalledTimes(1);
  });
});
