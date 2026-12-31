/** Eine gemeinsame Stadt am Server: rechnet Boden und Fabrik wie die Geräte und schreibt mit, wer was geändert hat (`CityRoom`). */
import { DigCity, isDigCommand, type WorkPlace } from '@brett-und-blatt/graben';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import type { Change, Journal, Value, Worksite } from '@brett-und-blatt/werkort';
import type { CityWorld, LivePoint } from '@brett-und-blatt/werkort/live';
import { verifyFound } from './plots';
import { chronicled, factoryValue, restoreMoves } from './shared/chronicle';
import { CitySite } from './shared/city';
import { isFactoryMove } from './shared/moves';
import { loadShared, type SiteCommand } from './shared/site';

export class FactoryCity implements CityWorld<SiteCommand> {
  private readonly dig: DigCity;
  private readonly site: CitySite;

  /** `own`: öffentliche Stadt, jede Person ändert nur Eigenes. */
  constructor(worksite: Worksite, private readonly place: WorkPlace, world: WorldVersions, base: LivePoint, readonly journal: Journal, private readonly own: boolean, private readonly orders = true) {
    this.dig = new DigCity(worksite, place, base, journal);
    this.site = new CitySite(this.dig.work, loadShared(worksite, place, world, base.ms), 'server', place, world, () => {}, own);
  }

  private get works() {
    return this.site.factory?.works ?? null;
  }

  tick(ms: number): void {
    this.site.tick(ms);
    this.dig.hush(ms);
  }

  accepts(who: string, c: unknown): c is SiteCommand {
    if (this.dig.accepts(who, c)) return this.orders || !(c as { k: string }).k.startsWith('order');
    const { k, move } = (typeof c === 'object' && c !== null ? c : {}) as { k?: unknown; move?: unknown };
    if (k !== 'factory' || !isFactoryMove(move)) return false;
    // Höhen und Vorkommen eines neuen Platzes rechnet das Gerät aus; hier fällt auf, wenn sie erfunden sind.
    return move.k !== 'found' || verifyFound(move, this.place.base);
  }

  act(who: string, c: SiteCommand | null): void {
    const { factory } = this.site;
    if (c === null) return;
    if (isDigCommand(c)) return this.dig.noting(who, () => this.site.act(who, c));
    if (!factory) return;
    let done = false;
    this.site.onFactory = ({ result }) => { done = result.ok; };
    chronicled(factory, this.journal, who, c.move, () => {
      this.site.act(who, c);
      return done;
    });
  }

  away(from: number, to: number): void {
    this.site.away(from, to);
  }

  left(who: string): void {
    this.site.left(who);
  }

  reload(): void {}

  snapshot(point: LivePoint): Worksite {
    return this.site.snapshot(point, true);
  }

  valueOf(key: string): Value {
    const value = this.works ? factoryValue(this.works, key) : undefined;
    return value === undefined ? this.dig.valueOf(key) : value;
  }

  restore(changes: readonly Change[]): { commands: SiteCommand[]; stuck: number } {
    const soil = this.dig.restore(changes);
    const built = this.works ? restoreMoves(this.works, changes, this.own) : { moves: [], stuck: 0 };
    return { commands: [...soil.commands, ...built.moves.map((move): SiteCommand => ({ k: 'factory', move }))], stuck: soil.stuck + built.stuck };
  }
}
