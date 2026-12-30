/*
 * Der gemeinsame Werkort einer Gruppe (#2577): Graben, Fällen und Fabrik in einer Reihe. Alle Geräte wenden dieselben Handgriffe in
 * derselben Reihenfolge an. Rein, ohne React und three.
 */
import '../../lib/growStore';
import type { DigCommand, LiveDigWork } from '@brett-und-blatt/graben';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { isDigCommand } from '@brett-und-blatt/graben';
import type { Worksite } from '@brett-und-blatt/werkort';
import type { LivePoint } from '@brett-und-blatt/werkort/live';
import type { LiveSite } from '../../lib/groupLive';
import type { Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { advanceTo, applyMove, openFactory, putFactory, skipTo, type MoveResult, type SharedFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import type { FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';

export type GroupCommand = DigCommand | { k: 'factory'; move: FactoryMove };

/** Ein Zug an der Fabrik ist durch; `mine`: vom eigenen Gerät. */
export interface FactoryNews {
  who: string;
  mine: boolean;
  move: FactoryMove;
  result: MoveResult;
}

export class GroupSite implements LiveSite<GroupCommand> {
  /** Sagt der Oberfläche Bescheid; darf den Stand nicht ändern. */
  onFactory: ((news: FactoryNews) => void) | null = null;
  /** Nach einer langen Pause steht hier eine neue Fabrik. */
  onSkipped: (() => void) | null = null;
  private shared: SharedFactory | null;

  constructor(
    readonly work: LiveDigWork,
    factory: SharedFactory | null,
    private readonly me: string,
    private readonly ground: Ground,
    private readonly world: WorldVersions,
    private readonly send: (command: GroupCommand) => void,
  ) {
    this.shared = factory;
  }

  /** `null`: Die Gruppe ist älter als die gemeinsame Fabrik; beim nächsten Sichern kommt sie dazu. */
  get factory(): SharedFactory | null {
    return this.shared;
  }

  /** Schickt einen Zug ab; gebaut wird, sobald er in der Reihe steht. */
  build(move: FactoryMove): void {
    this.send({ k: 'factory', move });
  }

  tick(ms: number): void {
    this.work.liveTick(ms);
    if (this.shared) advanceTo(this.shared, ms);
  }

  act(who: string, c: GroupCommand): void {
    if (isDigCommand(c)) return this.work.apply(who, c);
    if (typeof c !== 'object' || c === null || c.k !== 'factory' || !this.shared) return;
    // Ohne Erbauer: Der freigegebene Text (`docs/datenschutz-aufbau-gruppen.md`) sagt zu, dass der Stand nicht festhält, wer was gebaut hat.
    const result = applyMove(this.shared, c.move, this.work.purseOf(who));
    this.onFactory?.({ who, mine: who === this.me, move: c.move, result });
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
  if (!opened.ok) throw new Error(`Die Fabrik der Gruppe lässt sich nicht laden: ${opened.reason}`);
  return opened.fresh ? null : opened.factory;
}

/** Legt die erste Fabrik an, wo noch keine steht. Nur für das Gerät, das den Stand gleich danach sichert. */
export function withFactory(worksite: Worksite, ground: Ground, world: WorldVersions, now: number): Worksite {
  const opened = openFactory(worksite, ground, world, now, 'empty');
  if (!opened.ok) throw new Error(`Die Fabrik lässt sich nicht laden: ${opened.reason}`);
  if (!opened.fresh) return worksite;
  const stored = putFactory(worksite, opened.factory, world);
  if (!stored.ok) throw new Error(`Die Fabrik lässt sich nicht anlegen: ${stored.reason}`);
  return stored.worksite;
}
