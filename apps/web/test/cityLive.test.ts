/*
 * Eine Klasse baut gemeinsam in ihrer Stadt, mit der echten Verbindung, der echten Welt und dem echten Spieleserver, der selbst
 * mitrechnet. Läuft nur mit `STADT_SERVER`, der Adresse eines lokalen Servers (`corepack pnpm --filter @brett-und-blatt/server dev`):
 *
 *   STADT_SERVER=http://127.0.0.1:8787 corepack pnpm exec vitest run apps/web/test/cityLive.test.ts
 */
import { LiveDigWork, carriedUnits, type DigCommand, type LiveClock, type WorkInput, type WorkPlace } from '@brett-und-blatt/graben';
import { saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import type { LivePoint } from '@brett-und-blatt/werkort/live';
import { DEPOSITS, DIG_VERSIONS, digPlace, holeSpielWelt, withArea } from '@brett-und-blatt/world-mutschelbach';
import { CITY_RULES } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cityLive, cityRequest, type City } from '../src/lib/cityWork';
import type { GroupLive, LiveSite, LiveState } from '../src/lib/groupLive';
import { newToken } from '../src/lib/workGroups';

const { server } = vi.hoisted(() => ({ server: process.env['STADT_SERVER'] ?? '' }));
vi.mock('../src/lib/server', () => ({ GAME_SERVER: server }));
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(server);
const ORIGIN = 'http://localhost:5173';
const RealSocket = globalThis.WebSocket;
const realFetch = globalThis.fetch;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const sockets = new Set<WebSocket>();
const warnings: string[] = [];

class Site implements LiveSite<DigCommand> {
  constructor(readonly work: LiveDigWork) {}
  tick(ms: number): void { this.work.liveTick(ms); }
  act(who: string, c: DigCommand | null): void { if (c) this.work.apply(who, c); }
  away(): void {}
  left(who: string): void { this.work.forget(who); }
  reload(): void {}
  snapshot(): Worksite { return this.work.snapshot(); }
}

let ground: { welt: ReturnType<typeof holeSpielWelt>; place: WorkPlace } | null = null;
const home = () => (ground ??= ((welt) => ({ welt, place: digPlace(welt, DEPOSITS) }))(holeSpielWelt()));

class Phone {
  site: Site | null = null;
  you = '';
  state: LiveState = 'connecting';
  online: readonly string[] = [];
  banned = 0;
  input: WorkInput | null = null;
  readonly live: GroupLive<DigCommand, Site>;
  private readonly timer: ReturnType<typeof setInterval>;
  constructor(city: City, readonly key: string, version = CITY_RULES) {
    this.live = cityLive<Site>({
      city, key, version, world: DIG_VERSIONS,
      build: (worksite, you, base, send) => {
        const clock: LiveClock = { ms: base.ms };
        this.you = you;
        return new Site(new LiveDigWork(withArea(home().welt, worksite, DEPOSITS), home().place, clock, you, send));
      },
      onSite: (site) => { this.site = site; },
      onState: (state) => { this.state = state; },
      onOnline: (people) => { this.online = people; },
      onBanned: (until) => { this.banned = until; },
    });
    this.live.open();
    this.timer = setInterval(() => {
      this.live.frame(0.05);
      this.site?.work.step(0.05, this.input ?? { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } });
    }, 50);
  }
  text(): string { return JSON.stringify(saveWorksite({ ...this.site!.snapshot(), revision: 0, tick: 0 })); }
  columns(): number { return this.site!.work.pitStates().reduce((sum, { columns }) => sum + columns.length, 0); }
  stop(): void { this.live.close(); clearInterval(this.timer); }
}

const until = async (what: () => boolean, name: string, ms = 20_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await pause(50)) if (what()) return;
  throw new Error(`zu lange: ${name}`);
};
const samePoint = (a: LivePoint | null, b: LivePoint | null) => a !== null && b !== null && a.tick === b.tick && a.seq === b.seq;
async function expectSame(phones: Phone[]): Promise<void> {
  await until(() => phones.every((p) => p.state === 'open' && p.live.waiting === 0), 'alles angekommen');
  await until(() => {
    phones.forEach((p) => p.live.catchUp());
    return phones.every((p) => samePoint(p.live.point, phones[0]!.live.point));
  }, 'gleicher Takt');
  for (const p of phones) expect(p.text()).toBe(phones[0]!.text());
}
/** Jede Person gräbt an einer anderen Stelle am Start. */
const dig = (n: number): WorkInput => {
  const feet = { x: DEPOSITS.start.x + n * 4, z: DEPOSITS.start.z };
  return { dig: true, dump: null, aim: { x: feet.x + 1, z: feet.z + 2 }, feet };
};
const post = async (path: string, body: unknown) => {
  const response = await fetch(server + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return (await response.json()) as Record<string, unknown>;
};

describe.runIf(server)('Gemeinsame Stadt am lokalen Spieleserver', () => {
  // Ausweise einer Klasse haben eine freiere Form als der Schlüssel für die öffentliche Stadt.
  const [lead, mia, ben, stranger] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), newToken()] as [string, string, string, string];
  const phones: Phone[] = [];
  const day = { from: Date.now() - 60_000, to: Date.now() + 3_600_000 };
  let city: City = 'offen';
  let klass = '';
  beforeAll(async () => {
    expect(local, 'STADT_SERVER muss ein lokaler Server sein').toBe(true);
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => realFetch(url, { ...init, headers: { ...init.headers, Origin: ORIGIN } }));
    vi.stubGlobal('WebSocket', class extends RealSocket {
      constructor(url: string) {
        super(url, { headers: { Origin: ORIGIN } } as never);
        sockets.add(this);
        this.addEventListener('close', () => sockets.delete(this));
      }
    });
    vi.spyOn(console, 'warn').mockImplementation((text) => void warnings.push(String(text)));
    const code = (await post('/klassen', { className: 'Stadtprobe', token: lead, name: 'Leitung', avatar: '🦊' })).code as string;
    city = { klasse: code };
    klass = `/klassen/${encodeURIComponent(code)}`;
    for (const [token, name] of [[mia, 'Mia'], [ben, 'Ben']]) await post(klass, { action: 'join', token, name, avatar: '🐻' });
  });
  afterAll(() => {
    phones.forEach((p) => p.stop());
    vi.unstubAllGlobals();
  });

  it('zwei graben zugleich, auch über einen Abbruch hinweg, und der Server hat denselben Stand', async () => {
    phones.push(new Phone(city, mia), new Phone(city, ben));
    await until(() => phones.every((p) => p.state === 'open' && p.online.length === 2), 'verbunden', 40_000);
    phones.forEach((p, n) => (p.input = dig(n)));
    await pause(3000);
    [...sockets][0]?.close();
    await pause(3000);
    phones.forEach((p) => (p.input = null));
    await pause(500);
    await expectSame(phones);
    for (const p of phones) expect(carriedUnits(p.site!.work.bag)).toBeGreaterThan(0);
    // Wer nachsieht, lässt den Server sichern; weicht ein Gerät von ihm ab, meldet es das.
    const people = (await cityRequest(city, lead, 'people', day))!;
    expect(people.status).toBe(200);
    expect((people.value.people as { name: string }[]).map((p) => p.name).sort()).toEqual(['Ben', 'Mia']);
    for (const p of people.value.people as { place: string | null }[]) expect(p.place).toBeTruthy();
    await pause(1000);
    await expectSame(phones);
    expect(warnings).toEqual([]);
  }, 90_000);

  it('wo noch niemand gebaut hat, sieht die Leitung eine leere Liste und legt nichts an', async () => {
    const code = (await post('/klassen', { className: 'Leer', token: lead, name: 'Leitung', avatar: '🦊' })).code as string;
    expect((await cityRequest({ klasse: code }, lead, 'people', day))!.value).toMatchObject({ people: [] });
    expect((await cityRequest({ klasse: code }, lead, 'revert', { ...day, who: 'leitung' }))!.status).toBe(409);
    await post(`/klassen/${encodeURIComponent(code)}`, { action: 'dissolve', token: lead });
  });

  it('Fremde kommen nicht hinein, und die Leitung kann nur, wer sie hat', async () => {
    expect((await cityRequest(city, stranger, 'load'))!.status).toBe(403);
    for (const action of ['people', 'revert', 'ban']) expect((await cityRequest(city, mia, action, { ...day, who: phones[1]!.you }))!.status).toBe(403);
    const other = new Phone(city, mia, 'andere');
    await until(() => other.state === 'version', 'andere Fassung');
    other.stop();
  }, 30_000);

  it('die Leitung nimmt zurück, was Mia gegraben hat, und sperrt sie', async () => {
    const [a, b] = phones as [Phone, Phone];
    const before = a.columns();
    const ask = { ...day, who: a.you };
    const probe = (await cityRequest(city, lead, 'revert', ask))!;
    expect(probe.value.places).toBeGreaterThan(0);
    await pause(500);
    expect(a.columns()).toBe(before);
    expect((await cityRequest(city, lead, 'revert', { ...ask, probe: false }))!.value).toEqual(probe.value);
    await until(() => b.columns() === before - (probe.value.places as number), 'zurück');
    await expectSame(phones);
    expect((await cityRequest(city, lead, 'ban', { who: a.you, until: Date.now() + 600_000 }))!.ok).toBe(true);
    await until(() => a.banned > 0, 'gesperrt');
    // Auch wer in der Zeit nichts getan hat, bleibt zu finden, solange die Sperre gilt; die Rücknahme steht selbst in der Liste.
    const later = (await cityRequest(city, lead, 'people', { from: Date.now() + 1e6, to: Date.now() + 2e6 }))!.value.people;
    expect(later).toMatchObject([{ who: a.you, name: 'Mia', places: 0 }]);
    expect((await cityRequest(city, lead, 'people', day))!.value.people).toContainEqual(expect.objectContaining({ who: 'leitung', places: probe.value.places }));
    const left = b.columns();
    a.input = dig(5);
    await pause(1500);
    a.input = null;
    await expectSame(phones);
    expect(b.columns()).toBe(left);
    expect(warnings).toEqual([]);
  }, 60_000);

  it('wer die Klasse verlässt, verschwindet samt Beutel; mit der Klasse verschwindet die Stadt', async () => {
    const [a, b] = phones as [Phone, Phone];
    expect(b.text()).toContain(`person:${a.you}`);
    await post(klass, { action: 'leave', token: mia });
    await until(() => a.state === 'denied', 'abgemeldet');
    await until(() => !b.text().includes(`person:${a.you}`), 'Beutel weg');
    b.stop();
    await pause(1500);
    const back = new Phone(city, ben);
    phones.push(back);
    await until(() => back.state === 'open', 'wieder da');
    expect(back.columns()).toBe(b.columns());
    await post(klass, { action: 'dissolve', token: lead });
    await until(() => back.state === 'denied', 'Klasse aufgelöst');
    expect((await cityRequest(city, ben, 'load'))!.status).toBe(403);
  }, 60_000);

  it('in der öffentlichen Stadt darf jeder mitmachen, aber niemand leiten; Vergessen geht selbst', async () => {
    const one = new Phone('offen', stranger);
    phones.push(one);
    await until(() => one.state === 'open', 'öffentlich');
    one.input = dig(3);
    await pause(1500);
    one.input = null;
    expect((await cityRequest('offen', 'ausgedacht', 'load'))!.status).toBe(403);
    for (const action of ['people', 'revert', 'ban']) expect((await cityRequest('offen', stranger, action, day))!.status).toBe(403);
    expect((await cityRequest('offen', stranger, 'forget'))!.ok).toBe(true);
    await until(() => one.state === 'denied', 'vergessen');
    expect(JSON.stringify((await cityRequest('offen', stranger, 'load'))!.value)).not.toContain(`person:${one.you}`);
  }, 60_000);
});
