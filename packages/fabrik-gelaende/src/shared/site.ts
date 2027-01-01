/*
 * Ein gemeinsamer Werkort (#2577): Graben, Fällen und Fabrik in einer Reihe. Alle wenden dieselben Handgriffe in derselben
 * Reihenfolge an. Grundlage der Gruppen (`apps/web/src/console/gruppen/groupSite.ts`) und der gemeinsamen Stadt (`city.ts`).
 * Rein, ohne React und three.
 */
import { isDigCommand, type DigCommand, type LiveDigWork } from '@brett-und-blatt/graben';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import type { Worksite } from '@brett-und-blatt/werkort';
import type { LivePoint } from '@brett-und-blatt/werkort/live';
import { starteAnlieferung } from '../baustellen';
import type { Ground } from '../hill';
import { advanceTo, applyMove, openFactory, putFactory, skipTo, type MoveResult, type SharedFactory } from './factory';
import type { Purse } from './cost';
import { isFactoryMove, isRailPlanMove, type FactoryMove } from './moves';

export type SiteCommand = DigCommand | { k: 'factory'; move: FactoryMove };

/** Ein Zug an der Fabrik ist durch; `mine`: vom eigenen Gerät. */
export interface FactoryNews {
  who: string;
  mine: boolean;
  move: FactoryMove;
  result: MoveResult;
}

export class SharedSite {
  /** Sagt der Oberfläche Bescheid; darf den Stand nicht ändern. */
  onFactory: ((news: FactoryNews) => void) | null = null;
  /** Nach einer langen Pause steht hier eine neue Fabrik. */
  onSkipped: (() => void) | null = null;
  private shared: SharedFactory | null;

  /** Ob eine Baustelle mit diesem Eintrag jemand anderem gehört und hier nur die Person selbst an sie darf. */
  foreignSite(_owner: string): boolean {
    return false;
  }

  constructor(
    readonly work: LiveDigWork,
    factory: SharedFactory | null,
    protected readonly me: string,
    private readonly ground: Ground,
    private readonly world: WorldVersions,
    private readonly send: (command: SiteCommand) => void,
  ) {
    this.shared = factory;
  }

  /** `null`: Der Stand ist älter als die gemeinsame Fabrik; beim nächsten Sichern kommt sie dazu. */
  get factory(): SharedFactory | null {
    return this.shared;
  }

  /** Womit die eigene Person bezahlen könnte, nur zum Anzeigen; abgebucht wird in der Reihe. */
  purse(): Purse {
    return { count: (key) => this.work.goods(key), take: () => 0 };
  }

  /** Schickt einen Zug ab; gebaut wird, sobald er in der Reihe steht. */
  build(move: FactoryMove): void {
    this.send({ k: 'factory', move });
  }

  tick(ms: number): void {
    this.work.liveTick(ms);
    if (this.shared) advanceTo(this.shared, ms);
  }

  /** `null`: ein Handgriff, der nichts bewirken darf. */
  act(who: string, c: SiteCommand | null): void {
    if (isDigCommand(c)) return this.dig(who, c);
    if (typeof c !== 'object' || c === null || c.k !== 'factory' || !this.shared) return;
    const result = this.move(this.shared, who, c.move);
    this.onFactory?.({ who, mine: who === this.me, move: c.move, result });
  }

  protected dig(who: string, c: DigCommand): void {
    this.work.apply(who, c);
  }

  /** Ohne Erbauer: Der freigegebene Text der Gruppen (`docs/datenschutz-aufbau-gruppen.md`) sagt zu, dass der Stand nicht festhält, wer was gebaut hat. */
  protected move(shared: SharedFactory, who: string, move: FactoryMove): MoveResult {
    // Den Preis eines geplanten Gleises rechnet der Server der Stadt; hier gäbe es niemanden, der ihn prüft.
    if (isFactoryMove(move) && isRailPlanMove(move)) return { ok: false, reason: 'Das geht hier nicht.' };
    return applyMove(shared, move, this.work.purseOf(who));
  }

  /** Alle bekommen dieselbe Pause an derselben Stelle der Reihe. */
  away(_from: number, to: number): void {
    if (!this.shared) return;
    const skipped = skipTo(this.shared, this.ground, this.world, to);
    if (!skipped.ok) throw new Error(`Die Fabrik ließ sich nicht nachholen: ${skipped.reason}`);
    this.shared = skipped.factory;
    this.onSkipped?.();
  }

  left(who: string): void {
    this.work.forget(who);
  }

  /** Die Fabrik rechnet nach dem Laden genauso weiter wie ohne. */
  reload(): void {}

  unfinished(): boolean {
    return this.shared === null;
  }

  snapshot(point: LivePoint, mine: boolean): Worksite {
    if (!this.shared) return mine ? withFactory(this.work.snapshot(), this.ground, this.world, point.ms) : this.work.snapshot();
    const stored = putFactory(this.work.snapshot(), this.shared, this.world);
    if (!stored.ok) throw new Error(`Die Fabrik ließ sich nicht sichern: ${stored.reason}`);
    return stored.worksite;
  }
}

/** Die Fabrik aus dem gemeinsamen Stand; `null`, wenn dort noch keine steht. */
export function loadShared(worksite: Worksite, ground: Ground, world: WorldVersions, now: number): SharedFactory | null {
  const opened = openFactory(worksite, ground, world, now, 'empty');
  if (!opened.ok) throw new Error(`Die gemeinsame Fabrik lässt sich nicht laden: ${opened.reason}`);
  return opened.fresh ? null : opened.factory;
}

/** Legt die erste Fabrik an, wo noch keine steht, auf Wunsch mit Anlieferung (`delivery`). Nur, wo der Stand gleich danach gesichert wird. */
export function withFactory(worksite: Worksite, ground: Ground, world: WorldVersions, now: number, delivery = false): Worksite {
  const opened = openFactory(worksite, ground, world, now, 'empty');
  if (!opened.ok) throw new Error(`Die Fabrik lässt sich nicht laden: ${opened.reason}`);
  if (!opened.fresh) return worksite;
  if (delivery) starteAnlieferung(opened.factory.works);
  const stored = putFactory(worksite, opened.factory, world);
  if (!stored.ok) throw new Error(`Die Fabrik lässt sich nicht anlegen: ${stored.reason}`);
  return stored.worksite;
}
