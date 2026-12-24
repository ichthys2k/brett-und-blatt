import { describe, expect, it } from 'vitest';
import { classView, createClass, joinClass, updateMember, markSeen, type ClassState } from '../src/classroom';
import { ownEntry, plainKey } from '../src/own';

/** Namen, die jedes Objekt mitbringt, mit der Mindestlänge einer Kennung. */
const BUILT_IN = Object.getOwnPropertyNames(Object.prototype).filter((name) => name.length >= 8);

function fresh(): ClassState {
  const state = createClass('🐶🐱🦊🐻🐸🐧', 'Klasse 6b', { token: 'token-00000000', name: 'Frau Meier', avatar: '🦊' }, 1);
  if (typeof state === 'string') throw new Error(state);
  return state;
}

describe('Verzeichnisse mit Schlüsseln von außen', () => {
  it('kennt nur eigene Einträge', () => {
    const record = { anna: 1 };
    expect(ownEntry(record, 'anna')).toBe(1);
    for (const name of Object.getOwnPropertyNames(Object.prototype)) {
      expect(ownEntry(record, name)).toBeUndefined();
      expect(plainKey(name)).toBe(false);
    }
    expect(ownEntry(record, 7)).toBeUndefined();
    expect(ownEntry(undefined, 'anna')).toBeUndefined();
    expect(plainKey('token-00000000')).toBe(true);
  });

  it('Klasse: eingebaute Namen sind keine Kennung', () => {
    expect(BUILT_IN.length).toBeGreaterThan(3);
    for (const name of BUILT_IN) {
      const state = fresh();
      const view = classView(state, name);
      expect(view.me).toBeNull();
      expect(view.packs).toHaveLength(0);
      expect(view.members ?? []).toHaveLength(0);
      expect(joinClass(state, { token: name, name: 'X', avatar: '🦊' }, 2)).toHaveProperty('error');
      expect(updateMember(state, name, { name: 'Y' }, 3)).toHaveProperty('error');
      markSeen(state, name, undefined, 3);
      expect(Object.keys(state.members)).toHaveLength(1);
      expect(({} as Record<string, unknown>).name).toBeUndefined();
      expect(({} as Record<string, unknown>).seenAt).toBeUndefined();
    }
  });
});
