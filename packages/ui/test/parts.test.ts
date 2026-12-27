import { applyBackupPut, BACKUP_MAX_BYTES, type StoredBackup } from '../../online/src/backup';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deriveBlockKeys, passPartName, randomPassKey, seal, syncBlockWithKeys, passBlockSalt, type PassBlock } from '../src/sync';
import { joinEntries, partOf, splitEntries } from '../src/sync/parts';
import { forgetSeenParts } from '../src/sync/vault';

// Nachgebauter Spieleserver mit den echten Regeln; `failAt` lässt die n-te Anfrage scheitern (Netz weg, App geschlossen).
const vault = new Map<string, StoredBackup>();
let misses = 0;
let requests: string[] = [];
let failAt = Infinity;
/** Läuft vor einer Anfrage, um ein zweites Gerät dazwischenzuschieben. */
let between: ((n: number) => Promise<void>) | null = null;
vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
  const id = url.split('/').pop()!;
  requests.push(`${init?.method ?? 'GET'} ${id}`);
  if (requests.length === failAt) throw new Error('Netz weg');
  if (between) await between(requests.length);
  if (!init?.method) {
    const stored = vault.get(id);
    if (!stored) misses += 1;
    return stored ? new Response(JSON.stringify(stored)) : new Response('', { status: 404 });
  }
  const result = applyBackupPut(vault.get(id) ?? null, JSON.parse(init.body as string), 1);
  if (result.status === 200) vault.set(id, result.stored);
  if (result.status === 409) return new Response(JSON.stringify(result.current ? { data: result.current.data, rev: result.current.rev } : { rev: 0 }), { status: 409 });
  return new Response('{}', { status: result.status });
});

/** Stand der Probe: Karte → Fassung; die höhere gewinnt. Der Text ist schlecht zu verdichten, damit Teile schnell voll sind. */
type State = Record<string, number>;
const noise = (key: string, version: number): string => {
  let h = version + 7;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  let out = '';
  while (out.length < 60) {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) ^ (h << 7);
    out += (h >>> 0).toString(36);
  }
  return out;
};
const sanitize = (value: unknown): State => Object.fromEntries(Object.entries((value ?? {}) as Record<string, [number, string]>).map(([k, v]) => [k, v[0]]));
const raw = (state: State) => Object.fromEntries(Object.entries(state).map(([k, v]) => [k, [v, noise(k, v)]]));

interface Device {
  state: State;
}
const block = (device: Device, withParts = true): PassBlock<unknown> => ({
  name: 'probe',
  read: () => raw(device.state),
  write: (value) => void (device.state = sanitize(value)),
  sanitize: (value) => raw(sanitize(value)),
  merge: (remote, local) => {
    const out = { ...sanitize(local) };
    for (const [k, v] of Object.entries(sanitize(remote))) out[k] = Math.max(out[k] ?? 0, v);
    return raw(out);
  },
  same: (a, b) => {
    const [x, y] = [sanitize(a), sanitize(b)];
    return Object.keys(x).length === Object.keys(y).length && Object.entries(x).every(([k, v]) => y[k] === v);
  },
  ...(withParts ? { parts: { toEntries: (value) => value as Record<string, unknown>, fromEntries: (entries) => entries } } : {}),
});

let passKey = randomPassKey();
async function sync(device: Device, { old = false, fresh = true } = {}): Promise<void> {
  if (fresh) forgetSeenParts();
  const b = block(device, !old);
  const keys = await deriveBlockKeys(passKey, b.name);
  const parts = b.parts ? { ...b.parts, keys: (i: number) => deriveBlockKeys(passKey, passPartName(b.name, i)) } : undefined;
  await syncBlockWithKeys({ ...b, parts, salt: passBlockSalt(b.name), field: b.name, serverUrl: () => 'http://server' }, keys, false);
}
const cards = (from: number, to: number, version = 1): State => Object.fromEntries(Array.from({ length: to - from }, (_, i) => [`k${from + i}`, version]));
const biggest = () => Math.max(...[...vault.values()].map((s) => s.data.length));

beforeEach(() => {
  vault.clear();
  passKey = randomPassKey();
  misses = 0;
  requests = [];
  failAt = Infinity;
  between = null;
});

describe('Einträge auf Teile verteilen', () => {
  it('beim Verdoppeln bleibt ein Eintrag in seinem Teil oder wandert um die alte Zahl weiter', () => {
    for (let i = 0; i < 500; i++) for (const n of [1, 2, 4, 8, 16]) expect([partOf(`k${i}`, n), partOf(`k${i}`, n) + n]).toContain(partOf(`k${i}`, n * 2));
    expect(partOf('123/456', 64)).toBe(partOf('123', 64));
    const sizes = splitEntries(cards(0, 8000), 8).map((t) => (JSON.parse(t) as unknown[]).length);
    expect(Math.max(...sizes)).toBeLessThan(1200);
  });

  it('liefert zwei Fassungen, wenn ein Eintrag doppelt und verschieden vorliegt', () => {
    expect(joinEntries(['[["a",1],["b",2]]', '[["a",1]]'])).toEqual([{ a: 1, b: 2 }]);
    expect(joinEntries(['[["a",1],["b",2]]', '[["a",3]]'])).toEqual([{ a: 1, b: 2 }, { a: 3, b: 2 }]);
  });
});

describe('Große Blöcke in Teilen (#2467)', () => {
  it('ein kleiner Stand bleibt in einem Block, den ältere Fassungen lesen', async () => {
    const a: Device = { state: cards(0, 50) };
    await sync(a);
    expect(vault.size).toBe(1);
    const old: Device = { state: { nur: 1 } };
    await sync(old, { old: true });
    expect(old.state).toEqual({ ...cards(0, 50), nur: 1 });
    expect(misses).toBe(0);
  });

  it.each([1000, 5000, 20_000])('%i Karten kommen auf einem zweiten Gerät an', async (n) => {
    const a: Device = { state: cards(0, n) };
    await sync(a);
    expect(biggest()).toBeLessThanOrEqual(BACKUP_MAX_BYTES);
    const b: Device = { state: {} };
    await sync(b);
    expect(b.state).toEqual(a.state);
    expect(misses).toBe(0);
    // Ohne Änderung nur ein Blick in den Hauptblock, mit einer Karte nur der eine Teil und der Hauptblock.
    requests = [];
    await sync(b, { fresh: false });
    expect(requests).toHaveLength(1);
    b.state.k7 = 2;
    requests = [];
    await sync(b, { fresh: false });
    expect(requests).toHaveLength(3);
    await sync(a);
    expect(a.state).toEqual(b.state);
  }, 60_000);

  it('wächst mit und verliert dabei nichts', async () => {
    const a: Device = { state: {} };
    const b: Device = { state: {} };
    for (let round = 0; round < 8; round++) {
      Object.assign(a.state, cards(round * 700, round * 700 + 400));
      Object.assign(b.state, cards(round * 700 + 400, round * 700 + 700));
      await sync(a);
      await sync(b);
    }
    await sync(a);
    expect(a.state).toEqual(cards(0, 5600));
    expect(b.state).toEqual(a.state);
  }, 60_000);

  it('eine ältere Fassung überschreibt die Teile nicht, und ihr eigener Stand kommt dazu', async () => {
    const big: Device = { state: cards(0, 3000) };
    await sync(big);
    const old: Device = { state: { alt: 5 } };
    await sync(old, { old: true });
    // ein frisches Gerät findet trotzdem alles, obwohl der Hauptblock die Teile nicht mehr nennt
    const fresh: Device = { state: {} };
    await sync(fresh);
    expect(fresh.state).toEqual({ ...cards(0, 3000), alt: 5 });
    await sync(big);
    expect(big.state).toEqual(fresh.state);
    expect(misses).toBe(0);
  });

  it('lässt einen Block aus einer neueren Fassung in Ruhe', async () => {
    const keys = await deriveBlockKeys(passKey, 'probe');
    const data = await seal(keys, { v: 2, anders: true });
    vault.set(keys.id, { data, rev: 3, at: 1 });
    for (const old of [false, true]) await expect(sync({ state: { a: 1 } }, { old })).rejects.toThrow('neueren Fassung');
    expect(vault.get(keys.id)!.data).toBe(data);
  });

  it('übersteht einen Abbruch bei jeder Anfrage', async () => {
    for (let at = 1; at < 40; at++) {
      vault.clear();
      passKey = randomPassKey();
      const a: Device = { state: cards(0, 900) };
      await sync(a);
      const b: Device = { state: cards(900, 3000) };
      requests = [];
      failAt = at;
      const done = await sync(b).then(
        () => true,
        () => false,
      );
      failAt = Infinity;
      // Nach dem Abbruch schreibt erst ein anderes Gerät weiter; was schon auf dem Server lag, bleibt auffindbar.
      a.state.k3 = 9;
      await sync(a);
      const seen: Device = { state: {} };
      await sync(seen);
      expect(seen.state).toMatchObject({ ...cards(0, 900), k3: 9 });
      await sync(b);
      await sync(a);
      expect(a.state).toEqual({ ...cards(0, 3000), k3: 9 });
      if (done) return expect(at).toBeGreaterThan(4);
    }
    throw new Error('nie durchgelaufen');
  }, 120_000);

  it('zwei Geräte schreiben gleichzeitig, eines davon mitten im Wachsen', async () => {
    for (let at = 1; at < 14; at++) {
      vault.clear();
      passKey = randomPassKey();
      const a: Device = { state: cards(0, 1200) };
      await sync(a);
      const b: Device = { state: { ...cards(1200, 4000), k5: 3 } };
      a.state.k6 = 4;
      requests = [];
      between = async (n) => {
        if (n !== at) return;
        between = null;
        await sync(a);
      };
      await sync(b);
      between = null;
      await sync(a);
      await sync(b);
      const want = { ...cards(0, 4000), k5: 3, k6: 4 };
      expect(a.state).toEqual(want);
      expect(b.state).toEqual(want);
    }
  }, 120_000);

  it('meldet einen einzelnen Eintrag, der für sich zu groß ist', async () => {
    const huge: PassBlock<unknown> = { ...block({ state: {} }), read: () => ({ x: Array.from({ length: 90_000 }, (_, i) => noise('x', i).slice(0, 8)).join('') }), sanitize: (v) => v ?? {}, merge: (r, l) => ({ ...(r as object), ...(l as object) }), same: () => false, write: () => undefined };
    const keys = await deriveBlockKeys(passKey, 'probe');
    await expect(
      syncBlockWithKeys({ ...huge, parts: { ...huge.parts!, keys: (i) => deriveBlockKeys(passKey, passPartName('probe', i)) }, salt: '', field: 'probe', serverUrl: () => 'http://server' }, keys, false),
    ).rejects.toThrow('zu groß');
  }, 60_000);
});
