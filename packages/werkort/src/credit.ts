/**
 * Gutschrift aus gemeinsamen Abbaubergen: genau einmal, auch wenn Nachrichten verloren gehen, doppelt ankommen oder die App
 * mitten darin endet. Der Server führt je Konto nur, wie viel je Stoff insgesamt gegraben wurde. Der Werkort merkt sich, wie viel
 * davon schon im Beutel ist, und sichert beides in einem Vorgang. Gutgeschrieben wird immer nur der Unterschied.
 */
import { isMaterial } from '@brett-und-blatt/gelaende';
import { amountOf, isTally, putDug, type Tally } from './bag';
import type { Worksite } from './worksite';

/** Stand eines Kontos beim Abbauberg. `total` zählt nur aufwärts. */
export interface Account {
  mine: string;
  /** Zufällige Nummer des Kontos. Ein neues Konto beginnt bei null und hat eine andere. */
  serial: string;
  total: Tally;
}

export interface Credit {
  mine: string;
  serial: string;
  /** So viel von `total` ist schon im Beutel. */
  taken: Tally;
}

/** Legt in den Beutel, was noch fehlt. Derselbe oder ein überholter Kontostand ändert nichts (dann kommt `worksite` selbst zurück). */
export function creditDug(worksite: Worksite, { mine, serial, total }: Account): Worksite {
  const known = worksite.credits.find((c) => c.mine === mine && c.serial === serial);
  const missing = total.map(([material, units]) => [material, units - amountOf(known?.taken ?? [], material)] as const);
  // Zähler steigen nur: Ist einer kleiner, ist die ganze Nachricht älter als das, was schon gebucht ist.
  if (missing.some(([, units]) => units < 0) || (known?.taken ?? []).some(([material]) => amountOf(total, material) === 0)) return worksite;
  const fresh = missing.filter(([, units]) => units > 0);
  if (fresh.length === 0) return worksite;
  const credit: Credit = { mine, serial, taken: total };
  return { ...worksite, bag: putDug(worksite.bag, fresh), credits: known ? worksite.credits.map((c) => (c === known ? credit : c)) : [...worksite.credits, credit] };
}

export function checkCredits(v: unknown): 'ok' | 'unknown' | 'broken' {
  if (!Array.isArray(v)) return 'broken';
  const seen = new Set<string>();
  let state: 'ok' | 'unknown' = 'ok';
  for (const row of v as unknown[]) {
    if (typeof row !== 'object' || row === null) return 'broken';
    const { mine, serial, taken } = row as Partial<Credit>;
    if (typeof mine !== 'string' || typeof serial !== 'string' || !isTally(taken) || seen.has(`${mine}:${serial}`)) return 'broken';
    seen.add(`${mine}:${serial}`);
    if (!taken.every(([id]) => isMaterial(id))) state = 'unknown';
  }
  return state;
}
