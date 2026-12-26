import { describe, expect, it, vi } from 'vitest';
import { applyBackupPut, type StoredBackup } from '../../online/src/backup';
import { collectionEntries, collectionFromEntries, compactCollection, emptyCollection, sameCollection, mergeCollections, sanitizeCollection, savePackRows, deletePack, type AnkiCollection } from '../../engine/src';
import { deriveBlockKeys, passBlockSalt, passPartName, randomPassKey, syncBlockWithKeys } from '../src/sync';
import { partOf } from '../src/sync/parts';
import { forgetSeenParts } from '../src/sync/vault';

const vault = new Map<string, StoredBackup>();
vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
  const id = url.split('/').pop()!;
  const stored = vault.get(id);
  if (!init?.method) return stored ? new Response(JSON.stringify(stored)) : new Response('', { status: 404 });
  const result = applyBackupPut(stored ?? null, JSON.parse(init.body as string), 1);
  if (result.status === 200) vault.set(id, result.stored);
  if (result.status === 409) return new Response(JSON.stringify(result.current ?? { rev: 0 }), { status: 409 });
  return new Response('{}', { status: result.status });
});

/** Zufallstext, damit sich die Notizen kaum verdichten lassen und wirklich Teile entstehen. */
const noise = () => randomPassKey() + randomPassKey() + randomPassKey() + randomPassKey();

async function sync(passKey: string, device: { col: AnkiCollection }): Promise<void> {
  forgetSeenParts();
  const keys = await deriveBlockKeys(passKey, 'bibliothek');
  await syncBlockWithKeys<AnkiCollection>(
    {
      salt: passBlockSalt('bibliothek'),
      field: 'bibliothek',
      serverUrl: () => 'http://server',
      read: () => compactCollection(device.col),
      write: (col) => void (device.col = col),
      sanitize: (value) => compactCollection(sanitizeCollection(value)),
      merge: (remote, local) => compactCollection(mergeCollections(sanitizeCollection(remote), sanitizeCollection(local))),
      same: (a, b) => sameCollection(sanitizeCollection(a), sanitizeCollection(b)),
      parts: { toEntries: collectionEntries, fromEntries: collectionFromEntries, keys: (i: number) => deriveBlockKeys(passKey, passPartName('bibliothek', i)) },
    },
    keys,
    false,
  );
}

describe('eigene Sammlung in Teilen', () => {
  it('Einträge ergeben wieder dieselbe Sammlung, auch mit Löschvermerk; ein „/“ in der Kennung bündelt nichts', () => {
    let col = savePackRows(emptyCollection(), null, 'Eins', [{ a: 'a', b: 'b' }, { a: 'c', b: 'd' }]).col;
    const second = savePackRows(col, null, 'Zwei', [{ a: 'e', b: 'f' }]);
    col = deletePack(second.col, second.packId);
    col = { ...col, notes: col.notes.map((n, i) => ({ ...n, guid: `bub:mathe/kl6/${i}` })) };
    const back = sanitizeCollection(collectionFromEntries(collectionEntries(compactCollection(col))));
    expect(sameCollection(back, sanitizeCollection(col))).toBe(true);
    expect(Object.keys(collectionEntries(col)).every((key) => !key.includes('/'))).toBe(true);
    expect(new Set(Array.from({ length: 50 }, (_, i) => partOf(`note:${encodeURIComponent(`bub:mathe/kl6/${i}`)}`, 8))).size).toBeGreaterThan(4);
  });

  it('eine Sammlung weit über 64 KiB kommt ganz auf dem zweiten Gerät an', async () => {
    const passKey = randomPassKey();
    const rows = Array.from({ length: 600 }, () => ({ a: noise(), b: noise() }));
    const first = { col: savePackRows(emptyCollection(), null, 'Groß', rows).col };
    await sync(passKey, first);
    expect(vault.size).toBeGreaterThan(2);
    const second = { col: emptyCollection() };
    await sync(passKey, second);
    expect(second.col.notes).toHaveLength(600);
    expect(sameCollection(sanitizeCollection(second.col), sanitizeCollection(first.col))).toBe(true);
  });
});
