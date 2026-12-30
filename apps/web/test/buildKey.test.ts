import { describe, expect, it } from 'vitest';
import { buildKeyHint, isBuildKey } from '../src/console/fabrikGelaende/buildKey';

const key = { code: 'KeyN', repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null };

describe('Taste N für den Baumodus', () => {
  it('zählt nur einzeln und ohne Zusatztasten', () => {
    expect(isBuildKey(key)).toBe(true);
    for (const other of [{ code: 'KeyB' }, { repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      expect(isBuildKey({ ...key, ...other })).toBe(false);
    }
  });

  it('zählt nicht beim Schreiben', () => {
    const feld = { closest: () => ({}) } as unknown as EventTarget;
    expect(isBuildKey({ ...key, target: feld })).toBe(false);
  });

  it('zeigt sich an Tastatur und Maus, nicht am Finger', () => {
    expect(buildKeyHint('keyboard', false)).toBe(' (N)');
    expect(buildKeyHint('pointer', true)).toBe(' (N)');
    expect(buildKeyHint('pointer', false)).toBe('');
    expect(buildKeyHint('gamepad', true)).toBe(' (LT)');
    expect(buildKeyHint('gamepad', true, '')).toBe('');
  });
});
