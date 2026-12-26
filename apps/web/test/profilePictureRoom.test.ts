import { DEFAULT_FIGURE, parsePlayerFigure, serializePlayerFigure } from '@brett-und-blatt/engine';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
});
vi.stubGlobal('window', { localStorage: globalThis.localStorage, addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, location: { search: '', hash: '', origin: 'http://localhost', pathname: '/' } });
const { figureForRoom, memberPortrait, PICTURE_KEY } = await import('../src/lib/profilePicture');
const { FIGURE_KEY } = await import('../src/lib/figureStore');
const { passBook } = await import('../src/lib/passes');

const build = (inRoom: boolean) => stored.set(FIGURE_KEY, serializePlayerFigure({ ...DEFAULT_FIGURE, inRoom }));

describe('Profilbild für andere', () => {
  beforeEach(() => {
    stored.clear();
    vi.restoreAllMocks();
  });

  it('„Mein Tier“ schickt die Figur nur mit „im Raum zeigen“ und nie als Bild', () => {
    build(false);
    expect(figureForRoom()).toBeUndefined();
    build(true);
    const sent = figureForRoom()!;
    expect(sent).not.toContain('bild:');
    expect(memberPortrait('🦊', sent)!.kind).toBe('pet');
  });

  it('„Meine Figur“ schickt sie immer, auch ohne selbst gebaute Figur, und andere sehen die Figur', () => {
    stored.set(PICTURE_KEY, 'figure');
    for (const prepare of [() => undefined, () => build(false)]) {
      prepare();
      const sent = figureForRoom()!;
      expect(parsePlayerFigure(sent)).toMatchObject({ asPicture: true, inRoom: false });
      expect(memberPortrait('🦊', sent)!.kind).toBe('figure');
    }
  });

  it('Gäste bleiben beim Tier', () => {
    stored.set(PICTURE_KEY, 'figure');
    vi.spyOn(passBook, 'activeIsGuest').mockReturnValue(true);
    expect(figureForRoom()).toBeUndefined();
  });
});
