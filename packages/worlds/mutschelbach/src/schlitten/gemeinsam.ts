/*
 * Schlittenrennen mit Freunden: Einladung und Fahrt laufen über die Welt-Ereignisse des Raums, nur mit Zahlen und
 * festen Kennungen, nie mit Text (`docs/jugendschutz.md`). Jedes Gerät rechnet seinen eigenen Schlitten; die anderen
 * folgen ihren gemeldeten Ständen. Reine Logik.
 */

/** So viele fahren höchstens zusammen. */
export const FAHRER_MAX = 8;
/** Alle so viele Schritte (60 je Sekunde) meldet man seinen Stand; der Raum nimmt höchstens 10 Ereignisse je Sekunde an. */
export const STAND_TAKTE = 12;
/** So lange gilt eine Einladung. */
export const RUF_SEKUNDEN = 25;

export type SchlittenNachricht =
  | { k: 'ruf' }
  | { k: 'mit'; zu: string }
  | { k: 'doch'; zu: string }
  | { k: 'los'; wer: string[] }
  | { k: 'ab' }
  | { k: 'stand'; s: number; d: number; y: number; v: number }
  | { k: 'ziel'; ms: number }
  | { k: 'raus' };

export type SchlittenEreignis = { type: 'schlitten'; by: string } & SchlittenNachricht;

const zahl = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= max;
const kennung = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80;

export function istSchlittenEreignis(ev: unknown): ev is SchlittenEreignis {
  const e = ev as Record<string, unknown> | null;
  if (!e || e.type !== 'schlitten' || !kennung(e.by)) return false;
  switch (e.k) {
    case 'ruf':
    case 'ab':
    case 'raus':
      return true;
    case 'mit':
    case 'doch':
      return kennung(e.zu);
    case 'los':
      return Array.isArray(e.wer) && e.wer.length <= FAHRER_MAX && e.wer.every(kennung) && new Set(e.wer).size === e.wer.length;
    case 'stand':
      return zahl(e.s, 10_000) && zahl(e.d, 50) && zahl(e.y, 2000) && zahl(e.v, 120);
    case 'ziel':
      return zahl(e.ms, 3_600_000) && e.ms > 0;
    default:
      return false;
  }
}
