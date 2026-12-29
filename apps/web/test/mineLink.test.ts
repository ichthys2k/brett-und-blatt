import { SharedMine, freezeMine, mineDepths, mineMessage, mineRegion, type FromMine, type MineAccount, type ToMine } from '@brett-und-blatt/abbauberg';
import { TILE_CELLS } from '@brett-und-blatt/gelaende';
import { DigWork, spotAhead, type Deed } from '@brett-und-blatt/graben';
import { createWorksite } from '@brett-und-blatt/werkort';
import { MINE_STARTS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { MINE_WORLD, SHARED_MINES, mineGround, sharedMine } from '@brett-und-blatt/world-mutschelbach/abbauberge';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MineLink, type MineLinkState } from '../src/lib/mineLink';
import { MINE_IDS, MINE_PURGE_KEY, forgetMines, mineKey, runMinePurge } from '../src/lib/minePurge';
import { MINE_OWNER_PURGE_KEY } from '../src/lib/worksiteStore';
import { parseRoute } from '../src/lib/router';

const place = digPlace(holeSpielWelt());

/** Der Server, soweit ihn die Verbindung kennt: Berg, ein Konto und die offene Leitung. */
class Server {
  mine = SharedMine.fresh(sharedMine('kalkberg')!, MINE_WORLD, mineGround());
  account: MineAccount | null = null;
  keys = new Set<string>();
  sockets: Socket[] = [];
  /** Die nächste Antwort geht verloren, und die Leitung bricht ab. */
  loseAnswer = false;
  ground: number = MINE_WORLD.ground;
  private now = 0;

  receive(socket: Socket, m: ToMine): void {
    const view = () => this.account && { serial: this.account.serial, seq: this.account.seq, total: this.account.total };
    if (m.t === 'hallo') {
      this.keys.add(m.key);
      const berg = mineMessage('kalkberg', this.mine, view());
      return socket.tell(berg.t === 'berg' ? { ...berg, stamp: { ...berg.stamp, ground: this.ground } } : berg);
    }
    const { t: _t, ...stroke } = m as Extract<ToMine, { t: 'stich' }>;
    const result = this.mine.dig('k', this.account, stroke, (this.now += 10_000), () => 'serie');
    if (typeof result !== 'string') this.account = result;
    if (this.loseAnswer) {
      this.loseAnswer = false;
      return socket.drop();
    }
    socket.tell({ t: 'stich', seq: stroke.seq, account: view(), refused: typeof result === 'string' ? result : null } as FromMine);
  }
}
let server: Server;

class Socket {
  static OPEN = 1;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {
    server.sockets.push(this);
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.();
    }, 10);
  }
  send(data: string): void {
    setTimeout(() => this.readyState === 1 && server.receive(this, JSON.parse(data) as ToMine), 10);
  }
  tell(m: FromMine): void {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  drop(): void {
    this.readyState = 3;
    this.onclose?.();
  }
  close(): void {
    if (this.readyState < 3) this.drop();
  }
}

const start = MINE_STARTS['kalkberg']![0]!;
const feet = { x: start.x, z: start.z };
const dig = { dig: true, dump: null, aim: spotAhead(feet, start.yaw), feet };

function connect() {
  const work = new DigWork(createWorksite('ich'), place);
  const states: MineLinkState[] = [];
  const link = new MineLink('kalkberg', place.base, { onState: (s) => states.push(s), onNews: ({ account }) => account && work.credit(account) });
  work.share(link.pit);
  link.open(work.id);
  return { work, link, states };
}
const inBag = (work: DigWork): number => work.bag.materials.reduce((n, [, units]) => n + units, 0);
const dug = (): number => (server.account?.total ?? []).reduce((n, [, units]) => n + units, 0);
async function run(work: DigWork, seconds: number, input: Parameters<DigWork['step']>[1] = dig): Promise<Deed[]> {
  const deeds: Deed[] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    deeds.push(...work.step(0.05, input));
    await vi.advanceTimersByTimeAsync(50);
  }
  return deeds;
}

beforeEach(() => {
  server = new Server();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('WebSocket', Socket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
/** Der Schlüssel wird außerhalb der gestellten Uhr gerechnet. */
const greeted = (states: MineLinkState[]) => vi.waitFor(async () => {
  await vi.advanceTimersByTimeAsync(20);
  expect(states.at(-1)).toBe('open');
});

describe('Verbindung zum Abbauberg', () => {
  it('bringt jeden Stich genau einmal in den Beutel, auch wenn die Antwort verloren geht', async () => {
    const { work, states } = connect();
    await greeted(states);
    await run(work, 2);
    server.loseAnswer = true;
    const before = dug();
    await run(work, 1);
    expect(states).toContain('lost');
    await run(work, 4);
    expect(states.at(-1)).toBe('open');
    await run(work, 1, { ...dig, dig: false });
    expect(dug()).toBeGreaterThan(before);
    expect(inBag(work)).toBe(dug());
    expect(server.keys).toEqual(new Set([await mineKey('ich', 'kalkberg')]));
  });

  it('wartet nach der Antwort auf einen älteren Stich nicht für immer', async () => {
    const { work, states } = connect();
    await greeted(states);
    await run(work, 2);
    const line = server.sockets.at(-1)!;
    // Der nächste Stich geht unter, stattdessen kommt noch einmal die Antwort auf den ersten.
    line.send = () => void setTimeout(() => line.tell({ t: 'stich', seq: 1, account: server.account && { serial: server.account.serial, seq: server.account.seq, total: server.account.total }, refused: null }), 10);
    const before = dug();
    await run(work, 14);
    expect(server.sockets.length).toBeGreaterThan(1);
    expect(states.at(-1)).toBe('open');
    expect(dug()).toBeGreaterThan(before);
    await run(work, 1, { ...dig, dig: false });
    expect(inBag(work)).toBe(dug());
  });

  it('verbindet nach dem Schließen nicht von selbst neu', async () => {
    const { link, states } = connect();
    await greeted(states);
    link.close();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.sockets).toHaveLength(1);
  });

  it('gräbt nicht in einer anderen Landschaft als der Server', async () => {
    server.ground += 1;
    const { work, link, states } = connect();
    await vi.waitFor(async () => {
      await vi.advanceTimersByTimeAsync(20);
      expect(states.at(-1)).toBe('outdated');
    });
    expect(link.mine.ready).toBe(false);
    await run(work, 1);
    expect(dug()).toBe(0);
  });

  it('gibt jedem Berg einen anderen Schlüssel, den der Server annimmt', async () => {
    const keys = await Promise.all(SHARED_MINES.map((m) => mineKey('ich', m.id)));
    expect(new Set(keys).size).toBe(4);
    for (const key of keys) expect(key).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('Konten löschen', () => {
  it('merkt vor, was der Server nicht bestätigt, und holt es beim nächsten Start nach', async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) });
    const calls: string[] = [];
    let online = false;
    vi.stubGlobal('fetch', async (url: string, { body }: { body: string }) => {
      calls.push(`${url.split('/').pop()} ${(JSON.parse(body) as { key: string }).key}`);
      if (!online && url.endsWith('kalkberg')) throw new TypeError('offline');
      return { ok: online || !url.endsWith('erzberg') };
    });
    await forgetMines('ich', ['kalkberg', 'erzberg', 'steinberg']);
    const [kalk, erz] = [`kalkberg:${await mineKey('ich', 'kalkberg')}`, `erzberg:${await mineKey('ich', 'erzberg')}`];
    expect(JSON.parse(stored.get(MINE_PURGE_KEY)!)).toEqual([kalk, erz]);
    online = true;
    calls.length = 0;
    await runMinePurge();
    expect(calls).toEqual([kalk, erz].map((x) => x.replace(':', ' ')));
    expect(stored.size).toBe(0);
    await runMinePurge();
    expect(calls).toHaveLength(2);
    // Ein entfernter Pass: seine Konten an allen vier Bergen.
    expect([...MINE_IDS].sort()).toEqual(SHARED_MINES.map((m) => m.id).sort());
    stored.set(MINE_OWNER_PURGE_KEY, '["mia"]');
    await runMinePurge();
    expect(calls.slice(2).sort()).toEqual((await Promise.all(MINE_IDS.map(async (m) => `${m} ${await mineKey('mia', m)}`))).sort());
    expect(stored.size).toBe(0);
  });
});

describe('Startpunkte an den Bergen', () => {
  it('liegen nebeneinander, und rund um jeden ist genug für viele Minuten', () => {
    const ground = mineGround();
    const grabbar = digPlace(holeSpielWelt()).mayChange!;
    expect(Object.keys(MINE_STARTS).sort()).toEqual(SHARED_MINES.map((m) => m.id).sort());
    for (const spec of SHARED_MINES) {
      const spots = MINE_STARTS[spec.id]!;
      expect(spots.length).toBeGreaterThanOrEqual(6);
      const frozen = freezeMine(spec, ground);
      const depths = mineDepths(spec, frozen);
      const { tx, tz } = mineRegion(spec);
      for (const [n, { x, z, yaw }] of spots.entries()) {
        let reach = 0;
        for (let i = x / 2 - 3; i <= x / 2 + 3; i++) for (let j = z / 2 - 3; j <= z / 2 + 3; j++) if (Math.hypot(2 * i - x, 2 * j - z) <= 6) reach += depths[(j - tz * TILE_CELLS) * frozen.width + i - tx * TILE_CELLS]!;
        // Von Hand gehen 40 Einheiten je Sekunde weg.
        expect(reach, `${spec.id} ${n}`).toBeGreaterThanOrEqual(8000);
        expect(grabbar(x / 2, z / 2), `${spec.id} ${n}`).toBe(true);
        const ahead = spotAhead({ x, z }, yaw);
        expect(ground(ahead.x, ahead.z), `${spec.id} ${n}: Blick bergauf`).toBeGreaterThan(ground(x, z));
        for (const other of spots.slice(0, n)) expect(Math.hypot(other.x - x, other.z - z)).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it('gehören zur Adresse', () => {
    expect(parseRoute('#/welt/mutschelbach?abbauberg=kalkberg')).toMatchObject({ abbauberg: 'kalkberg' });
    expect(parseRoute('#/welt/mutschelbach?abbauberg=../x')).not.toHaveProperty('abbauberg');
  });
});
