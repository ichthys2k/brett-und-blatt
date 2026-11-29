/*
 * Zahlen auf Deutsch („12.345,5“) in QML (#1028): V4 kennt keine Gebietsschemata, `toLocaleString('de-DE', …)` liefert dort
 * „12345.5“. Alle Widgets in plasmashell teilen sich eine JavaScript-Umgebung; deshalb wird `Number.prototype.toLocaleString`
 * nur für die Dauer eines (synchronen) Aufrufs ersetzt und danach wiederhergestellt.
 */

export function formatDe(value: number, options?: { maximumFractionDigits?: number; minimumFractionDigits?: number }): string {
  const max = options?.maximumFractionDigits ?? 3;
  const min = options?.minimumFractionDigits ?? 0;
  if (!Number.isFinite(value)) return String(value);
  const [whole, fraction = ''] = Math.abs(value).toFixed(max).split('.');
  let frac = fraction.replace(/0+$/, '');
  while (frac.length < min) frac += '0';
  return `${value < 0 ? '-' : ''}${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${frac ? `,${frac}` : ''}`;
}

const nativeWorks = (): boolean => {
  try {
    return (12345.5).toLocaleString('de-DE', { maximumFractionDigits: 1 }) === '12.345,5';
  } catch {
    return false;
  }
};

/** Führt `fn` mit deutscher Zahlenformatierung aus, wenn die Umgebung sie nicht selbst kann. */
export function withGermanNumbers<T>(fn: () => T): T {
  if (nativeWorks()) return fn();
  const original = Number.prototype.toLocaleString;
  // eslint-disable-next-line no-extend-native -- nur für die Dauer dieses Aufrufs, siehe oben
  Number.prototype.toLocaleString = function (this: number, _locale?: unknown, options?: Intl.NumberFormatOptions) {
    return formatDe(Number(this), options);
  } as typeof original;
  try {
    return fn();
  } finally {
    Number.prototype.toLocaleString = original;
  }
}
