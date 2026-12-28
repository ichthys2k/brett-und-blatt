/**
 * Die Vorkommen der Landschaft als Liste (V1a): kleine der wichtigsten Rohstoffe im Startgebiet, größere weiter draußen.
 * Sie gehen aus und geben danach nur noch ihren Restader her; der Wald wächst nach. Die vier gemeinsamen Berge stehen
 * nicht hier, sie wachsen wie bisher nach. Quarzsand hat kein Vorkommen: Der ganze Sand der Wüste ist Quarzsand.
 *
 * Der Kern liest die Liste nicht selbst. Die Geländeschicht (V1b) gibt jedem Eintrag seine Felder und legt ihn mit
 * `putDeposit(site, depositSpecOf(…))` an. Alle Mengen und Takte sind erste Schätzungen.
 */
import { WARE } from './catalog';
import type { WareKey } from './catalog';
import type { DepositSpec } from './deposits';
import { TICKS_PER_MINUTE, TICKS_PER_SECOND } from './types';
import type { CellKey, Tick } from './types';

/** 1 Startgebiet, 2 Umland, 3 große Vorkommen weit draußen. */
export type DepositStage = 1 | 2 | 3;

export interface PlannedDeposit {
  /** Feste Kennung des Eintrags. */
  key: string;
  ware: WareKey;
  /** Gegend wie in `SOURCES` (`techbaum.ts`). */
  area: string;
  stage: DepositStage;
  amount: number;
  /** `rest`: geht aus, danach alle `every` Takte eine Ware. `regrow`: wächst alle `every` Takte bis zur vollen Menge nach. */
  refill: { kind: 'rest' | 'regrow'; every: Tick };
}

/** Eine Ware je Minute, egal wie viele Quellen am Vorkommen stehen. */
export const REST_EVERY: Tick = TICKS_PER_MINUTE;

const ore = (key: string, ware: WareKey, area: string, stage: DepositStage, amount: number): PlannedDeposit =>
  ({ key, ware, area, stage, amount, refill: { kind: 'rest', every: REST_EVERY } });
const forest = (key: string, stage: DepositStage, amount: number, seconds: number): PlannedDeposit =>
  ({ key, ware: 'wood', area: 'Heimat', stage, amount, refill: { kind: 'regrow', every: seconds * TICKS_PER_SECOND } });

const VALLEY = 'Albtrauf und Vorland';

export const DEPOSIT_PLAN: readonly PlannedDeposit[] = [
  forest('home-wood', 1, 500, 3),
  ore('home-clay', 'clay', 'Heimat', 1, 4_000),
  ore('home-sand', 'river-sand', 'Heimat', 1, 2_000),
  ore('home-limestone', 'limestone', VALLEY, 1, 3_000),

  forest('near-wood', 2, 3_000, 2),
  ore('near-clay', 'clay', 'Heimat', 2, 20_000),
  ore('near-sand', 'river-sand', 'Heimat', 2, 15_000),
  ore('near-limestone', 'limestone', VALLEY, 2, 30_000),
  ore('near-bog-iron', 'bog-iron', 'Albhochfläche', 2, 8_000),

  ore('far-clay', 'clay', 'Heimat', 3, 60_000),
  ore('far-sand', 'river-sand', 'Heimat', 3, 60_000),
  ore('far-limestone', 'limestone', VALLEY, 3, 200_000),
  ore('far-bog-iron', 'bog-iron', 'Albhochfläche', 3, 80_000),
  ore('far-oil-shale', 'oil-shale', VALLEY, 3, 40_000),
  ore('far-copper', 'copper-ore', 'Bambusberge', 3, 20_000),
];

/** Volles Vorkommen auf diesen Feldern, so wie `putDeposit` es nimmt. */
export function depositSpecOf({ ware, amount, refill }: PlannedDeposit, id: number, cells: readonly CellKey[]): DepositSpec {
  const regrows = refill.kind === 'regrow';
  return { id, ware: WARE[ware], cells, amount, limit: amount, grow: regrows ? refill.every : 0, ...(regrows ? {} : { rest: refill.every }) };
}
