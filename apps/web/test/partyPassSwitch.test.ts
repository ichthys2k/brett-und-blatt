import { beforeEach, describe, expect, it, vi } from 'vitest';

/* Party und Passwechsel: Der Wechsel schließt die Verbindung, jeder Pass behält seine eigene Party. */

function area() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
}
class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 1;
  sent: { type: string; key?: string }[] = [];
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: unknown;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(text: string) {
    this.sent.push(JSON.parse(text));
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
}

const CODE = 'brett-und-blatt:party';
const KEY = 'brett-und-blatt:party-schluessel';
const mia = { name: 'Mia', avatar: '🦊', hasCode: false };
let local = area();
let session = area();
let storageListener: ((event: { key: string }) => void) | undefined;

/** Seite neu laden: neue Module, derselbe Speicher. */
async function load() {
  vi.resetModules();
  FakeSocket.all = [];
  const { party } = await import('../src/lib/party');
  const { passBook } = await import('../src/lib/passes');
  const { switchPass, newPass, removePass } = await import('../src/lib/playerPass');
  return { party, passBook, switchPass, newPass, removePass };
}

beforeEach(() => {
  local = area();
  session = area();
  const win = {
    localStorage: local,
    sessionStorage: session,
    location: { hash: '#/', reload: vi.fn(), origin: 'https://x', pathname: '/' },
    addEventListener: (name: string, fn: (event: { key: string }) => void) => void (name === 'storage' && (storageListener = fn)),
    removeEventListener: () => undefined,
    setTimeout: () => 1,
    clearTimeout: () => undefined,
    setInterval: () => 1,
    clearInterval: () => undefined,
  };
  vi.stubGlobal('window', win);
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', session);
  vi.stubGlobal('document', { addEventListener: () => undefined, removeEventListener: () => undefined, visibilityState: 'visible', documentElement: { dataset: {}, style: { setProperty: () => undefined }, setAttribute: () => undefined, removeAttribute: () => undefined, classList: { toggle: () => undefined } } });
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
  vi.stubEnv('VITE_GAME_SERVER', 'https://server.test');
});

const open = () => FakeSocket.all.filter((s) => s.readyState === 1);

describe('Party beim Passwechsel', () => {
  it('schließt die Verbindung, der neue Pass ist in keiner Party, zurück ist die eigene wieder da', async () => {
    local.setItem('brett-und-blatt:profil', JSON.stringify({ name: 'Mia', avatar: '🦊' }));
    let app = await load();
    const miaId = app.passBook.touch(mia)!;
    app.party.join('MIAS');
    FakeSocket.all[0]!.onopen!();
    const miaKey = local.getItem(KEY);
    expect(FakeSocket.all[0]!.sent[0]).toMatchObject({ type: 'hello', key: miaKey });
    session.setItem('brett-und-blatt:party-stimme', JSON.stringify({ code: 'MIAS', muted: false }));

    app.newPass();
    expect(open()).toHaveLength(0);
    // Mia bleibt Mitglied (nur getrennt) und kommt mit derselben Kennung zurück.
    expect(FakeSocket.all[0]!.sent.map((m) => m.type)).toEqual(['hello']);
    expect(app.party.state).toMatchObject({ code: null, status: 'none' });
    expect(local.getItem(CODE)).toBeNull();
    expect(local.getItem(KEY)).toBeNull();
    expect(session.getItem('brett-und-blatt:party-stimme')).toBeNull();
    // Bis zum Neuladen rührt der alte Dienst den Speicher des neuen Passes nicht mehr an.
    app.party.join('XXXX');
    app.party.leave();
    expect(local.getItem(CODE)).toBeNull();

    app = await load();
    app.party.restore();
    expect(FakeSocket.all).toHaveLength(0);
    app.party.join('LENA');
    FakeSocket.all[0]!.onopen!();
    expect(local.getItem(KEY)).not.toBe(miaKey);
    app.switchPass(miaId);
    expect(local.getItem(CODE)).toBe('MIAS');

    app = await load();
    app.party.restore();
    expect(FakeSocket.all.map((s) => s.url)).toEqual(['wss://server.test/parties/MIAS']);
    FakeSocket.all[0]!.onopen!();
    expect(FakeSocket.all[0]!.sent[0]).toMatchObject({ type: 'hello', key: miaKey });
  });

  it('ein Gast verlässt seine Party, ein entfernter Pass auch', async () => {
    const app = await load();
    const miaId = app.passBook.touch(mia)!;
    app.passBook.createNew(mia, { guest: true });
    app.party.join('GAST');
    FakeSocket.all[0]!.onopen!();
    app.switchPass(miaId);
    expect(FakeSocket.all[0]!.sent.map((m) => m.type)).toEqual(['hello', 'leave']);
    const next = await load();
    next.party.join('MIAS');
    FakeSocket.all[0]!.onopen!();
    next.removePass(miaId);
    expect(FakeSocket.all[0]!.sent.map((m) => m.type)).toEqual(['hello', 'leave']);
    expect(local.getItem(CODE)).toBeNull();
  });

  it('wechselt ein anderer Reiter den Pass, trennt sich dieser und löscht die Party des neuen Passes nicht', async () => {
    const app = await load();
    app.passBook.touch(mia);
    app.party.restore();
    app.party.join('MIAS');
    FakeSocket.all[0]!.onopen!();
    const { createPassBook } = await import('../src/lib/passes');
    const other = createPassBook({ get: local.getItem, set: local.setItem, remove: local.removeItem, keys: () => [...local.data.keys()] });
    other.createNew(mia);
    local.setItem(CODE, 'LENA');
    app.party.leave();
    expect(local.getItem(CODE)).toBe('LENA');
    app.party.join('LENB');
    const socket = FakeSocket.all.at(-1)!;
    socket.onopen!();
    other.createNew({ name: 'Lena', avatar: '🐸', hasCode: false });
    storageListener!({ key: 'brett-und-blatt:pass-aktiv' });
    expect(open()).toHaveLength(0);
    expect(app.party.state.code).toBeNull();
  });
});
