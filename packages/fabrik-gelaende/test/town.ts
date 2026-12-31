/* Eine gemeinsame Stadt zum Ausprobieren: Server und ein Gerät rechnen dieselbe Reihe, dazu Protokoll und Rücknahme wie im echten Raum. */
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { EMPTY_GEAR, Journal, loadWorksite, planRevert, saveWorksite, type JournalRow, type SavedWorksite } from '@brett-und-blatt/werkort';
import { LEAD } from '@brett-und-blatt/werkort/live';
import { DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { expect } from 'vitest';
import { citySite } from '../src/cityDevice';
import type { FactoryCity } from '../src/cityWorld';
import { HANG } from '../src/hill';
import type { CitySite } from '../src/shared/city';
import type { FactoryMove } from '../src/shared/moves';
import type { SiteCommand } from '../src/shared/site';
import * as stadt from '../src/stadt';
import type { StoreRef, Works } from '../src/works';

export const [ANNA, BEN] = ['0000000a', '0000000b'] as const;
const EMPTY = saveWorksite(stadt.firstCity('stadt'));
export const cell = (x: number, y: number): number => y * HANG.side + x;
export const read = (entries: SavedWorksite) => {
  const loaded = loadWorksite(entries, DIG_VERSIONS);
  if (!loaded.ok) throw new Error(loaded.reason);
  return loaded.worksite;
};
export const house = (type: keyof typeof BUILDING, x: number, y: number): FactoryMove => ({ k: 'house', area: 0, type: BUILDING[type]!, at: cell(x, y), ware: -1 });
/** Ein Gleis zwischen den beiden ersten Lagern, `shift` Meter neben ihrer Mitte. */
export function railMove(works: Works, shift = 0): Extract<FactoryMove, { k: 'rail' }> {
  const [from, to] = works.stores().map(({ ref }) => ref) as [StoreRef, StoreRef];
  const points = [from, to].map((ref) => ({ x: Math.round((works.centre(ref).x + shift) * 100), z: Math.round(works.centre(ref).z * 100), y: 1000 }));
  return { k: 'rail', from: [from.area, from.id], to: [to.area, to.id], ware: WARE.limestone!, track: { format: 1, kind: 'rail', points } };
}
export const demolish = (x: number, y: number): FactoryMove => ({ k: 'demolish', area: 0, cells: [cell(x, y)] });

/** Server und ein Gerät, die dieselbe Reihe rechnen; Anna und Ben haben Material im Beutel. */
export class Town {
  now = 0;
  rows = new Map<number, JournalRow>();
  readonly journal = new Journal();
  readonly server: FactoryCity;
  readonly device: CitySite;
  reason: string | null = null;
  /** `n`: Holz und Kalkstein im Beutel; `first`: Anfang der Stadt; `plans`: Schalter `stadt-gleisplan`. */
  constructor(readonly own: boolean, n = 90, first = EMPTY, plans = false) {
    const worksite = read(first);
    this.now = worksite.plants[0]!.computedUntil!;
    const bag = { materials: [], wares: n === 0 ? [] : [[WARE.wood, n], [WARE.limestone, n]].sort(([a], [b]) => a! - b!) as unknown as readonly (readonly [number, number])[] };
    const entries = saveWorksite({ ...worksite, hands: [ANNA, BEN].map((member) => ({ member, bag, gear: EMPTY_GEAR })) });
    this.server = stadt.buildCity(entries, this.point, this.journal, own, true, plans) as unknown as FactoryCity;
    this.device = this.open(entries);
    this.device.onFactory = ({ result }) => { this.reason = result.ok ? null : result.reason; };
  }
  get point() { return { seq: 0, tick: 0, ms: this.now }; }
  open(entries: SavedWorksite): CitySite {
    return citySite(read(entries), ANNA, this.point, () => {}, this.own);
  }
  run(seconds: number): void {
    for (let k = 0; k < seconds * 20; k++) {
      this.now += 50;
      for (const w of [this.server, this.device]) w.tick(this.now);
    }
  }
  /** Der Grund einer Absage, sonst `null`. */
  do(who: string, move: FactoryMove): string | null {
    this.act(who, { k: 'factory', move });
    return this.reason;
  }
  act(who: string, c: SiteCommand): void {
    if (who !== LEAD) expect(this.server.accepts(who, c)).toBe(true);
    const sent = who === LEAD ? c : this.server.stamped(who, c);
    for (const w of [this.server, this.device]) w.act(who, JSON.parse(JSON.stringify(sent)) as SiteCommand);
    this.run(0.1);
  }
  revert(who: string): { places: number; kept: number } {
    for (const row of this.journal.take(this.now)) this.rows.set(row.id, row);
    const plan = planRevert([...this.rows.values()].sort((a, b) => a.id - b.id), (key) => this.server.valueOf(key), { who, from: 0, to: this.now });
    const { commands, stuck } = this.server.restore(plan.changes);
    for (const c of commands) this.act(LEAD, c);
    return { places: plan.changes.length - stuck, kept: plan.kept + stuck };
  }
  /** Legt allen denselben Vorrat hin, öffentlich je Person. */
  give(who: string, ware: number, n: number): void {
    for (const works of [(this.server as unknown as { works: Works }).works, this.works]) {
      const { site } = works.hills[0]!;
      if (this.own) works.shares.during(site, who, () => { site.stock[ware]! += n; });
      site.stock[ware]! += n;
    }
  }
  get works(): Works { return this.device.factory!.works; }
  get site() { return this.device.factory!.works.hills[0]!.site; }
  get kinds(): string[] { return [...this.site.buildings.values()].map((b) => b.type.key).sort(); }
  get lanes(): number { return this.site.lanes.filter((v) => v !== 0).length; }
  get text(): SavedWorksite { return saveWorksite({ ...this.device.snapshot(this.point, false), revision: 0 }); }
  expectSame(): void {
    expect(saveWorksite({ ...this.server.snapshot(this.point), revision: 0 })).toEqual(this.text);
  }
}
