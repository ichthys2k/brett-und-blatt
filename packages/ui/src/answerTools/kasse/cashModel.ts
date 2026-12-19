import { CASH_UNITS, type CashPile, type CashUnit } from '@brett-und-blatt/engine';

/** Die Stücke eines Haufens, nach Wert geordnet (groß zuerst) mit ihrer Anzahl; für die Ablage. */
export function pileRows(pile: CashPile): { unit: CashUnit; n: number }[] {
  return [...CASH_UNITS]
    .reverse()
    .map((unit) => ({ unit, n: pile[unit.cents] ?? 0 }))
    .filter((row) => row.n > 0);
}

