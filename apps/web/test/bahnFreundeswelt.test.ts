/* Schalter `stadt-gleisplan` am Spieleserver in einer privaten Welt: `CityWork` mit nachgebauter Ablage auf SQLite. */
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { heightAt } from '@brett-und-blatt/gelaende';
import { looksChanged, saveWorksite, type SavedWorksite } from '@brett-und-blatt/werkort';
import { newQueue } from '@brett-und-blatt/werkort/live';
import { describe, expect, it, vi } from 'vitest';
import type { FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import { CITY_RULES } from '@brett-und-blatt/fabrik-gelaende/stadt';
import { ANNA, Town, house, read } from '../../../packages/fabrik-gelaende/test/town';

vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(protected ctx: unknown, protected env: unknown) {} } }));

const CITY = `freunde:${'a'.repeat(32)}`;
const ENTRY = 'fabrik:albtrauf:gleisplaene';

interface Room {
  hello(line: { send(): void; close(): void }, who: string, hello: { dev: string; version: string }, now: number): void;
  act(line: object, n: number, c: unknown, now: number): void;
  beat(now: number): void;
  current(now: number): SavedWorksite;
}
interface Work {
  create(city: string, json: string): Promise<{ status: number; body: string } | 'taken'>;
  open(city: string): Promise<Room>;
}

/** Zwei Lager auf zwei Plätzen, als Stand einer bestehenden Welt. */
function existing(): { entries: SavedWorksite; plan: FactoryMove; now: number } {
  const t = new Town(false);
  t.do(ANNA, house('stack-yard', 40, 40));
  t.do(ANNA, { k: 'house', area: 1, type: BUILDING['stack-yard']!, at: 20 * 56 + 20, ware: -1 });
  t.run(2);
  const [from, to] = t.works.stores().map(({ ref }) => ref) as [{ area: number; id: number }, { area: number; id: number }];
  const points = [from, to].map((ref) => {
    const c = t.works.centre(ref);
    return { x: Math.round(c.x * 100), z: Math.round(c.z * 100), y: Math.round(heightAt(t.works.field, c.x, c.z) * 100), build: 'earth' as const, rack: true };
  });
  const plan: FactoryMove = { k: 'railPlan', from: [from.area, from.id], to: [to.area, to.id], track: { format: 1, kind: 'rail', points } };
  return { entries: saveWorksite({ ...read(t.text), revision: 1 }), plan, now: t.now };
}

async function friendWorld(freigaben: string, { entries, now }: ReturnType<typeof existing>) {
  const sqlite = 'node:sqlite';
  const { DatabaseSync } = await import(/* @vite-ignore */ sqlite);
  const db = new DatabaseSync(':memory:');
  const sql = { exec: (query: string, ...values: unknown[]) => db.prepare(query).all(...values) };
  const storage = { sql, transactionSync: (run: () => void) => run(), getAlarm: async () => null, setAlarm: async () => {} };
  const path = '../../server/src/stadtwelt';
  const { CityWork } = await import(/* @vite-ignore */ path);
  const work = new CityWork({ storage }, { FREIGABEN: freigaben }) as Work;
  await work.create(CITY, JSON.stringify({ name: 'Anna', key: 'b'.repeat(32) }));
  for (const [key, text] of Object.entries(entries)) sql.exec('INSERT INTO stand VALUES (?, ?)', key, text);
  sql.exec("INSERT INTO kopf VALUES ('fassung', '1')");
  sql.exec("INSERT INTO kopf VALUES ('reihe', ?)", JSON.stringify(newQueue(CITY_RULES, now)));
  const room = await work.open(CITY);
  const line = { send: () => {}, close: () => {} };
  let at = now;
  room.hello(line, ANNA, { dev: '0123456789abcdef', version: CITY_RULES }, at);
  let n = 0;
  const act = (move: FactoryMove) => {
    room.act(line, ++n, { k: 'factory', move }, at);
    room.beat((at += 200));
  };
  const journal = () => (sql.exec('SELECT wer, stellen FROM protokoll') as { wer: string; stellen: string }[]);
  return { act, journal, saved: () => room.current((at += 200)) };
}

describe('Private Welt mit Freunden', () => {
  const world = existing();
  const ref = (saved: SavedWorksite): string => {
    const [{ from, to }] = JSON.parse(saved[ENTRY]!) as [{ from: { site: number; id: number }; to: { site: number; id: number } }];
    return `${from.site}:${from.id}:${to.site}:${to.id}:0`;
  };

  it('ohne Schalter lädt und sichert sie unverändert, und die neuen Züge bewirken nichts', async () => {
    const off = await friendWorld('', world);
    const before = off.saved();
    expect(before).not.toHaveProperty([ENTRY]);
    expect(Object.keys(before).sort()).toEqual(Object.keys(world.entries).sort());
    expect(looksChanged(world.entries, before)).toBe(false);
    for (const move of [world.plan, { k: 'railDrop', ref: '1:1:2:1:5' }, { k: 'railBuild', ref: '1:1:2:1:5', ware: WARE.limestone! }] as FactoryMove[]) off.act(move);
    expect(off.saved()).not.toHaveProperty([ENTRY]);
    expect(off.journal()).toEqual([]);
  });

  it('mit Schalter steht die Planung ohne Kennung im Stand, mit Kennung im Protokoll', async () => {
    const on = await friendWorld('stadt-gleisplan', world);
    on.act(world.plan);
    const planned = on.saved();
    expect(planned[ENTRY]).toBeDefined();
    expect(planned[ENTRY]).not.toMatch(new RegExp(`owner|${ANNA}`));
    expect(on.journal()).toMatchObject([{ wer: ANNA, stellen: expect.stringContaining(`gleis:${ref(planned).slice(0, -1)}`) }]);
  });
});
