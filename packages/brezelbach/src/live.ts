import { GUILDS } from './buildings';
import { awayBoundaries, awayFactorAt, awayTotalMs } from './away';
import { balance, boostUntil, guildDayUntil, guildProduction, ledgersOf, production, staffLevel, tick, type BrezelbachState } from './state';

/*
 * Anzeige des Vorrats „in Echtzeit“ (#850): Die Oberfläche soll den Vorrat flüssig wachsen lassen, ohne den Stand jede
 * Sekunde oder gar jedes Bild neu zu rechnen. Dafür reicht eine Gerade: `LiveStock` hält den Vorrat zu einem Zeitpunkt und
 * den Ertrag je Sekunde; jeder Wert dazwischen ist `base + rate · Δt`. Neu gerechnet wird nur, wenn sich der Stand ändert
 * (Klick, Kauf, Abgleich) oder der Ertrag sich ändert (`until`: Ende eines Zunfttags, Obergrenze der Abwesenheit).
 */

export interface LiveStock {
  /** Zeitpunkt der Berechnung (ms). */
  at: number;
  /** Vorrat zum Zeitpunkt `at`, einschließlich der noch nicht gutgeschriebenen Produktion. */
  base: number;
  /** Brezeln je Sekunde ab `at` bis `until`. */
  rate: number;
  /** Bis hierhin gilt `rate` (ms); danach neu rechnen. `Infinity`, wenn sie sich nie ändert. */
  until: number;
}

/** Vorrat und Ertrag zum Zeitpunkt `now`, rein (der Stand wird nicht geändert). */
export function liveStock(state: BrezelbachState, deviceId: string, now: number): LiveStock {
  const t = tick(state, deviceId, now);
  const base = balance(state) + t.gained;
  const last = ledgersOf(state).reduce((max, l) => Math.max(max, l.lastTick), 0);
  // Ohne Uhr (noch nie gebacken) oder bei erkalteten Öfen (#943) wächst nichts, bis die Seite gutschreibt.
  const level = staffLevel(state);
  const gap = now - last;
  if (last <= 0 || gap >= awayTotalMs(level)) return { at: now, base, rate: 0, until: Infinity };
  const perGuild = guildProduction(state);
  let until = last + (awayBoundaries(level).find((b) => b > gap) ?? awayTotalMs(level));
  for (const g of GUILDS) {
    const end = guildDayUntil(state, g.id);
    if (perGuild[g.id] > 0 && end > now) until = Math.min(until, end);
  }
  const glow = boostUntil(state, 'glow');
  if (glow > now) until = Math.min(until, glow);
  return { at: now, base, rate: production(state, now) * awayFactorAt(level, gap), until: Math.max(until, now) };
}

/** Wert der Geraden zum Zeitpunkt `now` (nicht über `until` hinaus). */
export function liveValue(stock: LiveStock, now: number): number {
  return stock.base + (stock.rate * Math.max(0, Math.min(now, stock.until) - stock.at)) / 1000;
}
