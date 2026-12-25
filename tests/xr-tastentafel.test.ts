import { describe, expect, it } from 'vitest';
import { closeIntro, isIntroShown, openIntro } from '../apps/xr/src/ui-state';

describe('VR-Einstieg mit den Tasten', () => {
  it('steht beim ersten Betreten, danach nur noch auf Wunsch', () => {
    expect(isIntroShown(false)).toBe(false);
    expect(isIntroShown(true)).toBe(true);
    closeIntro();
    expect(isIntroShown(true)).toBe(false);
    openIntro();
    expect(isIntroShown(false)).toBe(true);
    closeIntro();
    expect(isIntroShown(false)).toBe(false);
  });
});
