/*
 * Drei Geräte graben gleichzeitig am gemeinsamen Hang ihrer Gruppe, mit der echten Verbindung, der echten Welt und dem echten
 * Spieleserver. Läuft nur mit `GRUPPEN_SERVER`, der Adresse eines lokalen Servers (`corepack pnpm --filter @brett-und-blatt/server dev`):
 *
 *   GRUPPEN_SERVER=http://127.0.0.1:8787 corepack pnpm exec vitest run apps/web/test/groupLive.test.ts
 */
import { LiveDigWork, carriedUnits, type LiveClock, type WorkInput } from '@brett-und-blatt/graben';
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { EMPTY_BAG, EMPTY_GEAR, changeWare, saveWorksite } from '@brett-und-blatt/werkort';
import type { LivePoint } from '@brett-und-blatt/werkort/live';
import { DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GroupSite, loadShared, type GroupCommand } from '../src/console/gruppen/groupSite';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import { GroupLive, type LiveState } from '../src/lib/groupLive';
import { groupRequest, newToken } from '../src/lib/workGroups';

const { server } = vi.hoisted(() => ({ server: process.env['GRUPPEN_SERVER'] ?? '' }));
vi.mock('../src/lib/server', () => ({ GAME_SERVER: server }));
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(server);
const ORIGIN = 'http://localhost:5173';
const RealSocket = globalThis.WebSocket;
const realFetch = globalThis.fetch;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

const sockets = new Set<WebSocket>();
const errors: string[] = [];
/** Wer in der neuen Gruppe schon 20 Holz im Beutel hat. */
const rich: string[] = [];

class Phone {
  site: GroupSite | null = null;
  state: LiveState = 'connecting';
  online: readonly string[] = [];
  sites = 0;
  readonly live: GroupLive<GroupCommand, GroupSite>;
  private readonly timer: ReturnType<typeof setInterval>;
  input: WorkInput | null = null;
  constructor(readonly group: string, readonly key: string, version = 'probe-1') {
    const welt = holeSpielWelt();
    this.live = new GroupLive<GroupCommand, GroupSite>({
      group, key, version, world: DIG_VERSIONS,
      // Ohne Fabrik wie eine ältere Gruppe; sie kommt beim ersten Sichern dazu.
      first: () => ({ ...freshDigSite(welt, 'gemeinsam-probe', DEPOSITS), hands: rich.map((member) => ({ member, bag: changeWare(EMPTY_BAG, WARE.wood, 20), gear: EMPTY_GEAR })) }),
      build: (worksite, you, base, send) => {
        const clock: LiveClock = { ms: base.ms };
        const place = digPlace(welt, DEPOSITS);
        return new GroupSite(new LiveDigWork(worksite, place, clock, you, send), loadShared(worksite, place, DIG_VERSIONS, base.ms), you, place, DIG_VERSIONS, send);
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
  entries(): Record<string, string> { return saveWorksite({ ...this.site!.snapshot(this.live.point!, false), revision: 0 }); }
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
  const keys = [newToken(), newToken(), newToken(), newToken(), newToken()];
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
    for (const [n, name] of [[1, 'Ben'], [2, 'Eda'], [3, 'Lea'], [4, 'Tom']] as const) expect((await groupRequest(id, { key: keys[n], action: 'join', name, invite }))!.ok).toBe(true);
    for (const key of keys.slice(3)) rich.push(((await groupRequest(id, { key, action: 'view' }))!.value.group as { you: string }).you);
    rich.sort();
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
    for (let k = 0; k < 24; k++) {
      phones.forEach((p, n) => (p.input = k % 4 === n ? null : { ...dig(n, (k % 6) - 3), ...(k % 5 === 4 ? { dig: false, dump: p.site?.work.bag.materials[0]?.[0] ?? null } : {}) }));
      await pause(3000);
      if (k < 14 && k % 3 === 2) [...sockets][k % sockets.size]?.close();
    }
    phones.forEach((p) => (p.input = null));
    await expectSame(phones);
    // Nach gut einer Minute ist gesichert.
    const answer = (await groupRequest(id, { key: keys[0], action: 'siteLoad', site: 'gemeinsam' }))!;
    expect(answer.value.revision).toBeGreaterThan(0);
    // Fiel ein Abbruch genau in die Sicherung, haben auch andere neu geladen, aber nicht ständig.
    for (const p of phones) expect(p.sites).toBeLessThan(6);
  }, 180_000);

  it('baut an der Fabrik, die beim Sichern dazugekommen ist, und alle rechnen sie gleich', async () => {
    await until(() => phones.every((p) => p.site?.factory != null && p.state === 'open'), 'Fabrik', 90_000);
    const at = (x: number, y: number): number => y * HANG.side + x;
    const heard: boolean[] = [];
    phones[1]!.site!.onFactory = ({ result }) => heard.push(result.ok);
    const quarry = { k: 'house', area: 0, type: BUILDING.quarry, at: at(46, 40), ware: -1 } as const;
    phones[0]!.site!.build(quarry);
    await until(() => heard.length === 1, 'ohne Holz');
    expect(heard).toEqual([false]);
    phones.push(new Phone(id, keys[3]!), new Phone(id, keys[4]!));
    await until(() => phones.every((p) => p.state === 'open'), 'zwei mit Holz');
    phones[3]!.site!.build(quarry);
    await until(() => heard.length === 2, 'Steinbruch');
    phones[4]!.site!.build({ k: 'house', area: 0, type: BUILDING['stack-yard'], at: at(46, 46), ware: -1 });
    phones[0]!.input = dig(0);
    await until(() => heard.length === 3, 'Stapelplatz');
    // Ein Gerät rechnet einmal falsch: Bei der Sicherung fällt es auf, und wer nicht zum gespeicherten Stand passt, lädt neu.
    // Sichern lässt der Server das Gerät mit der kleinsten Kennung; falsch rechnet das mit der größten, sonst gälte sein Stand.
    const dev = (p: Phone) => (p.live as unknown as { dev: string }).dev;
    const wrong = phones.reduce((a, b) => (dev(a) > dev(b) ? a : b));
    const [x, z] = [Math.round(spots.x * 100), Math.round(spots.z * 100)];
    wrong.site!.work.apply('0000dead', { k: 'dig', aim: [x, z + 200], feet: [x, z] });
    expect(wrong.text()).toContain('person:0000dead');
    await pause(75_000);
    phones[0]!.input = null;
    expect(heard).toEqual([false, true, true]);
    expect(errors.length).toBeGreaterThan(0);
    await expectSame(phones);
    for (const p of phones) expect(p.text().includes('person:0000dead')).toBe(false);
    const answer = (await groupRequest(id, { key: keys[0], action: 'siteLoad', site: 'gemeinsam' }))!;
    expect(Object.keys(answer.value.entries as object).some((key) => key.startsWith('fabrik:'))).toBe(true);
  }, 240_000);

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
