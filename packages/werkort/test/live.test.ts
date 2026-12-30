/*
 * Mehrere Geräte an einer Reihe, mit Verzögerung, Abbrüchen, Neuladen, Neustart des Servers und verlorenen Ständen. Die Welt hier rechnet
 * absichtlich so, dass jede Abweichung in Takt, Reihenfolge oder Uhr am Ende sichtbar ist.
 */
import { describe, expect, it } from 'vitest';
import { LiveQueue, LiveReplica, newQueue, type Beat, type Entry, type LivePoint, type LiveWorld, type QueueState, type Welcome } from '../src/live';

const mix = (h: number, n: number): number => (Math.imul(h ^ n, 16777619) + (n % 97)) >>> 0;
class Toy implements LiveWorld<number> {
  /** Verfällt beim Neuladen, wie „Zurück“ in der Fabrik. */
  private undo = 0;
  constructor(public h = 1, public bags: Record<string, number> = {}) {}
  tick(ms: number): void { this.h = mix(this.h, ms % 1000); }
  act(who: string, c: number): void { this.h = mix(this.h, c + this.undo++); this.bags[who] = (this.bags[who] ?? 0) + 1; }
  away(from: number, to: number): void { this.h = mix(this.h, to - from); }
  left(who: string): void { delete this.bags[who]; }
  reload(): void { this.undo = 0; }
  get text(): string { return JSON.stringify([this.h, this.bags]); }
}

const rng = (seed: number) => () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);

/** Server mit Ablage: `disk` ist, was einen Neustart übersteht. */
class Server {
  disk: { state: QueueState; log: Map<number, Entry<number>>; world: string; base: LivePoint };
  queue: LiveQueue<number>;
  phones = new Set<Phone>();
  constructor(readonly now: () => number) {
    const state = newQueue('1', now());
    this.disk = { state, log: new Map(), world: new Toy().text, base: { ...state.base } };
    this.queue = this.load();
  }
  private load(): LiveQueue<number> {
    return new LiveQueue(structuredClone(this.disk.state), [...this.disk.log.values()].sort((a, b) => a.seq - b.seq), this.now());
  }
  beat(): void {
    const beat = this.queue.flush(this.now());
    for (const e of beat.entries) this.disk.log.set(e.seq, structuredClone(e));
    this.disk.state = structuredClone(this.queue.state);
    for (const phone of this.phones) phone.inbox({ beat: structuredClone(beat) });
  }
  store(world: string, point: LivePoint): void {
    if (!this.queue.mayStore(point)) return;
    for (const seq of this.queue.stored(point, this.now())) this.disk.log.delete(seq);
    Object.assign(this.disk, { world, base: point, state: structuredClone(this.queue.state) });
  }
  restart(): void {
    for (const phone of [...this.phones]) phone.cut();
    this.queue = this.load();
  }
}

type Mail = { beat: Beat<number> } | { welcome: Welcome<number> };
class Phone {
  world!: Toy;
  replica: LiveReplica<number> | null = null;
  mail: { at: number; mail: Mail }[] = [];
  online = false;
  lines = 0;
  reloads = 0;
  dev = '';
  constructor(readonly who: string, readonly server: Server, readonly random: () => number, readonly loseSaves = false) {}
  inbox(mail: Mail): void { this.mail.push({ at: Math.max(this.server.now() + this.random() * 200, this.mail.at(-1)?.at ?? 0), mail }); }
  connect(): void {
    if (!this.replica) {
      this.dev = `${this.who}-${this.lines++}`;
      const { world, base } = this.server.disk;
      const [h, bags] = JSON.parse(world) as [number, Record<string, number>];
      this.world = new Toy(h, bags);
      const line = () => this.lines;
      this.replica = new LiveReplica<number>(this.world, this.dev, { ...base }, {
        send: (n, c) => { if (!this.online) return;
          // Eine Leitung verliert nichts still: Fehlt etwas, ist sie abgerissen, mal vor, mal nach dem Ankommen.
          const lost = this.random();
          if (lost < 0.01) return this.cut();
          if (!this.server.queue.act(this.dev, n, c, this.server.now())) this.cut();
          else if (lost < 0.02) this.cut(); },
        save: (point, mine) => { if (mine && this.online && !(this.loseSaves && line() % 2)) this.server.store(this.world.text, point); },
      });
    }
    const welcome = this.server.queue.join(this.who, this.dev, '1', this.server.now());
    if (welcome === 'version') throw new Error('version');
    this.online = true;
    this.mail = [];
    this.server.phones.add(this);
    this.inbox({ welcome: structuredClone(welcome) });
  }
  cut(): void {
    this.online = false;
    this.mail = [];
    this.server.phones.delete(this);
    this.server.queue.leave(this.dev, this.server.now());
  }
  forgetPage(): void { this.cut(); this.replica = null; this.reloads++; }
  read(): void {
    while (this.mail[0] && this.mail[0].at <= this.server.now()) {
      const { mail } = this.mail.shift()!;
      const whole = 'beat' in mail ? this.replica!.receive(mail.beat) : this.replica!.welcome(mail.welcome);
      if (!whole) { this.forgetPage(); return this.connect(); }
    }
  }
}

function play(seed: number, minutes: number) {
  const random = rng(seed);
  let now = 1e12;
  const server = new Server(() => now);
  const phones = ['mia', 'ben', 'mia', 'eda'].map((who, n) => new Phone(who, server, random, n === 1));
  for (let ms = 0; ms < minutes * 60_000; ms += 100, now += 100) {
    for (const phone of phones) {
      if (!phone.online) { if (random() < 0.02) phone.connect(); continue; }
      phone.read();
      if (random() < 0.1) phone.replica!.act(Math.floor(random() * 1000));
      phone.replica!.frame(0.1);
      if (random() < 0.002) phone.cut();
      else if (random() < 0.0007) phone.forgetPage();
    }
    if (ms % 200 === 0) server.beat();
    if (random() < 0.0004) server.restart();
    if (random() < 0.0003) { for (const p of phones) if (p.online) p.cut(); server.beat(); now += 3_600_000; }
  }
  for (const phone of phones) if (!phone.online) phone.connect();
  for (let k = 0; k < 300; k++, now += 100) { for (const phone of phones) phone.online ? phone.read() : phone.connect(); server.beat(); }
  now += 1000;
  for (const phone of phones) { phone.read(); phone.replica!.catchUp(); }
  return { phones, server };
}

describe('Gleichzeitiges Bauen: eine Reihe für alle', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('nach zehn Minuten mit Störungen stehen alle gleich (Lauf %i)', (seed) => {
    const { phones, server } = play(seed, 10);
    const [first] = phones;
    expect(Object.keys(first!.world.bags).length).toBeGreaterThan(1);
    for (const phone of phones) {
      expect(phone.replica!.waiting).toBe(0);
      expect(phone.replica!.point).toEqual(first!.replica!.point);
      expect(phone.world.text).toBe(first!.world.text);
    }
    // Die Ablage wächst nicht mit.
    expect(server.disk.base.seq).toBeGreaterThan(0);
    expect(server.disk.log.size).toBeLessThan(1500);
    // Und wer jetzt erst kommt, landet beim selben Stand.
    const late = new Phone('zoe', server, () => 0.5);
    late.connect();
    late.mail.forEach((m) => (m.at = 0));
    late.read();
    late.replica!.catchUp();
    expect(late.world.text).toBe(first!.world.text);
  });

  it('zeigt einen eigenen Handgriff im nächsten Bild, ein fremder wartet im gewohnten Abstand', () => {
    const queue = new LiveQueue<string>(newQueue('1', 0), [], 0);
    const done: string[] = [];
    const world = { tick() {}, act: (_who: string, c: string) => void done.push(c), away() {}, left() {}, reload() {} };
    const welcome = queue.join('mia', 'a', '1', 0);
    if (welcome === 'version') throw new Error('version');
    queue.join('ben', 'b', '1', 0);
    const replica = new LiveReplica<string>(world, 'a', { ...queue.state.base }, { send() {}, save() {} });
    replica.welcome(welcome);
    replica.receive(queue.flush(0));
    replica.catchUp();
    queue.act('b', 1, 'fremd', 250);
    replica.receive(queue.flush(250));
    replica.frame(0.01);
    expect(done).toEqual([]);
    replica.act('eigen');
    queue.act('a', 1, 'eigen', 300);
    replica.receive(queue.flush(300));
    replica.frame(0.01);
    expect(done).toEqual(['fremd', 'eigen']);
  });

  it('jeder Handgriff zählt genau einmal, auch doppelt geschickt und nach einem Abbruch', () => {
    let now = 0;
    const queue = new LiveQueue<string>(newQueue('1', now), [], now);
    queue.join('mia', 'a', '1', now);
    expect(queue.act('a', 1, 'x', now)).toBe(true);
    expect(queue.act('a', 1, 'x', now)).toBe(false);
    expect(queue.act('a', 3, 'z', now)).toBe(false);
    expect(queue.act('fremd', 1, 'x', now)).toBe(false);
    now += 200;
    expect(queue.flush(now).entries.map(({ act }) => act.k)).toEqual(['do']);
    queue.leave('a', now);
    const back = queue.join('mia', 'a', '1', (now += 5000));
    expect(back).toMatchObject({ n: 1, log: [{ seq: 1 }] });
    expect(queue.flush(now).entries).toMatchObject([{ act: { k: 'away', from: 200, to: 5200 } }]);
  });

  it('mit einer anderen Fassung kommt man nur herein, wenn niemand da ist', () => {
    const queue = new LiveQueue<string>(newQueue('1', 0), [], 0);
    queue.join('mia', 'a', '1', 0);
    expect(queue.join('ben', 'b', '2', 0)).toBe('version');
    queue.leave('a', 0);
    expect(queue.join('ben', 'b', '2', 0)).toMatchObject({ n: 0 });
    expect(queue.join('mia', 'a', '1', 0)).toBe('version');
  });

  it('nimmt nur den Stand, um den gebeten wurde', () => {
    const queue = new LiveQueue<string>(newQueue('1', 0), [], 0);
    queue.join('mia', 'a', '1', 0);
    queue.act('a', 1, 'x', 0);
    queue.flush(100);
    const asked = queue.flush(61_000).entries.at(-1)!;
    expect(asked.act).toEqual({ k: 'save', by: 'a' });
    expect(queue.mayStore({ seq: 1, tick: 1, ms: 0 })).toBe(false);
    const point = { seq: asked.seq, tick: asked.tick, ms: 0 };
    expect(queue.mayStore(point)).toBe(true);
    expect(queue.stored(point, 61_500)).toEqual([1, 2]);
    expect(queue.mayStore(point)).toBe(false);
  });
});
