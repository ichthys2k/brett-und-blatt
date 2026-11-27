/*
 * Testdatum (Weihnachtsbäckerei, Plan `docs/spiele/brezelbach-weihnacht.md`): Mit `?datum=JJJJ-MM-TT` in der Adresse läuft die
 * Uhr dieses Browser-Tabs ab diesem Tag weiter (die Uhrzeit bleibt echt), damit sich Saison, Adventskalender, Feste,
 * Weihnachtsgeschichte und Schneehöhe vor dem Termin ansehen lassen. `?datum=aus` hebt es auf. Gemerkt nur für die Sitzung des
 * Tabs (`sessionStorage`), nie im Pass. Ohne den Zusatz tut dieses Modul nichts.
 *
 * Achtung: Der Brezelbach-Stand im Browser wird mit dem Testdatum geschrieben (geöffnete Türchen, Käufe). Darum im privaten
 * Fenster testen und nicht online spielen (der Server kennt die echte Zeit).
 */

const KEY = 'bub.datum';
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Das Datum aus der Adresse (`datum=JJJJ-MM-TT`), `'aus'` zum Aufheben oder `undefined`, wenn der Zusatz fehlt. */
export function parseTestDate(text: string): string | 'aus' | undefined {
  const match = /[?&]datum=([0-9a-z-]+)/.exec(text);
  if (!match) return undefined;
  if (match[1] === 'aus') return 'aus';
  const parts = DAY.exec(match[1]!);
  if (!parts) return undefined;
  const [y, m, d] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const check = new Date(y, m - 1, d);
  return check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d ? match[1] : undefined;
}

/** Um wie viele Millisekunden die Uhr verschoben wird: auf den gewünschten Tag, mit der echten Uhrzeit von `real`. */
export function testDateOffset(day: string, real: Date): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const target = new Date(y, m - 1, d, real.getHours(), real.getMinutes(), real.getSeconds(), real.getMilliseconds());
  return target.getTime() - real.getTime();
}

interface Env {
  Date: DateConstructor;
  location: { search: string; hash: string };
  sessionStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

/** Verschiebt die Uhr von `env`, wenn ein Testdatum gilt; liefert das Datum (`JJJJ-MM-TT`) oder `null`. */
export function installTestDate(env: Env): string | null {
  let day: string | null = null;
  try {
    const asked = parseTestDate(`${env.location.search}${env.location.hash}`);
    if (asked === 'aus') env.sessionStorage.removeItem(KEY);
    else if (asked) env.sessionStorage.setItem(KEY, asked);
    day = env.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (!day || !parseTestDate(`?datum=${day}`)) return null;
  const RealDate = env.Date;
  const offset = testDateOffset(day, new RealDate());
  class ShiftedDate extends RealDate {
    constructor(...args: unknown[]) {
      // Ohne Argumente „jetzt“ (verschoben), sonst wie das echte Date.
      if (args.length === 0) super(RealDate.now() + offset);
      else super(...(args as [number, number]));
    }

    static override now(): number {
      return RealDate.now() + offset;
    }
  }
  env.Date = ShiftedDate as unknown as DateConstructor;
  return day;
}

/** Kleiner Hinweis unten links, damit niemand das Testdatum vergisst. */
function showBadge(day: string): void {
  const [y, m, d] = day.split('-');
  const badge = document.createElement('div');
  badge.textContent = `Testdatum ${d}.${m}.${y}`;
  badge.setAttribute('role', 'status');
  badge.style.cssText = 'position:fixed;left:8px;bottom:calc(env(safe-area-inset-bottom,0px) + 70px);z-index:2000;padding:4px 10px;border-radius:999px;background:#8a1f11;color:#fff;font:600 12px system-ui,sans-serif;pointer-events:none;opacity:.9';
  document.body.appendChild(badge);
}

if (typeof window !== 'undefined') {
  const day = installTestDate(window as unknown as Env);
  if (day) {
    if (document.body) showBadge(day);
    else window.addEventListener('DOMContentLoaded', () => showBadge(day));
  }
}
