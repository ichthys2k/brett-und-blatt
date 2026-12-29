import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Eine Verbindung, die der Test selbst öffnet, beantwortet und abreißen lässt. */
class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: { type: string; on?: boolean }[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(text: string): void {
    this.sent.push(JSON.parse(text) as { type: string });
  }
  close(): void {
    this.readyState = 3;
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  welcome(): void {
    this.onmessage?.({ data: JSON.stringify({ type: 'welcome', protocol: 1, you: 'ich', serverNow: Date.now() }) });
  }
  drop(): void {
    this.readyState = 3;
    this.onclose?.();
  }
  get world(): (boolean | undefined)[] {
    return this.sent.filter((m) => m.type === 'world').map((m) => m.on);
  }
}

describe('Welt nach einem Verbindungsabbruch', () => {
  let RoomConnection: typeof import('../src/lib/online').RoomConnection;
  beforeEach(async () => {
    vi.resetModules();
    vi.stubEnv('VITE_GAME_SERVER', 'http://127.0.0.1:1');
    // Erst laden, dann den Browser nachbilden: sonst richten sich Module wie der Brettstil an der Seite ein.
    ({ RoomConnection } = await import('../src/lib/online'));
    vi.useFakeTimers();
    FakeSocket.all = [];
    const data = new Map<string, string>();
    const target = { addEventListener: () => undefined, removeEventListener: () => undefined };
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), key: () => null, length: 0, clear: () => data.clear() };
    vi.stubGlobal('localStorage', store);
    vi.stubGlobal('sessionStorage', store);
    vi.stubGlobal('document', { ...target, hidden: false });
    vi.stubGlobal('window', { ...target, localStorage: store, sessionStorage: store, location: { hash: '', search: '', href: 'http://localhost/' }, setTimeout, clearTimeout, setInterval, clearInterval, matchMedia: () => ({ ...target, matches: false }) });
    vi.stubGlobal('WebSocket', FakeSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  function connected() {
    const connection = new RoomConnection('ABCDE', { name: 'Mia', avatar: '🦊' });
    const first = FakeSocket.all.at(-1)!;
    first.open();
    first.welcome();
    return { connection, first };
  }
  async function reconnect(first: FakeSocket): Promise<FakeSocket> {
    first.drop();
    await vi.advanceTimersByTimeAsync(2000);
    const next = FakeSocket.all.at(-1)!;
    expect(next).not.toBe(first);
    next.open();
    next.welcome();
    return next;
  }

  it('meldet sich wieder in der Welt an, genau einmal je Verbindung', async () => {
    const { connection, first } = connected();
    connection.send({ type: 'world', on: true, bau: 1 });
    first.welcome();
    expect(first.world).toEqual([true]);
    const second = await reconnect(first);
    expect(second.sent.map((m) => m.type).slice(0, 2)).toEqual(['hello', 'world']);
    expect(second.world).toEqual([true]);
    expect((await reconnect(second)).world).toEqual([true]);
    connection.dispose();
  });

  it('meldet niemanden an, der die Welt verlassen hat', async () => {
    const { connection, first } = connected();
    connection.send({ type: 'world', on: true, bau: 1 });
    connection.send({ type: 'world', on: false });
    expect((await reconnect(first)).world).toEqual([]);
    connection.dispose();
  });
});
