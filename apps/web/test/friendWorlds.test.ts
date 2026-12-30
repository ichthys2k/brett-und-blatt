import { describe, expect, it } from 'vitest';
import * as friends from '../src/lib/friendWorlds';
import type { FriendWorldList } from '../src/lib/friendWorlds';
import { vomGraben, weltAdresse } from '../src/lib/grabenWeg';
import { parseRoute, paths } from '../src/lib/router';

describe('Liste der privaten Welten im Pass', () => {
  const [A, B, C] = ['a', 'b', 'c'].map((c) => c.repeat(32)) as [string, string, string];
  it('gleicht zwei Geräte ab, egal in welcher Reihenfolge', () => {
    const cases: [FriendWorldList, FriendWorldList, FriendWorldList][] = [
      [{ [A]: { key: A } }, { [B]: { key: B } }, { [A]: { key: A }, [B]: { key: B } }],
      [{ [A]: { key: A } }, { [A]: { key: A, gone: true } }, { [A]: { key: A, gone: true } }],
      [{ [A]: { key: C } }, { [A]: { key: A, gone: true } }, { [A]: { key: C } }],
      [{ [A]: { key: C } }, { [A]: { key: B } }, { [A]: { key: B } }],
    ];
    for (const [x, y, both] of cases) {
      expect(friends.mergeFriendWorlds(x, y)).toEqual(both);
      expect(friends.mergeFriendWorlds(y, x)).toEqual(both);
    }
  });
  it('nimmt nur gültige Einträge', () => {
    expect(friends.sanitizeFriendWorlds({ [A]: { key: 'x' }, zu: { key: B }, [C]: { key: C, gone: 1 } })).toEqual({ [C]: { key: C, gone: true } });
  });
});

describe('Adressen der privaten Welten', () => {
  const id = 'a'.repeat(32);
  it('führen in die Welt, zurück zur Übersicht und nach einem Spieltisch wieder in die Welt', () => {
    expect(parseRoute(paths.friendWorld(id))).toEqual({ name: 'world', worldId: 'mutschelbach', stadtwelt: `freunde-${id}` });
    expect(weltAdresse(paths.friendWorld(id))).toBe(paths.friendWorld(id));
    expect(vomGraben(paths.friendWorld(id))).toBe(paths.friendWorlds);
    // Auch die übrigen gemeinsamen Städte bleiben beim Rückweg erhalten.
    expect(weltAdresse(paths.cityWorld('offen'))).toBe(paths.cityWorld('offen'));
    expect(vomGraben(paths.cityWorld('offen'))).toBeNull();
  });
  it('der Einladungslink trägt Kennung und Schlüssel', () => {
    const code = friends.friendInviteCode(id, 'b'.repeat(32));
    expect(parseRoute(paths.friendWorldInvite(code))).toEqual({ name: 'friendWorlds', invite: code });
    expect(friends.parseFriendInvite(`https://spiele.example/${paths.friendWorldInvite(code)}`)).toEqual({ id, invite: 'b'.repeat(32) });
  });
});
