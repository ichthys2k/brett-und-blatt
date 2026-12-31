/*
 * `Rail.delivered` (Paket B7): Behalten die Wege, die ein Gleis lesen und neu sichern, das Feld, und bekommt ein Gleis der Stadt
 * oder der Gruppe es nie?
 */
import { BUILDING } from '@brett-und-blatt/fabrik';
import { starteAnlieferung } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import { railsWithout, type Rail } from '@brett-und-blatt/fabrik-gelaende/rails';
import { chronicled, restoreMoves } from '@brett-und-blatt/fabrik-gelaende/shared/chronicle';
import { applyMove, openFactory, putFactory, type SharedFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { isFactoryMove, type FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import { createWorksite, type Change, type Journal } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { planRail, type Peg } from '../src/console/bahn/railModel';
import { createRailStore } from '../src/console/bahn/railStore';

const ground = digPlace(holeSpielWelt());
const NOW = 1_800_000_000_000;
const delivered = { rail: 12, sleeper: 30 };
const peg = (x: number, z: number): Peg => ({ x, z, up: 0, build: 'earth', rack: true });

/** Eine gemeinsame Fabrik mit einem Gleis; `extra` schickt das Gerät im Zug mit, `delivery` mit Anlieferung. */
function town(extra: object = {}, delivery = false): SharedFactory {
  const r = openFactory(createWorksite('gruppe'), ground, DIG_VERSIONS, NOW, 'example');
  if (!r.ok) throw new Error(r.reason);
  const f = r.factory;
  expect(applyMove(f, { k: 'house', area: 0, type: BUILDING['stack-yard'], at: 4 * HANG.side + 20, ware: -1 } satisfies FactoryMove).ok).toBe(true);
  if (delivery) starteAnlieferung(f.works);
  const { from, to, track } = planRail(f.works, [peg(729, 962), peg(731, 858)]);
  const move = { k: 'rail', from: [from!.area as 0, from!.id], to: [to!.area as 0, to!.id], ware: f.works.waresAt(from!)[0]!, track, ...extra } as FactoryMove;
  expect(isFactoryMove(move)).toBe(true);
  expect(applyMove(f, move).ok).toBe(true);
  return f;
}
/** Als trüge das Gleis der Stadt schon das Feld. */
function paid(): SharedFactory {
  const f = town();
  f.works.rails = f.works.rails.map((rail) => ({ ...rail, delivered }));
  return f;
}
function reopen(f: SharedFactory): SharedFactory {
  const put = putFactory(createWorksite('gruppe'), f, DIG_VERSIONS);
  if (!put.ok) throw new Error(put.reason);
  const r = openFactory(put.worksite, ground, DIG_VERSIONS, f.ms);
  if (!r.ok) throw new Error(r.reason);
  return r.factory;
}

afterEach(() => void vi.unstubAllGlobals());

describe('Geliefertes Material an einem Gleis', () => {
  it('bekommt ein Gleis in Stadt und Gruppe nicht, auch nicht aus dem Zug eines Geräts', () => {
    for (const f of [town(), town({ delivered }), town({ delivered }, true)]) {
      expect(f.works.rails).toHaveLength(1);
      expect(f.works.rails[0]).not.toHaveProperty('delivered');
      expect(reopen(f).works.rails[0]).not.toHaveProperty('delivered');
    }
  });

  it('bleibt allein beim Laden, Anlegen, Abbauen eines anderen Gleises und beim Entfernen eines anderen Platzes', () => {
    const rail: Rail = paid().works.rails[0]!;
    const data = new Map([['brett-und-blatt:bahn:test', JSON.stringify([rail])]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
    const store = createRailStore('test', () => null);
    expect(store.get().rails).toEqual([rail]);
    store.add({ ...rail, line: { area: 0, id: 99 } });
    store.remove(1);
    store.forget(5);
    expect(JSON.parse(data.get('brett-und-blatt:bahn:test')!)).toEqual([rail]);
    const moved = { ...rail, from: { area: 3, id: 1 }, to: { area: 4, id: 1 }, line: { area: 3, id: 1 } };
    expect(railsWithout([moved], 2)[0]).toMatchObject({ from: { area: 2 }, delivered });
  });

  it('bleibt in Gruppe und Stadt beim Sichern, Laden und erneuten Sichern', () => {
    const f = paid();
    expect(reopen(reopen(f)).works.rails).toEqual(f.works.rails);
  });

  it('steht im Protokoll der Stadt, und nur die Leitung holt es damit zurück', () => {
    const f = paid();
    const changes: Change[] = [];
    const journal = { note: (_who: string, _ms: number, _spot: string, made: Change[]) => void changes.push(...made) } as unknown as Journal;
    const { line } = f.works.rails[0]!;
    const unline: FactoryMove = { k: 'unline', area: line.area as 0, id: line.id };
    chronicled(f, journal, 'wer', unline, () => applyMove(f, unline).ok);
    const { moves, stuck } = restoreMoves(f.works, changes.map(([key, was]) => [key, null, was]));
    expect([moves, stuck]).toMatchObject([[{ k: 'rail', delivered }], 0]);
    // Ohne die Leitung (`CitySite`, geprüft in `stadtGleis.test.ts`) bleibt das Feld weg.
    expect(applyMove(f, moves[0]).ok).toBe(true);
    expect(f.works.rails).toHaveLength(1);
    expect(f.works.rails[0]).not.toHaveProperty('delivered');
  });
});
