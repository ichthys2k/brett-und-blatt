import { describe, expect, it } from 'vitest';
import { parseRoute, paths } from '../src/lib/router';
import { vomGraben, weltAdresse } from '../src/lib/grabenWeg';
import * as groups from '../src/lib/workGroups';
import type { GroupList } from '../src/lib/workGroups';

describe('Liste der Gruppen im Pass', () => {
  const [A, B, C] = ['a', 'b', 'c'].map((c) => c.repeat(32)) as [string, string, string];
  const you = '0000000a';
  it('gleicht zwei Geräte ab, egal in welcher Reihenfolge', () => {
    const cases: [GroupList, GroupList, GroupList][] = [
      [{ [A]: { key: A, you } }, { [B]: { key: B, you } }, { [A]: { key: A, you }, [B]: { key: B, you } }],
      [{ [A]: { key: A, you } }, { [A]: { key: A, you, gone: true } }, { [A]: { key: A, you, gone: true } }],
      [{ [A]: { key: C, you } }, { [A]: { key: A, you, gone: true } }, { [A]: { key: C, you } }],
      [{ [A]: { key: C, you } }, { [A]: { key: B, you } }, { [A]: { key: B, you } }],
    ];
    for (const [x, y, both] of cases) {
      expect(groups.mergeGroups(x, y)).toEqual(both);
      expect(groups.mergeGroups(y, x)).toEqual(both);
    }
  });
  it('nimmt nur gültige Einträge', () => {
    expect(groups.sanitizeGroups({ [A]: { key: 'x', you }, [B]: { key: B, you: '../' }, zu: { key: B, you }, [C]: { key: C, you, gone: 1 } })).toEqual({ [C]: { key: C, you, gone: true } });
  });
});

describe('Adressen der Gruppen', () => {
  const id = 'a'.repeat(32);
  it('führen in die Welt, zurück zu den Gruppen und nach einem Spieltisch wieder an den Werkort', () => {
    expect(parseRoute(paths.workGroupWorld(id))).toEqual({ name: 'world', worldId: 'mutschelbach', gruppe: id });
    expect(parseRoute('#/welt/mutschelbach?gruppe=x')).not.toHaveProperty('gruppe');
    expect(weltAdresse(paths.workGroupWorld(id))).toBe(paths.workGroupWorld(id));
    expect(vomGraben(paths.workGroupWorld(id))).toBe(paths.workGroups);
  });
  it('der Einladungslink trägt Kennung und Schlüssel', () => {
    const code = groups.groupInviteCode(id, 'b'.repeat(32));
    expect(parseRoute(paths.workGroupInvite(code))).toEqual({ name: 'workGroups', invite: code });
    expect(groups.parseGroupInvite(`https://spiele.example/${paths.workGroupInvite(code)}`)).toEqual({ id, invite: 'b'.repeat(32) });
  });
});
