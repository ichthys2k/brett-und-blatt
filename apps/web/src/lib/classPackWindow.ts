import { classPackPhase, type ClassPack } from '@brett-und-blatt/online';

/*
 * Zeitfenster der Klassenpakete in der Oberfläche (#1052). Die Leitung wählt je Grenze einen Tag und optional eine Uhrzeit:
 * „Sichtbar ab“ ohne Uhrzeit gilt ab 0 Uhr, „Sichtbar bis“ ohne Uhrzeit schließt den ganzen Tag ein (gespeichert wird der
 * Beginn des Folgetags, ausschließlich). Mit Uhrzeit gilt genau dieser Zeitpunkt – z. B. „bis 8:00“ am Morgen der Klassenarbeit.
 * Gerechnet wird in der Ortszeit des Geräts; der Server vergleicht nur Zeitpunkte.
 */

const pad = (n: number): string => String(n).padStart(2, '0');

/** `YYYY-MM-DD` eines Zeitpunkts in Ortszeit (für `<input type="date">`). */
export function dayInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `HH:MM` eines Zeitpunkts in Ortszeit (für `<input type="time">`). */
export function timeInput(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Liegt der Zeitpunkt genau auf 0 Uhr Ortszeit? Dann zeigt die Oberfläche keine Uhrzeit. */
export function isMidnight(ms: number): boolean {
  const d = new Date(ms);
  return d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0;
}

/** Beginn des Tages aus `YYYY-MM-DD` in Ortszeit; `null` bei leerer oder ungültiger Eingabe. */
export function dayStart(input: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (date.getFullYear() !== Number(m[1]) || date.getMonth() !== Number(m[2]) - 1 || date.getDate() !== Number(m[3])) return null;
  return date.getTime();
}

/** Tag plus Uhrzeit (`HH:MM`) in Ortszeit; `null` bei ungültiger Uhrzeit. */
function atTime(day: number, time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number(m[1]), Number(m[2])).getTime();
}

/** Ende (ausschließlich) eines ganzen Tages: Beginn des Folgetags in Ortszeit (Sommerzeit-fest). */
export function dayEnd(input: string): number | null {
  const start = dayStart(input);
  if (start === null) return null;
  const d = new Date(start);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

/** Eingabe für „Sichtbar ab“ aus dem gespeicherten Zeitpunkt (Uhrzeit leer bei 0 Uhr). */
export function fromInputs(from: number | undefined): { day: string; time: string } {
  if (from === undefined) return { day: '', time: '' };
  return { day: dayInput(from), time: isMidnight(from) ? '' : timeInput(from) };
}

/** Eingabe für „Sichtbar bis“: Ein Ende um 0 Uhr ist der ganze Vortag ohne Uhrzeit. */
export function untilInputs(until: number | undefined): { day: string; time: string } {
  if (until === undefined) return { day: '', time: '' };
  return isMidnight(until) ? { day: dayInput(until - 1), time: '' } : { day: dayInput(until), time: timeInput(until) };
}

const shortDay = (ms: number): string => new Date(ms).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
const clock = (ms: number): string => `${new Date(ms).getHours()}:${pad(new Date(ms).getMinutes())} Uhr`;

/** „Do., 3.12.“ oder „Do., 3.12., 8:00 Uhr“. */
const fromText = (from: number): string => (isMidnight(from) ? shortDay(from) : `${shortDay(from)}, ${clock(from)}`);
/** Ende um 0 Uhr: der letzte ganze Tag; sonst Tag und Uhrzeit. */
const untilText = (until: number): string => (isMidnight(until) ? shortDay(until - 1) : `${shortDay(until)}, ${clock(until)}`);

/** Kurzer Text zum Fenster eines Pakets: für die Leitung mit Zustand, für Mitglieder nur das Ende. `undefined` ohne Fenster. */
export function packWindowText(pack: Pick<ClassPack, 'from' | 'until'>, now: number, lead: boolean): string | undefined {
  const phase = classPackPhase(pack, now);
  const end = pack.until !== undefined ? `bis ${untilText(pack.until)}` : undefined;
  if (!lead) return end ? `Sichtbar ${end}` : undefined;
  if (phase === 'ended') return `Abgelaufen – Mitglieder sehen es nicht mehr${pack.until !== undefined ? ` (sichtbar war es bis ${untilText(pack.until)})` : ''}`;
  if (phase === 'planned') return `Geplant – sichtbar ab ${fromText(pack.from!)}${end ? ` ${end}` : ''}`;
  return end ? `Sichtbar ${end}` : undefined;
}

export interface WindowInput {
  fromDay: string;
  fromTime: string;
  untilDay: string;
  untilTime: string;
}

/** Prüft die Eingabe im Fenster; Fehlertext oder die Werte für die Aktion `packWindow`. */
export function readWindowInput(input: WindowInput, now: number): { from: number | null; until: number | null } | { error: string } {
  const read = (dayText: string, timeText: string, end: boolean): number | null | { error: string } => {
    if (!dayText.trim()) return timeText.trim() ? { error: 'Zur Uhrzeit fehlt der Tag.' } : null;
    const day = dayStart(dayText);
    if (day === null) return { error: 'Bitte ein gültiges Datum wählen.' };
    if (!timeText.trim()) return end ? dayEnd(dayText) : day;
    return atTime(day, timeText) ?? { error: 'Bitte eine gültige Uhrzeit wählen.' };
  };
  const from = read(input.fromDay, input.fromTime, false);
  if (from !== null && typeof from === 'object') return from;
  const until = read(input.untilDay, input.untilTime, true);
  if (until !== null && typeof until === 'object') return until;
  if (until !== null && until <= now) return { error: 'Das Ende darf nicht in der Vergangenheit liegen.' };
  if (from !== null && until !== null && until <= from) return { error: 'Das Ende muss nach dem Beginn liegen.' };
  return { from, until };
}
