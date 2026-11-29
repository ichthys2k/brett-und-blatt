/*
 * Fortschritt zum nächsten Kauf: wie viel vom Preis schon im Vorrat liegt und wie lange es noch dauert.
 * Rein, damit die Gebäudeliste daraus einen Balken und einen Text machen kann.
 */

export interface BuyProgress {
  /** Anteil des Preises, der schon da ist (0 bis 1). Bei 1 ist der Kauf möglich. */
  fraction: number;
  /** Noch fehlende Brezeln (0, wenn der Kauf möglich ist). */
  missing: number;
  /** Sekunden bis zum Kauf bei gleichbleibendem Ertrag; `null`, wenn nichts gebacken wird. */
  secondsLeft: number | null;
}

/** `stock` ist der Vorrat, `price` der Preis der gewählten Menge, `rate` der Ertrag je Sekunde. */
export function buyProgress(stock: number, price: number, rate: number): BuyProgress {
  if (!(price > 0)) return { fraction: 1, missing: 0, secondsLeft: 0 };
  const have = Math.max(0, Number.isFinite(stock) ? stock : 0);
  if (have >= price) return { fraction: 1, missing: 0, secondsLeft: 0 };
  const missing = price - have;
  return { fraction: have / price, missing, secondsLeft: rate > 0 && Number.isFinite(rate) ? missing / rate : null };
}
