/**
 * Nachschubregel der Vorkommen der Landschaft (V1a). Wo welches Lager liegt und wie viel darin ist, weiß nur die Welt
 * (`mutschelbach/src/vorkommen.ts`); der Kern bekommt Ware, Stufe und Menge hereingereicht. Lager gehen aus und geben
 * danach nur noch ihren Restader her; der Wald wächst nach. Die Takte sind erste Schätzungen.
 */
import { WARE } from './catalog';
import type { WareKey } from './catalog';
import type { DepositSpec } from './deposits';
import { TICKS_PER_MINUTE, TICKS_PER_SECOND } from './types';
import type { CellKey, Tick } from './types';

/** Größe des Lagers, wie die Welt sie nennt. */
export type DepositStage = 'start' | 'mittel' | 'gross';

export interface PlannedDeposit {
  ware: WareKey;
  stage: DepositStage;
  amount: number;
}

/** Eine Ware je Minute, egal wie viele Quellen am Vorkommen stehen. */
export const REST_EVERY: Tick = TICKS_PER_MINUTE;

/** So oft wächst im Wald ein Stück nach; der kleine Wald im Startgebiet etwas langsamer. */
const regrowEvery = (stage: DepositStage): Tick => (stage === 'start' ? 3 : 2) * TICKS_PER_SECOND;

/** Volles Vorkommen auf diesen Feldern, so wie `putDeposit` es nimmt. */
export function depositSpecOf({ ware, stage, amount }: PlannedDeposit, id: number, cells: readonly CellKey[]): DepositSpec {
  const refill = ware === 'wood' ? { grow: regrowEvery(stage) } : { grow: 0, rest: REST_EVERY };
  return { id, ware: WARE[ware], cells, amount, limit: amount, ...refill };
}
