import { classPackPhase, type ClassPack } from '@brett-und-blatt/online';

/*
 * Zeitfenster der Klassenpakete in der Oberfläche (#1052). Die Leitung wählt Tage, keine Uhrzeiten: „sichtbar ab“ gilt ab
 * 0 Uhr des Tages, „sichtbar bis“ einschließlich des ganzen Tages (gespeichert wird der Beginn des Folgetags, ausschließlich).
 * Gerechnet wird in der Ortszeit des Geräts; der Server vergleicht nur Zeitpunkte.
 */

const pad = (n: number): string => String(n).padStart(2, '0');

/** `YYYY-MM-DD` eines Zeitpunkts in Ortszeit (für `<input type="date">`). */
export function dayInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Beginn des Tages aus `YYYY-MM-DD` in Ortszeit; `null` bei leerer oder ungültiger Eingabe. */
export function dayStart(input: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (date.getFullYear() !== Number(m[1]) || date.getMonth() !== Number(m[2]) - 1 || date.getDate() !== Number(m[3])) return null;
  return date.getTime();
}

/** Ende (ausschließlich) eines ganzen Tages: Beginn des Folgetags in Ortszeit (Sommerzeit-fest). */
export function dayEnd(input: string): number | null {
  const start = dayStart(input);
  if (start === null) return null;
  const d = new Date(start);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

/** Der letzte sichtbare Tag zu einem gespeicherten Ende (ausschließlich) als `YYYY-MM-DD`. */
export const lastDayInput = (until: number): string => dayInput(until - 1);

const shortDay = (ms: number): string => new Date(ms).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });

/** Kurzer Text zum Fenster eines Pakets: für die Leitung mit Zustand, für Mitglieder nur das Ende. `undefined` ohne Fenster. */
export function packWindowText(pack: Pick<ClassPack, 'from' | 'until'>, now: number, lead: boolean): string | undefined {
  const phase = classPackPhase(pack, now);
  const end = pack.until !== undefined ? `bis ${shortDay(pack.until - 1)}` : undefined;
  if (!lead) return end ? `Sichtbar ${end}` : undefined;
  if (phase === 'ended') return `Abgelaufen – Mitglieder sehen es nicht mehr${pack.until !== undefined ? ` (letzter Tag ${shortDay(pack.until - 1)})` : ''}`;
  if (phase === 'planned') return `Geplant – sichtbar ab ${shortDay(pack.from!)}${end ? ` ${end}` : ''}`;
  return end ? `Sichtbar ${end}` : undefined;
}

/** Prüft die Eingabe im Fenster; Fehlertext oder die Werte für die Aktion `packWindow`. */
export function readWindowInput(fromInput: string, untilInput: string, now: number): { from: number | null; until: number | null } | { error: string } {
  const from = fromInput.trim() ? dayStart(fromInput) : null;
  const until = untilInput.trim() ? dayEnd(untilInput) : null;
  if ((fromInput.trim() && from === null) || (untilInput.trim() && until === null)) return { error: 'Bitte ein gültiges Datum wählen.' };
  if (until !== null && until <= now) return { error: 'Der letzte Tag darf nicht in der Vergangenheit liegen.' };
  if (from !== null && until !== null && until <= from) return { error: 'Der letzte Tag muss am oder nach dem ersten Tag liegen.' };
  return { from, until };
}
