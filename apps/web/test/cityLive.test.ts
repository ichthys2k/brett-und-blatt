/*
 * Eine Klasse baut gemeinsam in ihrer Stadt, mit der echten Verbindung, der echten Welt und dem echten Spieleserver, der selbst
 * mitrechnet. Läuft nur mit `STADT_SERVER`, der Adresse eines lokalen Servers (`corepack pnpm --filter @brett-und-blatt/server dev`):
 *
 *   STADT_SERVER=http://127.0.0.1:8787 corepack pnpm exec vitest run apps/web/test/cityLive.test.ts
 */
import { BUILDING } from '@brett-und-blatt/fabrik';
import { areaAt } from '@brett-und-blatt/fabrik-gelaende/area';
import { foundMove } from '@brett-und-blatt/fabrik-gelaende/plots';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import type { CitySite } from '@brett-und-blatt/fabrik-gelaende/shared/city';
import type { FactoryNews, SiteCommand } from '@brett-und-blatt/fabrik-gelaende/shared/site';
import { citySite } from '@brett-und-blatt/fabrik-gelaende/cityDevice';
import { CITY_RULES } from '@brett-und-blatt/fabrik-gelaende/stadt';
import { carriedUnits, type WorkInput } from '@brett-und-blatt/graben';
import { renamedEntries, saveWorksite } from '@brett-und-blatt/werkort';
import type { LivePoint } from '@brett-und-blatt/werkort/live';
import { DEPOSITS, DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cityLive, cityRequest, friendWorldCreate, type City } from '../src/lib/cityWork';
import { newToken, type GroupLive, type LiveState } from '../src/lib/groupLive';

const { server } = vi.hoisted(() => ({ server: process.env['STADT_SERVER'] ?? '' }));
vi.mock('../src/lib/server', () => ({ GAME_SERVER: server }));
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(server);
const ORIGIN = 'http://localhost:5173';
const RealSocket = globalThis.WebSocket;
const realFetch = globalThis.fetch;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const sockets = new Set<WebSocket>();
/** Kein Netz: Neue Leitungen fallen sofort wieder zu. */
let offline = false;
const warnings: string[] = [];
/** Alles, was über die Leitungen kam. */
const heard: string[] = [];

class Phone {
  site: CitySite | null = null;
  you = '';
  state: LiveState = 'connecting';
  online: readonly string[] = [];
  banned = 0;
  input: WorkInput | null = null;
  news: FactoryNews[] = [];
  readonly live: GroupLive<SiteCommand, CitySite>;
  private readonly timer: ReturnType<typeof setInterval>;
  constructor(city: City, readonly key: string, version = CITY_RULES) {
    this.live = cityLive<CitySite>({
      city, key, version, world: DIG_VERSIONS,
      build: (worksite, you, base, send) => {
        this.you = you;
        return citySite(worksite, you, base, send, city === 'offen');
      },
      onSite: (site) => {
        this.site = site;
        site.onFactory = (news) => { if (news.mine) this.news.push(news); };
      },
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
  /** Jedes Gerät hat andere Nummern für die Personen; verglichen wird, was sie haben. Den Rest vergleicht der Fingerabdruck. */
  text(): string {
    const worksite = this.site!.snapshot(this.live.point!, false);
    const hands = worksite.hands.map(({ bag, gear }) => JSON.stringify({ bag, gear })).sort();
    return JSON.stringify([hands, renamedEntries(saveWorksite({ ...worksite, hands: [], revision: 0, tick: 0 }), (who) => who && 'jemand')]);
  }
  /** So viele Personen haben etwas im Beutel. */
  hands(): number { return this.site!.snapshot(this.live.point!, false).hands.length; }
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
  const [hands, entries] = JSON.parse(phones[0]!.text()) as [string[], Record<string, string>];
  for (const p of phones) {
    const [mine, own] = JSON.parse(p.text()) as [string[], Record<string, string>];
    // Nur die abweichenden Einträge nennen; der ganze Stand ist zu lang zum Lesen.
    expect(Object.keys({ ...entries, ...own }).filter((key) => entries[key] !== own[key]).map((key) => [key, entries[key]?.slice(0, 400), own[key]?.slice(0, 400)])).toEqual([]);
    expect(mine).toEqual(hands);
  }
}
/** Jede Person gräbt an einer anderen Stelle am Start. */
const dig = (n: number): WorkInput => {
  const feet = { x: DEPOSITS.start.x + n * 4, z: DEPOSITS.start.z };
  return { dig: true, dump: null, aim: { x: feet.x + 1, z: feet.z + 2 }, feet };
};
/** Kennung aus dem Protokoll, wie die Leitung sie sieht. */
const whoIs = async (city: City, key: string, name: string): Promise<string> => {
  const { people } = (await cityRequest(city, key, 'people', { from: Date.now() - 600_000, to: Date.now() + 60_000 }))!.value as { people: { who: string; name: string }[] };
  return people.find((p) => p.name === name)!.who;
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
        if (offline) this.addEventListener('open', () => this.close());
        this.addEventListener('close', () => sockets.delete(this));
        this.addEventListener('message', ({ data }) => heard.push(String(data)));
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
    // Geräte bekommen Ersatznummern, jedes andere; die Kennungen sieht nur die Leitung.
    const load = JSON.stringify((await cityRequest(city, mia, 'load'))!.value);
    for (const { who } of people.value.people as { who: string }[]) {
      expect(load).not.toContain(who);
      expect(heard.filter((text) => text.includes(who))).toEqual([]);
      for (const p of phones) expect(p.online).not.toContain(who);
    }
    expect(phones[0]!.online).toContain(phones[0]!.you);
    expect(phones[1]!.online).not.toContain(phones[0]!.you);
    expect(people.status).toBe(200);
    expect((people.value.people as { name: string }[]).map((p) => p.name).sort()).toEqual(['Ben', 'Mia']);
    for (const p of people.value.people as { place: string | null }[]) expect(p.place).toBeTruthy();
    // Nach Gebiet: Die Liste bleibt ganz, gezählt und zurückgenommen wird nur dort.
    const areas = people.value.areas as { place: string; places: number }[];
    expect(areas.length).toBeGreaterThan(0);
    const ofPlace = (await cityRequest(city, lead, 'people', { ...day, place: areas[0]!.place }))!.value;
    expect(ofPlace.areas).toEqual(areas);
    expect((ofPlace.people as unknown[]).length).toBeGreaterThan(0);
    expect((await cityRequest(city, lead, 'people', { ...day, place: 'Nirgendwo' }))!.value).toMatchObject({ people: [], areas });
    expect((await cityRequest(city, lead, 'revert', { ...day, who: await whoIs(city, lead, 'Mia'), probe: true, place: 'Nirgendwo' }))!.value).toEqual({ places: 0, kept: 0 });
    await pause(1000);
    await expectSame(phones);
    expect(warnings).toEqual([]);
  }, 90_000);

  it('ein Geländeauftrag kommt bei allen gleich an und lässt sich abbrechen', async () => {
    const [a, b] = phones as [Phone, Phone];
    // Neben dem Start ist frei; ein Stück weiter stehen Häuser.
    const spot = { i: Math.round(DEPOSITS.start.x / 2) - 6, j: Math.round(DEPOSITS.start.z / 2) - 6 };
    expect(a.site!.work.givePlan({ kind: 'flat', a: spot, b: { i: spot.i + 2, j: spot.j + 2 }, step: -1 })).toBe(true);
    await until(() => b.site!.work.orders.length === 1, 'Auftrag bei beiden');
    await expectSame(phones);
    // Selbst abgebrochen hebt sich im Protokoll auf; spätere Rücknahmen zählen dann nichts davon.
    a.site!.work.cancelOrder(a.site!.work.orders[0]!.id);
    await until(() => b.site!.work.orders.length === 0, 'abgebrochen');
    await expectSame(phones);
    expect(warnings).toEqual([]);
  }, 60_000);

  it('die Arbeiter der Stadt tragen ab und schütten auf, bei allen und am Server gleich', async () => {
    const [a, b] = phones as [Phone, Phone];
    // Östlich vom Start ist freie Wiese; westlich steht Wald, dort ruht ein Auftrag.
    const spot = { i: Math.round(DEPOSITS.start.x / 2) + 10, j: Math.round(DEPOSITS.start.z / 2) };
    const dam = { i: spot.i + 8, j: spot.j };
    const before = a.site!.work.cm(spot.i + 1, spot.j + 1);
    for (const [at, step] of [[spot, -1], [dam, 1]] as const) expect(b.site!.work.givePlan({ kind: 'flat', a: at, b: { i: at.i + 2, j: at.j + 2 }, step })).toBe(true);
    await until(() => a.site!.work.cm(spot.i + 1, spot.j + 1) < before, 'die Arbeiter graben', 40_000);
    await pause(3000);
    await expectSame(phones);
    // Wer nachsieht, lässt den Server sichern; weicht ein Gerät von ihm ab, meldet es das.
    expect((await cityRequest(city, lead, 'people', day))!.status).toBe(200);
    for (const { id } of a.site!.work.orders.filter((o) => !o.done)) b.site!.work.cancelOrder(id);
    await until(() => a.site!.work.orders.every((o) => o.done), 'abgebrochen');
    await pause(1000);
    await expectSame(phones);
    expect(warnings).toEqual([]);
  }, 90_000);

  it('wo noch niemand gebaut hat, sieht die Leitung eine leere Liste und legt nichts an', async () => {
    const code = (await post('/klassen', { className: 'Leer', token: lead, name: 'Leitung', avatar: '🦊' })).code as string;
    expect((await cityRequest({ klasse: code }, lead, 'people', day))!.value).toMatchObject({ people: [] });
    expect((await cityRequest({ klasse: code }, lead, 'revert', { ...day, who: 'leitung' }))!.status).toBe(409);
    expect((await cityRequest({ klasse: code }, lead, 'look', { have: 0 }))!.value).toEqual({ revision: 0 });
    await post(`/klassen/${encodeURIComponent(code)}`, { action: 'dissolve', token: lead });
  });

  it('wer die Stadt nur besucht, sieht den Stand ohne Kennungen, Fremde nicht', async () => {
    const seen = (await cityRequest(city, lead, 'look', { have: 0 }))!;
    expect(seen.status).toBe(200);
    expect(seen.value.revision).toBeGreaterThan(0);
    expect(Object.keys(seen.value.entries as object).filter((key) => /^person:|:(erbauer|vorrat|baustellen|fuhren|gleisplaene)$/.test(key))).toEqual([]);
    const people = (await cityRequest(city, lead, 'people', day))!.value.people as { name: string }[];
    expect(people).toHaveLength(2);
    // Zusehen zählt nicht als Mitbauen, und Unverändertes kommt kein zweites Mal.
    const again = (await cityRequest(city, lead, 'look', { have: seen.value.revision }))!;
    if (again.value.revision === seen.value.revision) expect(again.value.entries).toBeUndefined();
    expect((await cityRequest(city, stranger, 'look', { have: 0 }))!.status).toBe(403);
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
    const who = await whoIs(city, lead, 'Mia');
    const ask = { ...day, who };
    const probe = (await cityRequest(city, lead, 'revert', ask))!;
    expect(probe.value.places).toBeGreaterThan(0);
    await pause(500);
    expect(a.columns()).toBe(before);
    expect((await cityRequest(city, lead, 'revert', { ...ask, probe: false }))!.value).toEqual(probe.value);
    await until(() => b.columns() === before - (probe.value.places as number), 'zurück');
    await expectSame(phones);
    expect((await cityRequest(city, lead, 'ban', { who, until: Date.now() + 600_000 }))!.ok).toBe(true);
    await until(() => a.banned > 0, 'gesperrt');
    // Auch wer in der Zeit nichts getan hat, bleibt zu finden, solange die Sperre gilt; die Rücknahme steht selbst in der Liste.
    const later = (await cityRequest(city, lead, 'people', { from: Date.now() + 1e6, to: Date.now() + 2e6 }))!.value.people;
    expect(later).toMatchObject([{ who, name: 'Mia', places: 0 }]);
    expect((await cityRequest(city, lead, 'people', day))!.value.people).toContainEqual(expect.objectContaining({ who: 'leitung', places: probe.value.places }));
    const left = b.columns();
    a.input = dig(5);
    await pause(1500);
    a.input = null;
    await expectSame(phones);
    expect(b.columns()).toBe(left);
    expect(warnings).toEqual([]);
  }, 60_000);

  it('Ben baut in der Fabrik, alle sehen es, und die Leitung nimmt es zurück', async () => {
    const b = phones[1]!;
    const houses = (p: Phone) => p.site!.factory!.works.hills[0]!.site.buildings.size;
    const wood = () => b.site!.work.goods('wood');
    b.site!.build({ k: 'house', area: 0, type: BUILDING['stack-yard'], at: 46 * HANG.side + 46, ware: -1 });
    await until(() => b.news.length === 1, 'Antwort');
    // Ohne Holz geht es nicht; dieselbe Absage rechnen alle. Mit dem Schalter `stadt-anlieferung` wartet dort eine Baustelle.
    const sites = (p: Phone) => p.site!.factory!.works.hills[0]!.baustellen.length;
    const delivery = b.site!.factory!.works.fuhrwerk !== null;
    expect(wood()).toBe(0);
    if (delivery) {
      expect(b.news[0]!.result.ok).toBe(true);
      await until(() => phones.every((p) => sites(p) === 1), 'Baustelle bei beiden');
    } else expect(b.news[0]!.result).toEqual({ ok: false, reason: expect.stringContaining('Holz') });
    b.site!.build({ k: 'belt', area: 0, from: 40 * HANG.side + 40, way: '0000' });
    await until(() => b.news.length === 2, 'Bahn');
    expect(b.news[1]!.result).toMatchObject({ ok: true });
    await expectSame(phones);
    const lanes = () => phones[0]!.site!.factory!.works.hills[0]!.site.lanes.filter((v) => v !== 0).length;
    expect([lanes(), houses(phones[0]!)]).toEqual([5, 0]);
    const ask = { ...day, who: await whoIs(city, lead, 'Ben') };
    expect((await cityRequest(city, lead, 'revert', { ...ask, probe: false }))!.value).toMatchObject({ kept: 0 });
    await until(() => lanes() === 0 && sites(phones[0]!) === 0, 'zurück');
    await expectSame(phones);
    expect(warnings).toEqual([]);
  }, 60_000);

  it('die Leitung entfernt einen Bauplatz, und alle laden von selbst neu', async () => {
    const b = phones[1]!;
    const hills = (p: Phone) => p.site!.factory!.works.hills.length;
    const free = Array.from({ length: 100 }, (_, k) => areaAt((k % 10) - 14, Math.floor(k / 10) - 14)).filter((a) => a.buildable && a.existing === null).slice(0, 2);
    for (const [n, a] of free.entries()) {
      b.site!.build(foundMove(a, cityPlace().base));
      await until(() => phones.every((p) => hills(p) === 3 + n), 'Platz da');
    }
    b.site!.build({ k: 'belt', area: 3, from: 40 * 56 + 20, way: '00' });
    const lanes = (p: Phone, area: number) => p.site!.factory!.works.hills[area]?.site.lanes.filter((v) => v !== 0).length;
    await until(() => phones.every((p) => lanes(p, 3) === 3), 'Bahn auf dem zweiten');
    const plots = async () => (await cityRequest(city, lead, 'plots'))!.value.plots as { id: number; name: string }[];
    const [one, two] = await plots();
    expect((await cityRequest(city, ben, 'unplot', { id: one!.id }))!.status).toBe(403);
    expect((await cityRequest(city, lead, 'unplot', { id: 101 }))!.status).toBe(404);
    // Die Geräte sind gerade ohne Netz und bauen weiter: Ihr Zug träfe danach den falschen Platz und verfällt.
    [...sockets].forEach((s) => s.close());
    b.site!.build({ k: 'belt', area: 3, from: 30 * 56 + 20, way: '00' });
    expect((await cityRequest(city, lead, 'unplot', { id: one!.id }))!.value).toEqual({ ok: true });
    await until(() => phones.every((p) => p.state === 'open' && hills(p) === 3 && p.live.waiting === 0), 'neu geladen');
    await expectSame(phones);
    expect(lanes(b, 2)).toBe(3);
    expect(await plots()).toMatchObject([{ id: two!.id }]);
    // Danach geht es weiter wie sonst, auch das Zurücknehmen auf dem aufgerückten Platz.
    b.site!.build({ k: 'belt', area: 2, from: 20 * 56 + 20, way: '00' });
    await until(() => phones.every((p) => lanes(p, 2) === 6), 'weiterbauen');
    expect((await cityRequest(city, lead, 'revert', { ...day, who: await whoIs(city, lead, 'Ben'), probe: false }))!.value).toMatchObject({ places: 6 });
    await until(() => phones.every((p) => lanes(p, 2) === 0), 'zurück');
    await expectSame(phones);
    expect(warnings).toEqual([]);
  }, 90_000);

  it('wer die Klasse verlässt, verschwindet samt Beutel; mit der Klasse verschwindet die Stadt', async () => {
    const [a, b] = phones as [Phone, Phone];
    expect(b.hands()).toBe(2);
    await post(klass, { action: 'leave', token: mia });
    await until(() => a.state === 'denied', 'abgemeldet');
    await until(() => b.hands() === 1, 'Beutel weg');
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
    for (const action of ['plots', 'unplot', 'reports', 'settle']) expect((await cityRequest('offen', stranger, action, { id: 1, plot: '1,1' }))!.ok).toBe(false);
    expect((await cityRequest('offen', stranger, 'report', { plot: '3,-5' }))!.ok).toBe(true);
    expect((await cityRequest('offen', stranger, 'report', { plot: 'hier' }))!.status).toBe(400);
    const hands = async () => Object.keys((await cityRequest('offen', stranger, 'load'))!.value.entries as object).filter((key) => key.startsWith('person:')).length;
    const before = await hands();
    expect((await cityRequest('offen', stranger, 'forget'))!.ok).toBe(true);
    await until(() => one.state === 'denied', 'vergessen');
    // Der Stand mit Beutel war womöglich noch nicht gesichert.
    expect(await hands()).toBeLessThanOrEqual(before);
  }, 60_000);

  it('kennt der Server die Nummern nach langer Pause nicht mehr, lädt das Gerät von selbst neu, und Unterwegsiges kommt an', async () => {
    const phone = new Phone('offen', newToken());
    phones.push(phone);
    await until(() => phone.state === 'open', 'öffentlich');
    const { you, site } = phone;
    offline = true;
    [...sockets].forEach((s) => s.close());
    await until(() => phone.state === 'lost', 'ohne Netz');
    // Länger, als der Server eine leere Stadt im Speicher hält.
    await pause(24_000);
    phone.site!.build({ k: 'belt', area: 0, from: 20 * HANG.side + 20, way: '00' });
    offline = false;
    await until(() => phone.state === 'open' && phone.live.waiting === 0 && phone.news.length === 1, 'wieder da', 40_000);
    expect(phone.site).not.toBe(site);
    expect(phone.you).not.toBe(you);
    expect(phone.news[0]!.result.ok).toBe(true);
    phone.stop();
  }, 90_000);

  it('private Welt: nur Eingeladene bauen, die Leitung nimmt zurück, und mit der letzten Person ist alles weg', async () => {
    const [anna, tim, eve] = [newToken(), newToken(), newToken()] as [string, string, string];
    expect((await friendWorldCreate(anna, ''))!.status).toBe(400);
    const made = (await friendWorldCreate(anna, 'Anna'))!;
    expect(made.status).toBe(201);
    const world: City = { freunde: made.value.id as string };
    const ask = (key: string, action: string, more: Record<string, unknown> = {}) => cityRequest(world, key, action, more);
    // Eine erfundene Welt sieht von außen aus wie eine fremde.
    for (const at of [world, { freunde: newToken() }]) expect(await cityRequest(at, eve, 'load')).toMatchObject({ status: 403, value: { error: 'denied' } });
    const { invite } = (await ask(anna, 'invite'))!.value as { invite: string };
    expect((await ask(eve, 'join', { name: 'Eve', invite: newToken() }))!.status).toBe(403);
    expect((await ask(tim, 'join', { name: 'Tim', invite }))!.value).toMatchObject({ circle: { members: [{ name: 'Anna' }, { name: 'Tim' }], inviteUntil: null } });
    const pair = [new Phone(world, anna), new Phone(world, tim)] as [Phone, Phone];
    const spy = new Phone(world, eve);
    phones.push(...pair, spy);
    await until(() => spy.state === 'denied', 'Fremde abgewiesen');
    await until(() => pair.every((p) => p.state === 'open' && p.online.length === 2), 'verbunden', 40_000);
    pair.forEach((p, n) => (p.input = dig(n)));
    await pause(2000);
    pair.forEach((p) => (p.input = null));
    await pause(500);
    await expectSame(pair);
    const [a, t] = pair;
    expect((await ask(tim, 'people', day))!.status).toBe(403);
    expect(((await ask(anna, 'people', day))!.value.people as { name: string }[]).map((p) => p.name).sort()).toEqual(['Anna', 'Tim']);
    // Drei Sorten Nummern: Kennung im Protokoll, Mitgliederliste, Handgriffe auf jedem Gerät.
    const who = { anna: await whoIs(world, anna, 'Anna'), tim: await whoIs(world, anna, 'Tim') };
    const circle = async (key: string) => (await ask(key, 'view'))!.value.circle as { you: string; lead: string; members: { who: string; name: string }[] };
    const listed = await circle(tim);
    expect(await circle(anna)).toMatchObject({ you: listed.lead, lead: listed.lead, members: listed.members });
    const [one, two] = listed.members.map((m) => m.who) as [string, string];
    expect([listed.lead, listed.you]).toEqual([one, two]);
    const played = pair.flatMap((p) => [p.you, ...p.online]);
    expect(new Set([one, two, who.anna, who.tim]).size).toBe(4);
    for (const id of [one, two, who.anna, who.tim]) {
      expect(played).not.toContain(id);
      expect(heard.filter((text) => text.includes(id))).toEqual([]);
    }
    const before = a.columns();
    const back = (await ask(anna, 'revert', { ...day, who: who.tim, probe: false }))!.value.places as number;
    expect(back).toBeGreaterThan(0);
    await until(() => a.columns() === before - back, 'zurück');
    // Die gesperrte Person bekommt die Leitung und kann danach wieder bauen.
    await ask(anna, 'ban', { who: who.tim, until: Date.now() + 600_000 });
    await until(() => t.banned > 0, 'gesperrt');
    expect((await ask(anna, 'lead', { who: two }))!.ok).toBe(true);
    await until(() => t.banned === 0, 'wieder frei');
    expect((await ask(tim, 'remove', { who: one }))!.ok).toBe(true);
    await until(() => a.state === 'denied' && t.hands() === 1, 'herausgenommen samt Beutel');
    expect((await ask(anna, 'view'))!.status).toBe(403);
    expect((await ask(tim, 'leave'))!.ok).toBe(true);
    await until(() => t.state === 'denied', 'Welt weg');
    expect((await ask(tim, 'load'))!.status).toBe(403);
    expect(warnings).toEqual([]);
  }, 90_000);
});
