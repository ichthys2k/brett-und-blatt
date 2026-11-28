/*
 * Die Öfen kühlen ab (#943): Solange die Seite zu ist, backen die Öfen 15 Minuten voll, dann je 15 Minuten mit 75, 50 und
 * 25 %, danach sind sie kalt, bis man wiederkommt. Angestellte legen Holz nach und verlängern die volle Phase bis zu 48
 * Stunden (Stufen 1–8, gekauft über den Entdeckungsbaum, #941). Das ersetzt die frühere Grenze „höchstens 8 Stunden voll“.
 *
 * Gemessen wird die Lücke zwischen zwei Gutschreibungen (`tick`): Auf der offenen Seite sind das Sekunden und die Öfen
 * glühen voll. Hier nur reine Zahlen und Rechnungen ohne Stand.
 */

/** Jede Abkühl-Phase dauert so lange (ms). */
export const AWAY_STEP_MS = 15 * 60 * 1000;
/** Ertrag der drei Abkühl-Phasen nach der vollen Phase; danach 0. */
export const AWAY_COOLING = [0.75, 0.5, 0.25] as const;

export interface Staff {
  /** 0 = niemand, 1 … `STAFF_MAX`. */
  level: number;
  name: string;
  text: string;
  /** So lange backen die Öfen ohne dich voll (ms). */
  fullMs: number;
}

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

export const STAFF: readonly Staff[] = [
  { level: 0, name: 'Niemand', text: 'Ohne Hilfe halten die Öfen 15 Minuten voll.', fullMs: 15 * MIN },
  { level: 1, name: 'Lehrbub mit dem Holzkorb', text: 'Legt ein paar Scheite nach.', fullMs: 30 * MIN },
  { level: 2, name: 'Holzträgerin', text: 'Bringt Holz vom Stapel hinter dem Haus.', fullMs: HOUR },
  { level: 3, name: 'Ofenknecht', text: 'Versteht sich auf Glut und Zug.', fullMs: 2 * HOUR },
  { level: 4, name: 'Holzfuhre vom Köhler', text: 'Trockenes Holz in Mengen.', fullMs: 4 * HOUR },
  { level: 5, name: 'Zwei Ofenknechte im Wechsel', text: 'Einer wacht, einer ruht.', fullMs: 8 * HOUR },
  { level: 6, name: 'Nachtbäcker', text: 'Die Öfen glühen die ganze Nacht.', fullMs: 12 * HOUR },
  { level: 7, name: 'Eigenes Holzlager', text: 'Ein Tag Vorrat unterm Dach.', fullMs: 24 * HOUR },
  { level: 8, name: 'Hofholzmeister des Königs', text: 'Zwei Tage lang brennt kein Ofen herunter.', fullMs: 48 * HOUR },
];

export const STAFF_MAX = STAFF.length - 1;

/** Stufe der Angestellten, auf 0 … `STAFF_MAX` begrenzt. */
export const clampStaff = (level: number): number => Math.max(0, Math.min(STAFF_MAX, Math.floor(level) || 0));

export const staffInfo = (level: number): Staff => STAFF[clampStaff(level)]!;

export interface AwaySegment {
  ms: number;
  factor: number;
}

/** Die Phasen einer Abwesenheit bei dieser Stufe, von Beginn an. Danach ist der Ertrag 0. */
export function awaySegments(level: number): AwaySegment[] {
  return [{ ms: staffInfo(level).fullMs, factor: 1 }, ...AWAY_COOLING.map((factor) => ({ ms: AWAY_STEP_MS, factor }))];
}

/** Gesamtdauer, in der die Öfen überhaupt noch etwas backen (ms). */
export const awayTotalMs = (level: number): number => awaySegments(level).reduce((sum, s) => sum + s.ms, 0);

/** Ertragsfaktor nach `gapMs` Abwesenheit (0 … 1). */
export function awayFactorAt(level: number, gapMs: number): number {
  let from = 0;
  for (const s of awaySegments(level)) {
    if (gapMs < from + s.ms) return s.factor;
    from += s.ms;
  }
  return 0;
}

/** Zeitpunkte (ms seit Beginn der Abwesenheit), an denen der Faktor wechselt – einschließlich des Endes. */
export function awayBoundaries(level: number): number[] {
  const out: number[] = [];
  let at = 0;
  for (const s of awaySegments(level)) {
    at += s.ms;
    out.push(at);
  }
  return out;
}

/** Wie lange die Öfen in einer Lücke von `gapMs` noch etwas gebacken haben (ms). */
export const awayWarmMs = (level: number, gapMs: number): number => Math.min(Math.max(0, gapMs), awayTotalMs(level));
