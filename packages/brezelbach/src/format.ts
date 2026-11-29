/*
 * Zahlen und Zeiten für die Oberfläche, deutsch formatiert. Große Zahlen mit Kurzwort („2,3 Mio.“), damit sie auf
 * jedem Handy in eine Zeile passen.
 */

const UNITS: readonly [number, string][] = [
  [1e33, 'Quintd.'],
  [1e30, 'Quint.'],
  [1e27, 'Quadrd.'],
  [1e24, 'Quadr.'],
  [1e21, 'Trd.'],
  [1e18, 'Trio.'],
  [1e15, 'Brd.'],
  [1e12, 'Bio.'],
  [1e9, 'Mrd.'],
  [1e6, 'Mio.'],
];

const decimal = (value: number, digits: number, fixed = false) =>
  value.toLocaleString('de-DE', { maximumFractionDigits: digits, minimumFractionDigits: fixed ? digits : 0 });

/** Brezeln für die Anzeige: „7“, „0,4“, „12.345“, „2,35 Mio.“, über 10^36 wissenschaftlich. */
export function formatPretzels(value: number): string {
  if (!Number.isFinite(value)) return '–';
  const sign = value < 0 ? '−' : '';
  const n = Math.abs(value);
  if (n >= 1e36) {
    const exponent = Math.floor(Math.log10(n));
    return `${sign}${decimal(n / 10 ** exponent, 2)} · 10^${exponent}`;
  }
  for (const [size, unit] of UNITS) if (n >= size) return `${sign}${decimal(n / size, n / size < 100 ? 2 : 1)} ${unit}`;
  if (n < 10 && n % 1 !== 0) return `${sign}${decimal(n, 1)}`;
  return `${sign}${decimal(Math.floor(n), 0)}`;
}

/**
 * Wie `formatPretzels`, aber für die laufende Anzeige (#850): bei Kurzwörtern eine Stelle mehr („2,352 Mio.“), damit der
 * wachsende Vorrat auch bei großen Zahlen sichtbar tickt, und immer mit gleich vielen Stellen („2,350 Mio.“, „7,0“),
 * damit die Zahl nicht breiter und schmaler wird und die Knöpfe daneben nicht hin- und herspringen.
 */
export function formatPretzelsLive(value: number): string {
  if (!Number.isFinite(value) || Math.abs(value) >= 1e36) return formatPretzels(value);
  const sign = value < 0 ? '−' : '';
  const n = Math.abs(value);
  for (const [size, unit] of UNITS) if (n >= size) return `${sign}${decimal(n / size, n / size < 10 ? 3 : n / size < 100 ? 2 : 1, true)} ${unit}`;
  if (n < 10) return `${sign}${decimal(n, 1, true)}`;
  return formatPretzels(value);
}

/** Brezeln je Sekunde: „0,1/s“, „1,5 Mio./s“. */
export function formatRate(value: number): string {
  return `${formatPretzels(value)}/s`;
}

/** Dauer für Backzeit und Abwesenheit: „45 Sek.“, „15 Min.“, „2 Std. 5 Min.“. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} Sek.`;
  const minutes = Math.round(s / 60);
  if (minutes < 60) return `${minutes} Min.`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} Std.` : `${hours} Std. ${rest} Min.`;
}
