/** Der Boden einer gemeinsamen Stadt am Server: rechnet die Reihe mit und schreibt mit (`CityRoom`). Die Fabrik dazu: `fabrik-gelaende/cityWorld.ts`. */
import { CELL_M } from '@brett-und-blatt/gelaende';
import { plotOf, type Journal, type Change, type Value, type Worksite } from '@brett-und-blatt/werkort';
import type { CityWorld, LivePoint } from '@brett-und-blatt/werkort/live';
import { Chronicle, readStationKey, restoreCommands, stationKey } from './chronicle';
import { LiveDigWork, isDigCommand, type DigCommand } from './live';
import type { WorkInput, WorkPlace } from './work';

const IDLE: WorkInput = { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } };

export class DigCity implements CityWorld<DigCommand> {
  readonly work: LiveDigWork;
  private ms: number;

  constructor(worksite: Worksite, place: WorkPlace, base: LivePoint, readonly journal: Journal) {
    this.ms = base.ms;
    this.work = new LiveDigWork(worksite, place, { ms: base.ms }, 'server', () => {});
    this.work.follow(new Chronicle(journal));
  }

  tick(ms: number): void {
    this.work.liveTick(ms);
    this.hush(ms);
  }

  /** Nach jedem Takt der Reihe. */
  hush(ms: number): void {
    this.ms = ms;
    // Meldungen braucht am Server niemand; sonst sammelten sie sich an.
    this.work.takeOthers();
    this.work.step(0, IDLE);
  }

  accepts(_who: string, c: unknown): c is DigCommand {
    return isDigCommand(c) && c.k !== 'restore' && c.k !== 'restoreStation';
  }

  act(who: string, c: DigCommand | null): void {
    if (c !== null) this.noting(who, () => this.work.apply(who, c));
  }

  /** Führt einen Handgriff aus und schreibt mit, welche Werkbänke und Öfen dabei kamen oder gingen. */
  noting(who: string, run: () => void): void {
    const keys = (): Set<string> => new Set(this.work.stations.map(stationKey));
    const { stations } = this.work;
    const before = keys();
    run();
    if (this.work.stations === stations) return;
    const after = keys();
    for (const key of new Set([...before, ...after])) {
      if (before.has(key) === after.has(key)) continue;
      const { i, j } = readStationKey(key)!;
      this.journal.note(who, this.ms, plotOf(i * CELL_M * 100, j * CELL_M * 100), [[key, before.has(key) ? 'da' : null, after.has(key) ? 'da' : null]]);
    }
  }

  away(): void {}

  left(who: string): void {
    this.work.forget(who);
  }

  reload(): void {}

  snapshot(): Worksite {
    return this.work.snapshot();
  }

  valueOf(key: string): Value {
    if (readStationKey(key)) return this.work.stations.some((s) => stationKey(s) === key) ? 'da' : null;
    return this.work.savedValue(key);
  }

  restore(changes: readonly Change[]): { commands: DigCommand[]; stuck: number } {
    const commands: DigCommand[] = restoreCommands(changes);
    let stuck = 0;
    // Erst wegnehmen: Dort kann etwas Früheres gestanden haben.
    const stations = changes.flatMap(([key, , then]) => {
      const at = readStationKey(key);
      return at ? [{ ...at, stands: then !== null }] : [];
    }).sort((a, b) => Number(a.stands) - Number(b.stands));
    const freed = stations.filter((s) => !s.stands);
    for (const s of stations) {
      const here = freed.some((f) => Math.abs(f.i - s.i) < 2 && Math.abs(f.j - s.j) < 2);
      if ((s.stands && here) || this.work.canRestore(s)) commands.push({ k: 'restoreStation', ...s });
      else stuck++;
    }
    return { commands, stuck };
  }
}
