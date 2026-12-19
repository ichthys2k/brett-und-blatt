import { describe, expect, it } from 'vitest';
import { blockedInFrame, isFramed } from '../src/lib/frameGuard';

/** Fremde Rahmen bekommen nur die Einbettungs-Ansichten (WEB-S-8). */
describe('frameGuard', () => {
  it('erkennt Rahmen, auch bei gesperrtem Zugriff', () => {
    const win = { self: {} } as Window;
    expect(isFramed({ self: win, top: win } as unknown as Window)).toBe(false);
    expect(isFramed({ self: win, top: {} } as unknown as Window)).toBe(true);
    const locked = { self: win, get top(): never { throw new Error('SecurityError'); } } as unknown as Window;
    expect(isFramed(locked)).toBe(true);
  });

  it('sperrt im Rahmen alles außer Turnier- und Serien-Einbettung', () => {
    expect(blockedInFrame('home', false)).toBe(false);
    expect(blockedInFrame('home', true)).toBe(true);
    expect(blockedInFrame('pass', true)).toBe(true);
    expect(blockedInFrame('tournamentEmbed', true)).toBe(false);
    expect(blockedInFrame('seriesEmbed', true)).toBe(false);
  });
});
