import { describe, expect, it } from 'vitest';
import { keysFromCode } from '../../../packages/ui/src/sync/crypto';
import { lockId } from '../../../packages/ui/src/sync/lock';
import { ALL_PASS_BLOCK_NAMES, deriveBlockKeys, randomPassKey } from '../../../packages/ui/src/sync/pass';
import { BLOCK_NAMES, RESCUE_SALTS, deletePass, parsePlayerCode, passBlockId, playerCodeIds, rescueKeys } from '../scripts/pass-loeschen.mjs';
import { DRACHENSPIEL_SALT, PLAYER_SALT } from '../../../packages/ui/src/sync/vault';
import { NARRENHOF_SALT, deriveKeys, seal } from '../../../packages/ui/src/sync/crypto';

const RESCUE = 'ABCDEFGH23456789';

describe('betreiber.mjs pass', () => {
  it('rechnet dieselben Kennungen wie die App', async () => {
    expect(BLOCK_NAMES).toEqual(ALL_PASS_BLOCK_NAMES);
    expect(Object.values(RESCUE_SALTS)).toEqual([NARRENHOF_SALT, DRACHENSPIEL_SALT, PLAYER_SALT]);
    expect((await rescueKeys(RESCUE, PLAYER_SALT)).id).toBe((await keysFromCode(RESCUE, PLAYER_SALT)).id);
    const passKey = randomPassKey();
    expect(await passBlockId(passKey, 'quests')).toBe((await deriveBlockKeys(passKey, 'quests')).id);
    const code = parsePlayerCode('🐶 🐱 🦊 🐻')!;
    const ids = await playerCodeIds(code);
    expect(ids.lock).toBe(await lockId(code));
    expect(ids.backup).toBe((await deriveKeys(new TextEncoder().encode(code), 'code', 'brett-und-blatt/spielercode/v1')).id);
  });

  it('liest den Ausweis mit dem Rettungscode und löscht alle Blöcke, den Ausweis zuletzt', async () => {
    const passKey = randomPassKey();
    const keys = await keysFromCode(RESCUE, PLAYER_SALT);
    const data = await seal(keys, { v: 1, player: { passKey, code: '🐶🐱🦊🐻' } });
    const calls: string[] = [];
    const send = (async (url: string, init: RequestInit) => {
      if (init.method === 'PUT') return new Response(JSON.stringify({ data, rev: 3 }), { status: 409 });
      calls.push(url.split('/betreiber/')[1]!);
      return new Response('{"ok":true}', { status: 200 });
    }) as typeof fetch;
    const result = await deletePass({ server: 'https://x', key: 'k', rescueCode: RESCUE, send });
    expect(result).toEqual({ deleted: BLOCK_NAMES.length + 5, empty: 0, failed: [], readPass: true });
    expect(calls).toContain(`schloss/${await lockId('🐶🐱🦊🐻')}`);
    expect(calls.at(-1)).toBe(`sicherung/${keys.id}`);
  });
});
