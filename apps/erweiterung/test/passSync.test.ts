import { balance, click, createBrezelbach, mergeBrezelbach, sanitizeBrezelbach } from '@brett-und-blatt/brezelbach';
import { describe, expect, it } from 'vitest';
import { open, seal } from '../../../packages/ui/src/sync/crypto';
import { deriveBlockKeys } from '../../../packages/ui/src/sync/pass';
import { applyBackupPut } from '../../../packages/online/src/backup';
import { READ_REV, syncVillage } from '../src/passSync';
import { blockKeys, webCrypto } from '../src/webCrypto';
import manifest from '../manifest.json';

// Ohne Node-Typen im Projekt: Dateien über `getBuiltinModule` lesen (wie `tests/grafik.test.ts`).
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string } } }).process.getBuiltinModule('node:fs');
const wrangler = fs.readFileSync(new URL('../../server/wrangler.jsonc', import.meta.url), 'utf8');

const passKey = 'q'.repeat(43);

/** Nachgebauter Speicher `/sicherung/<Kennung>` des Servers: GET, PUT mit Stand, Konflikt 409. */
function fakeServer() {
  const store = new Map<string, { data: string; rev: number }>();
  let gets = 0;
  let puts = 0;
  const doFetch = async (url: string, init?: RequestInit): Promise<Response> => {
    const id = url.split('/').pop()!;
    if (!init?.method || init.method === 'GET') {
      gets++;
      const entry = store.get(id);
      return entry ? new Response(JSON.stringify(entry), { status: 200 }) : new Response('{}', { status: 404 });
    }
    puts++;
    // Dieselbe Prüfung wie der echte Server.
    const result = applyBackupPut(store.has(id) ? { ...store.get(id)!, at: 0 } : null, JSON.parse(String(init.body)), 0);
    if (result.status === 409) return new Response(JSON.stringify(result.current ? { data: result.current.data, rev: result.current.rev } : { rev: 0 }), { status: 409 });
    if (result.status !== 200) return new Response('{}', { status: result.status });
    store.set(id, { data: result.stored.data, rev: result.stored.rev });
    return new Response(JSON.stringify({ rev: result.stored.rev }), { status: 200 });
  };
  return { store, doFetch, gets: () => gets, puts: () => puts };
}

describe('Abgleich der Erweiterung', () => {
  it('nutzt dieselben Schlüssel wie die Web-App', async () => {
    const mine = await blockKeys(passKey);
    const web = await deriveBlockKeys(passKey, 'brezelbach');
    expect(mine.id).toBe(web.id);
    const sealed = await seal(web, { v: 1, brezelbach: 1 });
    expect(await open(mine, sealed)).toEqual({ v: 1, brezelbach: 1 });
  });

  it('führt die Klicks der Erweiterung mit dem Dorf der Web-App zusammen', async () => {
    const server = fakeServer();
    // Die Web-App hat schon gebacken und ihren Block geschrieben.
    let web = createBrezelbach();
    for (let i = 0; i < 5; i++) web = click(web, 'gweb', 1000);
    const keys = await deriveBlockKeys(passKey, 'brezelbach');
    server.store.set(keys.id, { data: await seal(keys, { v: 1, brezelbach: web }), rev: 1 });

    // Die Erweiterung klickt dreimal und gleicht ab, ohne den Block zu kennen: erst schreiben, Konflikt, dann zusammenführen.
    let ext = createBrezelbach();
    for (let i = 0; i < 3; i++) ext = click(ext, 'eext', 2000);
    const { state: merged, rev } = await syncVillage({ passKey, server: 'https://server', local: ext, rev: 0, dirty: true, fetch: server.doFetch, crypto: webCrypto });
    expect(server.gets()).toBe(0);
    expect(rev).toBe(2);
    expect(balance(merged)).toBe(balance(web) + balance(ext));

    // Auf dem Server liegt jetzt der gemeinsame Stand, die Web-App liest ihn.
    const stored = sanitizeBrezelbach(((await open(keys, server.store.get(keys.id)!.data)) as { brezelbach: unknown }).brezelbach);
    expect(balance(mergeBrezelbach(stored, web))).toBe(balance(merged));
  });

  it('legt den Block an, wenn es ihn noch nicht gibt', async () => {
    const server = fakeServer();
    const ext = click(createBrezelbach(), 'eext', 1);
    const { state: merged } = await syncVillage({ passKey, server: 'https://server', local: ext, rev: 0, dirty: false, fetch: server.doFetch, crypto: webCrypto });
    expect(balance(merged)).toBe(balance(ext));
    expect(server.store.size).toBe(1);
  });

  it('liest ohne GET und schreibt nichts, wenn es nichts Neues gibt', async () => {
    expect(applyBackupPut({ data: 'QUJD', rev: 7, at: 0 }, { data: 'QUJD', rev: READ_REV }, 0).status).toBe(409);
    const server = fakeServer();
    const web = click(createBrezelbach(), 'gweb', 1);
    const keys = await deriveBlockKeys(passKey, 'brezelbach');
    server.store.set(keys.id, { data: await seal(keys, { v: 1, brezelbach: web }), rev: 4 });
    // Die Erweiterung hat schon alles, was sie selbst gebacken hat, im Block; jetzt nur nachsehen.
    const first = await syncVillage({ passKey, server: 'https://server', local: createBrezelbach(), rev: 4, dirty: false, fetch: server.doFetch, crypto: webCrypto });
    expect(balance(first.state)).toBe(balance(web));
    expect(first.rev).toBe(4);
    expect(server.store.get(keys.id)!.rev).toBe(4);
    expect(server.gets()).toBe(0);
  });
});

describe('Manifest und Server', () => {
  it('der Server lässt die feste Kennung der Erweiterung zu', async () => {
    // Kennung = die ersten 32 Hex-Zeichen von SHA-256(öffentlicher Schlüssel), Ziffern 0–f als Buchstaben a–p.
    const der = Uint8Array.from(atob(manifest.key), (ch) => ch.charCodeAt(0));
    const hex = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', der)), (b) => b.toString(16).padStart(2, '0')).join('');
    const id = [...hex.slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
    expect(id).toBe('cbnfjkinggiijogddkkhieelmklbkegk');
    expect(wrangler).toContain(`chrome-extension://${id}`);
  });
  it('fragt nur nach dem, was sie braucht', () => {
    expect([...manifest.permissions].sort()).toEqual(['alarms', 'contextMenus', 'notifications', 'storage']);
    expect(manifest.manifest_version).toBe(3);
  });
});
