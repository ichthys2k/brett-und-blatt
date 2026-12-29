/* Lädt ein Gerät den gemeinsamen Stand neu, geht kein Handgriff verloren, auch keiner, der noch an der alten Rechnung hängt. */
import { EMPTY_BAG, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, expect, it, vi } from 'vitest';
import { GroupLive, type LiveSite } from '../src/lib/groupLive';

vi.mock('../src/lib/server', () => ({ GAME_SERVER: 'http://127.0.0.1:1' }));

class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 1;
  sent: { t: string; n?: number; c?: string }[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  constructor() {
    FakeSocket.all.push(this);
  }
  send(text: string): void {
    this.sent.push(JSON.parse(text));
  }
  close(): void {
    this.readyState = 3;
  }
  hear(message: object): void {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

afterEach(() => vi.unstubAllGlobals());

it('schickt nach dem Neuladen alles hinaus, was noch nicht in der Reihe stand', async () => {
  vi.stubGlobal('WebSocket', FakeSocket);
  const worksite: Worksite = { ...freshDigSite(holeSpielWelt(), 'probe', DEPOSITS), bag: EMPTY_BAG };
  const entries = saveWorksite(worksite);
  const sends: ((c: string) => void)[] = [];
  const live = new GroupLive<string>({
    group: 'g', key: 'k', version: 'v', world: DIG_VERSIONS, first: () => worksite,
    build: (_worksite, _you, _base, send) => {
      sends.push(send);
      return { tick() {}, act() {}, away() {}, left() {}, reload() {}, snapshot: () => worksite } satisfies LiveSite<string>;
    },
    call: async () => ({ ok: true, status: 200, value: { revision: 1, entries } }),
    onSite: () => undefined,
  });
  const welcome = { t: 'welcome', you: 'a', online: ['a'], revision: 1, base: { seq: 0, tick: 0, ms: 0 }, welcome: { log: [], tick: 0, seq: 0, n: 0 } };
  live.open();
  await vi.waitFor(() => expect(FakeSocket.all.length).toBe(1));
  FakeSocket.all[0]!.hear(welcome);
  sends[0]!('vorher');
  // In der Reihe fehlt ein Stück: neu laden.
  FakeSocket.all[0]!.hear({ t: 'beat', beat: { tick: 1, entries: [{ seq: 5, tick: 1, act: { k: 'left', who: 'b' } }] } });
  sends[0]!('beim Laden');
  await vi.waitFor(() => expect(FakeSocket.all.length).toBe(2), 5000);
  FakeSocket.all[1]!.hear(welcome);
  expect(sends.length).toBe(2);
  sends[0]!('noch am alten Bild');
  sends[1]!('am neuen');
  expect(FakeSocket.all[1]!.sent.map(({ n, c }) => [n, c])).toEqual([[1, 'vorher'], [2, 'beim Laden'], [3, 'noch am alten Bild'], [4, 'am neuen']]);
  live.close();
});
