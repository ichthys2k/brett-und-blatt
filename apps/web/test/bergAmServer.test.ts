/*
 * Zwei Geräte am selben Abbauberg, mit der echten Verbindung und dem echten Spieleserver: Leitungen brechen ab, Stiche gehen doppelt
 * hinaus. Läuft nur mit `BERG_SERVER`, der Adresse eines lokalen Servers (`corepack pnpm --filter @brett-und-blatt/server dev`):
 *
 *   BERG_SERVER=http://127.0.0.1:8787 corepack pnpm exec vitest run apps/web/test/bergAmServer.test.ts
 *
 * Nie gegen den veröffentlichten Server: Der Berg gehört allen, die Löcher blieben.
 */
import type { FromMine } from '@brett-und-blatt/abbauberg';
import { CELL_M, TILE_CELLS } from '@brett-und-blatt/gelaende';
import { DigWork, type Spot } from '@brett-und-blatt/graben';
import { createWorksite } from '@brett-und-blatt/werkort';
import { MINE_STARTS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MineLink, type MineLinkState } from '../src/lib/mineLink';
import { forgetMines, mineKey } from '../src/lib/minePurge';

const { server } = vi.hoisted(() => ({ server: process.env['BERG_SERVER'] ?? '' }));
vi.mock('../src/lib/server', () => ({ GAME_SERVER: server }));

const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(server);
const MINE = 'kalkberg';
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Diese Herkunft erlaubt der lokale Server; im Browser setzt sie die Seite. */
const ORIGIN = 'http://localhost:5173';
const RealSocket = globalThis.WebSocket;
const realFetch = globalThis.fetch;

type Fault = 'answer-lost' | 'stroke-lost' | 'sent-twice' | 'sent-again-later';
/** Was als Nächstes schiefgeht und was schiefging, je Schlüssel des Kontos. */
const faults = new Map<string, Fault[]>();
const happened = new Map<string, Fault[]>();

/** Leitung mit eingebauten Störungen. */
class ShakyLine {
  static readonly OPEN = 1;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  private readonly line: WebSocket;
  private losing = false;
  private last = '';
  private who = '';

  constructor(url: string) {
    this.line = new RealSocket(url, { headers: { Origin: ORIGIN } } as never);
    this.line.onopen = () => this.onopen?.();
    this.line.onclose = () => this.onclose?.();
    this.line.onmessage = ({ data }) => {
      if (this.losing && (JSON.parse(data as string) as FromMine).t === 'stich') return this.line.close();
      this.onmessage?.({ data: data as string });
    };
  }

  get readyState(): number {
    return this.line.readyState;
  }

  send(text: string): void {
    const message = JSON.parse(text) as { t: string; key?: string };
    if (message.key) this.who = message.key;
    const fault = message.t === 'stich' ? faults.get(this.who)?.shift() : undefined;
    if (fault) happened.get(this.who)!.push(fault);
    if (fault === 'stroke-lost') return this.line.close();
    if (fault === 'answer-lost') this.losing = true;
    // Ein alter Stich trifft noch einmal ein, nachdem er längst gezählt ist, und verdrängt den neuen.
    if (fault === 'sent-again-later' && this.last) this.line.send(this.last);
    this.line.send(text);
    if (fault === 'sent-twice') this.line.send(text);
    if (message.t === 'stich') this.last = text;
  }

  close(): void {
    this.line.close();
  }
}

describe.runIf(server !== '')('Zwei Geräte am Abbauberg, am lokalen Server', () => {
  const start = MINE_STARTS[MINE]![0]!;
  const worksites: string[] = [];
  let place: ReturnType<typeof digPlace>;

  beforeAll(() => {
    expect(local, 'BERG_SERVER muss ein lokaler Server sein').toBe(true);
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('WebSocket', ShakyLine);
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => realFetch(url, { ...init, headers: { ...init.headers, Origin: ORIGIN } }));
    place = digPlace(holeSpielWelt());
  });
  afterAll(async () => {
    if (local) for (const id of worksites) await forgetMines(id, [MINE]);
    vi.unstubAllGlobals();
  });

  async function device(name: string, planned: readonly Fault[] = []) {
    const work = new DigWork(createWorksite(`${name}-${crypto.randomUUID()}`), place);
    worksites.push(work.id);
    const states: MineLinkState[] = [];
    /** Was der Server diesem Gerät zuletzt insgesamt gutgeschrieben hat. */
    let credited = 0;
    const key = await mineKey(work.id, MINE);
    faults.set(key, [...planned]);
    happened.set(key, []);
    const link = new MineLink(MINE, place.base, {
      onState: (s) => states.push(s),
      onNews: ({ account }) => {
        if (!account) return;
        credited = account.total.reduce((n, [, units]) => n + units, 0);
        work.credit(account);
      },
    });
    work.share(link.pit);
    return {
      name, work, link, states,
      planned: () => faults.get(key)!,
      happened: () => [...happened.get(key)!].sort(),
      credited: () => credited,
      inBag: () => work.bag.materials.reduce((n, [, units]) => n + units, 0),
      dig: (at: Spot) => work.step(0.05, { dig: true, dump: null, aim: at, feet: at }),
      rest: () => work.step(0.05, { dig: false, dump: null, aim: null, feet: start }),
      async open() {
        const before = states.length;
        link.open(work.id);
        await vi.waitFor(() => expect(states.slice(before)).toContain('open'), { timeout: 20_000, interval: 50 });
      },
    };
  }

  /** Ein unberührter Fleck mit genug Berg darunter; am Startpunkt wäre nach ein paar Läufen am selben Server alles abgetragen. */
  function untouched({ pit }: MineLink): Spot {
    const { tx, tz, tw, th } = pit.region;
    const spots: Spot[] = [];
    for (let j = tz * TILE_CELLS; j < (tz + th) * TILE_CELLS; j += 7) {
      for (let i = tx * TILE_CELLS; i < (tx + tw) * TILE_CELLS; i += 7) {
        if (pit.above(i, j) >= 500 && !pit.surface(i, j)) spots.push({ x: i * CELL_M, z: j * CELL_M });
      }
    }
    expect(spots.length).toBeGreaterThan(0);
    return spots[Math.floor(Math.random() * spots.length)]!;
  }

  it('jeder Stich zählt genau einmal, und beide sehen denselben Berg', async () => {
    const all: Fault[] = ['sent-twice', 'sent-again-later', 'answer-lost', 'sent-twice', 'stroke-lost', 'sent-again-later'];
    const a = await device('a', all);
    const b = await device('b', [...all].reverse());
    await a.open();
    await b.open();
    const full = b.link.mine.left;
    expect(a.link.mine.left).toBe(full);
    const at = untouched(a.link);

    for (const until = Date.now() + 60_000; Date.now() < until && (a.planned().length > 0 || b.planned().length > 0);) {
      a.dig(at);
      b.dig(at);
      await pause(50);
    }
    for (const d of [a, b]) {
      expect(d.happened(), d.name).toEqual([...all].sort());
      expect(d.states, d.name).toContain('lost');
    }

    // Ausklingen lassen, bis nichts mehr unterwegs ist und nichts mehr rutscht.
    await vi.waitFor(() => {
      for (const d of [a, b]) {
        d.rest();
        expect(d.states.at(-1)).toBe('open');
        expect(d.link.pit.waiting).toBe(false);
      }
      expect(a.link.mine.left).toBe(b.link.mine.left);
      expect(full - a.link.mine.left).toBe(a.credited() + b.credited());
    }, { timeout: 20_000, interval: 100 });

    expect(a.credited()).toBeGreaterThan(0);
    expect(b.credited()).toBeGreaterThan(0);
    expect(a.inBag()).toBe(a.credited());
    expect(b.inBag()).toBe(b.credited());

    // Auch wer später kommt, findet dasselbe Loch vor, und die Konten sind nach dem Wiederkommen dieselben.
    const before = [a.credited(), b.credited()];
    for (const d of [a, b]) {
      d.link.close();
      await d.open();
    }
    expect([a.credited(), b.credited()]).toEqual(before);
    expect([a.inBag(), b.inBag()]).toEqual(before);
    const [i, j] = [Math.round(at.x / CELL_M), Math.round(at.z / CELL_M)];
    let dug = 0;
    for (let dj = -6; dj <= 6; dj++) {
      for (let di = -6; di <= 6; di++) {
        const [here, there] = [a.link.mine.cm(i + di, j + dj), b.link.mine.cm(i + di, j + dj)];
        expect(here).toBe(there);
        if (a.link.mine.surface(i + di, j + dj)) dug++;
      }
    }
    expect(dug).toBeGreaterThan(0);
    for (const d of [a, b]) d.link.close();
  }, 120_000);

  it('vergisst ein Konto auf Wunsch, der Berg bleibt, wie er ist', async () => {
    const c = await device('c');
    await c.open();
    const at = untouched(c.link);
    await vi.waitFor(() => {
      c.dig(at);
      expect(c.credited()).toBeGreaterThan(0);
    }, { timeout: 15_000, interval: 50 });
    await vi.waitFor(() => {
      c.rest();
      expect(c.link.pit.waiting).toBe(false);
    }, { timeout: 5_000, interval: 50 });
    const left = c.link.mine.left;
    c.link.close();
    await forgetMines(c.work.id, [MINE]);
    const accounts: unknown[] = [];
    const again = new MineLink(MINE, place.base, { onState: () => undefined, onNews: ({ account }) => accounts.push(account) });
    again.open(c.work.id);
    await vi.waitFor(() => expect(again.mine.ready).toBe(true), { timeout: 20_000, interval: 50 });
    expect(accounts).toEqual([]);
    expect(again.mine.left).toBe(left);
    again.close();
  }, 60_000);
});
