import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyBackupPut, BACKUP_DELETED, type StoredBackup } from '../../online/src/backup';
import { ALL_PASS_BLOCK_NAMES, deletePassBackups, deriveBlockKeys, passPartName, randomPassKey } from '../src/sync';

const vault = new Map<string, StoredBackup>();
let down = '';
vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
  const id = url.split('/').pop()!;
  if (id === down) return new Response('', { status: 500 });
  if (!init?.method) {
    const stored = vault.get(id);
    return stored ? new Response(JSON.stringify(stored)) : new Response('', { status: 404 });
  }
  const result = applyBackupPut(vault.get(id) ?? null, JSON.parse(init.body as string), 1);
  if (result.status === 200) vault.set(id, result.stored);
  if (result.status === 409) return new Response(JSON.stringify(result.current ?? { rev: 0 }), { status: 409 });
  return new Response(JSON.stringify(result.status === 410 ? { error: result.reason } : {}), { status: result.status });
});

describe('Pass überall löschen', () => {
  beforeEach(() => {
    vault.clear();
    down = '';
  });

  it('ersetzt vorhandene Blöcke durch den leeren Vermerk und lässt sich wiederholen', async () => {
    const passKey = randomPassKey();
    const { id } = await deriveBlockKeys(passKey, 'quests');
    vault.set(id, { data: 'QUJD', rev: 7, at: 0 });
    const pass = { passKey, syncCode: 'ABCD2345EFGH6789' };
    const first = await deletePassBackups(() => 'http://server', pass);
    expect(first.failed).toEqual([]);
    expect(vault.get(id)?.data).toBe(BACKUP_DELETED);
    expect((await deletePassBackups(() => 'http://server', pass)).failed).toEqual([]);
  });

  it('löscht auch die Teile eines großen Blocks, notfalls im zweiten Anlauf', async () => {
    const passKey = randomPassKey();
    const parts = await Promise.all(Array.from({ length: 8 }, async (_, i) => (await deriveBlockKeys(passKey, passPartName('lernen', i))).id));
    for (const id of parts) vault.set(id, { data: 'QUJD', rev: 4, at: 0 });
    down = parts[5]!;
    expect((await deletePassBackups(() => 'http://server', { passKey })).failed.map((f) => f.block)).toEqual(['lernen']);
    down = '';
    expect((await deletePassBackups(() => 'http://server', { passKey })).failed).toEqual([]);
    expect(parts.every((id) => vault.get(id)?.data === BACKUP_DELETED)).toBe(true);
  });

  it('behält den Ausweis, solange ein Block fehlt', async () => {
    const passKey = randomPassKey();
    down = (await deriveBlockKeys(passKey, ALL_PASS_BLOCK_NAMES[0]!)).id;
    const result = await deletePassBackups(() => 'http://server', { passKey, syncCode: 'ABCD2345EFGH6789' });
    expect(result.failed.map((f) => f.block)).toEqual([ALL_PASS_BLOCK_NAMES[0], 'ausweis']);
  });
});
