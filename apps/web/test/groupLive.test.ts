/*
 * Drei Geräte graben gleichzeitig am gemeinsamen Hang ihrer Gruppe, mit der echten Verbindung, der echten Welt und dem echten
 * Spieleserver. Läuft nur mit `GRUPPEN_SERVER`, der Adresse eines lokalen Servers (`corepack pnpm --filter @brett-und-blatt/server dev`):
 *
 *   GRUPPEN_SERVER=http://127.0.0.1:8787 corepack pnpm exec vitest run apps/web/test/groupLive.test.ts
 */
import { LiveDigWork, carriedUnits, type DigCommand, type LiveClock, type WorkInput } from '@brett-und-blatt/graben';
import { saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import type { LivePoint } from '@brett-und-blatt/werkort/live';
import { DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GroupLive, type LiveSite, type LiveState } from '../src/lib/groupLive';
import { groupRequest, newToken } from '../src/lib/workGroups';

const { server } = vi.hoisted(() => ({ server: process.env['GRUPPEN_SERVER'] ?? '' }));
vi.mock('../src/lib/server', () => ({ GAME_SERVER: server }));
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(server);
const ORIGIN = 'http://localhost:5173';
const RealSocket = globalThis.WebSocket;
const realFetch = globalThis.fetch;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

class Dig implements LiveSite<DigCommand> {
  constructor(readonly work: LiveDigWork) {}
  tick(ms: number): void { this.work.liveTick(ms); }
  act(who: string, c: DigCommand): void { this.work.apply(who, c); }
  away(): void { /* ohne Fabrik nichts nachzuholen; der Wald folgt der Uhr */ }
  left(who: string): void { this.work.forget(who); }
  reload(): void { /* nichts Flüchtiges */ }
  snapshot(): Worksite { return this.work.snapshot(); }
}

const sockets = new Set<WebSocket>();
const errors: string[] = [];

class Phone {
  site: Dig | null = null;
  state: LiveState = 'connecting';
  online: readonly string[] = [];
  sites = 0;
  readonly live: GroupLive<DigCommand, Dig>;
  private readonly timer: ReturnType<typeof setInterval>;
  input: WorkInput | null = null;
  constructor(readonly group: string, readonly key: string, version = 'probe-1') {
    const welt = holeSpielWelt();
    this.live = new GroupLive<DigCommand, Dig>({
      group, key, version, world: DIG_VERSIONS,
      first: () => freshDigSite(welt, 'gemeinsam-probe', DEPOSITS),
      build: (worksite, you, base, send) => {
        const clock: LiveClock = { ms: base.ms };
        return new Dig(new LiveDigWork(worksite, digPlace(welt, DEPOSITS), clock, you, send));
      },
      call: (action, more) => groupRequest(group, { key, action, ...more }),
      onSite: (site) => { this.site = site; this.sites++; },
      onState: (state) => { this.state = state; },
      onOnline: (people) => { this.online = people; },
    });
    this.live.open();
    this.timer = setInterval(() => {
      this.live.frame(0.05);
      if (this.site) this.site.work.step(0.05, this.input ?? { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } });
    }, 50);
  }
  entries(): Record<string, string> { return saveWorksite({ ...this.site!.snapshot(), revision: 0 }); }
  text(): string { return JSON.stringify(this.entries()); }
  stop(): void { this.live.close(); clearInterval(this.timer); }
}

const until = async (what: () => boolean, name: string, ms = 20_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await pause(50)) if (what()) return;
  throw new Error(`zu lange: ${name}`);
};
const samePoint = (a: LivePoint | null, b: LivePoint | null) => a !== null && b !== null && a.tick === b.tick && a.seq === b.seq;
/** Wartet auf einen Augenblick, in dem alle gleich weit gerechnet haben, und vergleicht dann den ganzen Stand. */
async function expectSame(phones: Phone[]): Promise<void> {
  await until(() => phones.every((p) => p.state === 'open' && p.live.waiting === 0), 'alles angekommen');
  await until(() => {
    phones.forEach((p) => p.live.catchUp());
    return phones.every((p) => samePoint(p.live.point, phones[0]!.live.point));
  }, 'gleicher Takt');
  const first = phones[0]!.entries();
  // Je Eintrag, damit eine Abweichung lesbar bleibt.
  for (const p of phones) for (const [name, text] of Object.entries(p.entries())) expect(text, name).toBe(first[name]);
}

describe.runIf(server)('Gemeinsam bauen am lokalen Spieleserver', () => {
  let id = '';
  const keys = [newToken(), newToken(), newToken()];
  const phones: Phone[] = [];
  const spots = DEPOSITS.start;
  beforeAll(async () => {
    expect(local, 'GRUPPEN_SERVER muss ein lokaler Server sein').toBe(true);
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => realFetch(url, { ...init, headers: { ...init.headers, Origin: ORIGIN } }));
    vi.stubGlobal('WebSocket', class extends RealSocket {
      constructor(url: string) {
        super(url, { headers: { Origin: ORIGIN } } as never);
        sockets.add(this);
        this.addEventListener('close', () => sockets.delete(this));
      }
    });
    vi.spyOn(console, 'warn').mockImplementation((text) => void errors.push(String(text)));
    const made = (await groupRequest(null, { key: keys[0], name: 'Mia' }))!;
    id = made.value.id as string;
    const { invite } = (await groupRequest(id, { key: keys[0], action: 'invite' }))!.value;
    for (const [n, name] of [[1, 'Ben'], [2, 'Eda']] as const) expect((await groupRequest(id, { key: keys[n], action: 'join', name, invite }))!.ok).toBe(true);
  });
  afterAll(() => {
    phones.forEach((p) => p.stop());
    vi.unstubAllGlobals();
  });

  /** Die Lager liegen am Start; jede Person gräbt an einer anderen Stelle. */
  const dig = (n: number, k = 0): WorkInput => {
    const { x, z } = spots;
    const feet = { x: x + n * 4, z: z + k };
    return { dig: true, dump: null, aim: { x: feet.x + 1, z: feet.z + 2 }, feet };
  };

  it('zwei fangen zugleich an, und beide sehen dasselbe', async () => {
    phones.push(new Phone(id, keys[0]!), new Phone(id, keys[1]!));
    await until(() => phones.every((p) => p.state === 'open'), 'verbunden');
    await until(() => phones.every((p) => p.online.length === 2), 'beide da');
    phones.forEach((p, n) => (p.input = dig(n)));
    await pause(5000);
    phones.forEach((p) => (p.input = null));
    await expectSame(phones);
    for (const p of phones) expect(carriedUnits(p.site!.work.bag)).toBeGreaterThan(0);
  }, 60_000);

  it('Abbrüche, Nachzügler und die Sicherung des Servers ändern daran nichts', async () => {
    phones.push(new Phone(id, keys[2]!));
    await until(() => phones[2]!.state === 'open', 'die Dritte ist da');
    const spoil = () => {
      // Die Dritte rechnet einmal falsch: Bei der Sicherung fällt es auf, und wer nicht zum gespeicherten Stand passt, lädt neu.
      const [x, z] = [Math.round(spots.x * 100), Math.round(spots.z * 100)];
      phones[2]!.site!.work.apply('0000dead', { k: 'dig', aim: [x, z + 200], feet: [x, z] });
      expect(phones[2]!.text()).toContain('person:0000dead');
    };
    for (let k = 0; k < 24; k++) {
      if (k === 15) spoil();
      phones.forEach((p, n) => (p.input = k % 4 === n ? null : { ...dig(n, (k % 6) - 3), ...(k % 5 === 4 ? { dig: false, dump: p.site?.work.bag.materials[0]?.[0] ?? null } : {}) }));
      await pause(3000);
      if (k < 14 && k % 3 === 2) [...sockets][k % sockets.size]?.close();
    }
    phones.forEach((p) => (p.input = null));
    await expectSame(phones);
    // Nach gut einer Minute ist gesichert, und die Abweichung ist verschwunden.
    const answer = (await groupRequest(id, { key: keys[0], action: 'siteLoad', site: 'gemeinsam' }))!;
    expect(answer.value.revision).toBeGreaterThan(0);
    expect(errors.length).toBeGreaterThan(0);
    // Fiel ein Abbruch genau in die Sicherung, haben auch andere neu geladen, aber nicht ständig.
    for (const p of phones) expect(p.sites).toBeLessThan(5);
  }, 180_000);

  it('wer später kommt, findet denselben Hang; eine andere Fassung kommt nicht dazwischen', async () => {
    const late = new Phone(id, keys[1]!);
    phones.push(late);
    await until(() => late.state === 'open', 'Nachzügler');
    await expectSame(phones);
    const other = new Phone(id, keys[1]!, 'probe-2');
    await until(() => other.state === 'version', 'andere Fassung');
    other.stop();
  }, 60_000);

  it('wer herausgenommen wird, baut nicht mehr mit und behält den Beutel; wer geht, nimmt ihn mit', async () => {
    const eda = phones[2]!;
    const group = (await groupRequest(id, { key: keys[2], action: 'view' }))!.value.group as { you: string };
    const bag = `person:${group.you}`;
    expect(phones[0]!.text()).toContain(bag);
    await groupRequest(id, { key: keys[0], action: 'remove', member: group.you });
    await until(() => eda.state === 'denied', 'abgemeldet');
    const rest = phones.filter((p) => p !== eda);
    await pause(1000);
    await expectSame(rest);
    expect(rest[0]!.text()).toContain(bag);
    const own = (await groupRequest(id, { key: keys[2], action: 'siteLoad', site: 'gemeinsam' }))!;
    expect(Object.keys(own.value.entries as object)).toEqual([bag]);
    expect((await groupRequest(id, { key: keys[2], action: 'leave' }))!.ok).toBe(true);
    await pause(1000);
    await expectSame(rest);
    expect(rest[0]!.text()).not.toContain(bag);
  }, 60_000);

  it('nach einer Pause geht es am selben Stand weiter', async () => {
    const before = phones[0]!.site!.work;
    phones.forEach((p) => p.stop());
    await pause(2000);
    const back = new Phone(id, keys[0]!);
    phones.push(back);
    await until(() => back.state === 'open', 'wieder da');
    await pause(1000);
    expect(back.site!.work.bag).toEqual(before.bag);
  }, 60_000);
});
