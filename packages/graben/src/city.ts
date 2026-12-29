/** Der Boden einer gemeinsamen Stadt am Server: rechnet die Reihe mit und schreibt mit (`CityRoom`). Fabriken kommen nach F2 dazu. */
import { Journal, type Change, type Value, type Worksite } from '@brett-und-blatt/werkort';
import type { CityWorld, LivePoint } from '@brett-und-blatt/werkort/live';
import { Chronicle, restoreCommands } from './chronicle';
import { LiveDigWork, isDigCommand, type DigCommand } from './live';
import type { WorkInput, WorkPlace } from './work';

const IDLE: WorkInput = { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } };

export class DigCity implements CityWorld<DigCommand> {
  private readonly work: LiveDigWork;

  constructor(worksite: Worksite, place: WorkPlace, base: LivePoint, readonly journal: Journal) {
    this.work = new LiveDigWork(worksite, place, { ms: base.ms }, 'server', () => {});
    this.work.follow(new Chronicle(journal));
  }

  tick(ms: number): void {
    this.work.liveTick(ms);
    // Meldungen braucht am Server niemand; sonst sammelten sie sich an.
    this.work.takeOthers();
    this.work.step(0, IDLE);
  }

  accepts(_who: string, c: unknown): c is DigCommand {
    return isDigCommand(c) && c.k !== 'restore';
  }

  act(who: string, c: DigCommand | null): void {
    if (c !== null) this.work.apply(who, c);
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
    return this.work.savedValue(key);
  }

  restore(changes: readonly Change[]): DigCommand[] {
    return restoreCommands(changes);
  }
}
