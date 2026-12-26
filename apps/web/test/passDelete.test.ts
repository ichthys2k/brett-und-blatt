import { describe, expect, it } from 'vitest';
import { childPassTombstone, mergeChildPasses, sanitizeChildPasses, type ChildPass } from '../src/lib/classPassesCore';
import { runSteps, type DeletionStep } from '../src/lib/passDeleteCore';

describe('Pass überall löschen', () => {
  it('merkt sich offene Schritte, wiederholt nur diese und hebt die Sicherungen bis zuletzt auf', async () => {
    let online = false;
    const calls: string[] = [];
    const steps: DeletionStep[] = [
      { id: 'a', label: 'A', run: async () => void calls.push('a') },
      {
        id: 'b',
        label: 'B',
        run: async () => {
          calls.push('b');
          if (!online) throw new Error('Keine Verbindung.');
        },
      },
      { id: 'sicherungen', label: 'S', needsAll: true, run: async () => void calls.push('s') },
    ];
    const first = await runSteps(steps, [], () => undefined);
    expect(first.map((r) => r.status)).toEqual(['ok', 'fehler', 'offen']);
    online = true;
    const second = await runSteps(steps, first, () => undefined);
    expect(second.map((r) => r.status)).toEqual(['ok', 'ok', 'ok']);
    expect(calls).toEqual(['a', 'b', 'b', 's']);
  });
});

describe('gelöschte Klassenausweise', () => {
  const child: ChildPass = { classCode: 'K', name: 'Kim', avatar: '🦊', playerCode: 'CODE', syncCode: 'SYNC', passKey: 'KEY', token: 'TOKEN', pin: '123456', alias: 'K-ABCD', at: 10 };

  it('bleiben auch nach dem Zusammenführen mit einer alten Liste gelöscht und tragen nichts Geheimes', () => {
    const gone = childPassTombstone(child, 20);
    for (const merged of [mergeChildPasses([child], [gone]), mergeChildPasses([gone], [child])]) {
      expect(sanitizeChildPasses(JSON.parse(JSON.stringify(merged)))).toEqual([gone]);
    }
    expect(JSON.stringify(gone)).not.toMatch(/SYNC|KEY|TOKEN|123456|Kim|K-ABCD/);
  });
});
