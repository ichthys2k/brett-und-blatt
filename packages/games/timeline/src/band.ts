import type { BotLevel, EventItem, Rng } from '@brett-und-blatt/engine';

/*
 * Spielart Zeitband (#1360, aus dem Entwurf #58): Ein gemeinsames Band mit drei Ankerkarten, jede Runde eine neue Karte.
 * Alle legen gleichzeitig und verdeckt eine Kerbe in eine Lücke. Enge Lücken zählen mehr (Engstellen-Wertung), und wer auf
 * einer früheren Stufe der Hinweisleiter festlegt, bekommt mehr Punkte.
 */

/** Eine Karte auf dem Band: Name, Jahr zum Anzeigen und Zahlenwert zum Ordnen. */
export interface BandCard {
  name: string;
  year: string;
  value: number;
}

/** Karte des Stapels vor dem Spiel: dazu das Thema für Stufe 2 der Hinweisleiter. */
export interface BandSource extends BandCard {
  topic: string;
}

/** Stufen der Hinweisleiter: Ereignis, Thema, Jahrhunderthälfte. */
export const BAND_STAGES = 3;
/** Ankerkarten zu Beginn. */
export const BAND_ANCHORS = 3;

/** Punkte für die richtige Lücke je Stufe: eng (bis 10 Jahre), mittel (11 bis 50), weit (darüber oder am Rand). */
export const BAND_POINTS = { eng: [4, 3, 2], mittel: [3, 2, 1], weit: [2, 1, 1], nachbar: [1, 1, 0] } as const;
export const BAND_NARROW = 10;
export const BAND_MEDIUM = 50;

/**
 * Jahreszahl aus dem Katalog: „1876“, „um 1450“, „753 v. Chr.“, „1519–1522“ (Beginn zählt), „1920er“. Ohne Zahl null.
 */
export function parseYear(text: string): number | null {
  const m = /(\d{1,4})/.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  return /v\.\s*Chr/.test(text) ? -n : n;
}

/** Jahr eigenen Lernstoffs zum Anzeigen. */
export const formatYear = (year: number): string => (year < 0 ? `${-year} v. Chr.` : String(year));

/** Stufe 3 der Hinweisleiter: „Zweite Hälfte des 19. Jahrhunderts“, „Erste Hälfte des 8. Jahrhunderts v. Chr.“. */
export function centuryHint(value: number): string {
  const bc = value < 0;
  const y = Math.max(1, Math.abs(Math.round(value)));
  const century = Math.floor((y - 1) / 100) + 1;
  const inCentury = (y - 1) % 100;
  // Vor Christus zählen die Jahre rückwärts: 800 bis 751 v. Chr. ist die erste Hälfte des 8. Jahrhunderts.
  const first = bc ? inCentury >= 50 : inCentury < 50;
  return `${first ? 'Erste' : 'Zweite'} Hälfte des ${century}. Jahrhunderts${bc ? ' v. Chr.' : ''}`;
}

/** Richtige Lücken (0 = vor der ersten Karte, n = nach der letzten). Bei gleichem Jahr zählen beide Nachbarlücken. */
export function correctGaps(band: readonly { value: number }[], value: number): number[] {
  const gaps: number[] = [];
  for (let i = 0; i <= band.length; i++) {
    if ((i === 0 || band[i - 1]!.value <= value) && (i === band.length || value <= band[i]!.value)) gaps.push(i);
  }
  return gaps;
}

/** Breite einer Lücke in Jahren; die Ränder sind unendlich weit. */
export function gapWidth(band: readonly { value: number }[], gap: number): number {
  return gap === 0 || gap === band.length ? Infinity : band[gap]!.value - band[gap - 1]!.value;
}

export const gapClass = (width: number): 'eng' | 'mittel' | 'weit' => (width <= BAND_NARROW ? 'eng' : width <= BAND_MEDIUM ? 'mittel' : 'weit');

/** Punkte einer Kerbe: richtige Lücke nach Enge und Stufe, direkte Nachbarlücke ein Trostpunkt (auf Stufe 3 keiner). */
export function scoreBandGap(band: readonly { value: number }[], value: number, gap: number, stage: number): number {
  const s = Math.max(0, Math.min(BAND_STAGES - 1, stage));
  const right = correctGaps(band, value);
  if (right.includes(gap)) return BAND_POINTS[gapClass(gapWidth(band, gap))][s];
  return right.some((r) => Math.abs(r - gap) === 1) ? BAND_POINTS.nachbar[s] : 0;
}

/** Höchstpunkte, wenn man jetzt (auf dieser Stufe) richtig in einer engen Lücke festlegt. */
export const bandMaxPoints = (stage: number): number => BAND_POINTS.eng[Math.max(0, Math.min(BAND_STAGES - 1, stage))];

/** Text einer Lücke für Zugtexte und Vorlesen: „vor A“, „zwischen A und B“, „nach Z“. */
export function gapLabel(band: readonly { name: string }[], gap: number): string {
  if (band.length === 0) return 'aufs Band';
  if (gap === 0) return `vor „${band[0]!.name}“`;
  if (gap === band.length) return `nach „${band[band.length - 1]!.name}“`;
  return `zwischen „${band[gap - 1]!.name}“ und „${band[gap]!.name}“`;
}

/** Karte an ihren Platz im Band einsortieren (bei gleichem Jahr hinter die liegende). */
export function insertCard<T extends { value: number }>(band: readonly T[], card: T): T[] {
  const at = band.findIndex((c) => c.value > card.value);
  return at < 0 ? [...band, card] : [...band.slice(0, at), card, ...band.slice(at)];
}

/**
 * Stapel einer Partie: höchstens eine Karte je Jahr (sonst lägen „Kolumbus erreicht Amerika“ und „Kolumbus in Amerika“
 * nebeneinander), drei Anker gut verteilt (bei einem Sechstel, der Hälfte und fünf Sechsteln des Stapels), die übrigen
 * gemischt als Runden.
 */
export function dealBand(pool: readonly BandSource[], count: number, rng: Rng): { anchors: BandSource[]; cards: BandSource[] } {
  const byYear = new Map<number, BandSource>();
  for (const card of rng.shuffle([...pool])) if (!byYear.has(card.value)) byYear.set(card.value, card);
  const deck = [...byYear.values()].slice(0, count + BAND_ANCHORS);
  const sorted = [...deck].sort((a, b) => a.value - b.value);
  const n = sorted.length;
  const anchorIdx = new Set([Math.floor(n / 6), Math.floor(n / 2), Math.min(n - 1, Math.floor((5 * n) / 6))]);
  const anchors = sorted.filter((_, i) => anchorIdx.has(i));
  const cards = deck.filter((c) => !anchors.includes(c));
  return { anchors, cards };
}

/** Eigene Ereignisse mit Jahr (Option `lern`) als Stapel fürs Band; Thema ist die Reihe, sonst der Name des Stoffs. */
export function bandSourcesFromLearn(items: readonly EventItem[], name: string): BandSource[] {
  return items.flatMap((e) => (e.year === undefined ? [] : [{ name: e.event, year: formatYear(e.year), value: e.year, topic: e.series || name }]));
}

/** Unschärfe des Bots „Chronist“ in Jahren je Stufe. */
const BOT_SPREAD: Record<BotLevel, number> = { easy: 80, medium: 25, hard: 6 };

/** Der Bot schätzt das Jahr mit Unschärfe und legt in die Lücke, in der seine Schätzung liegt. */
export function botGap(band: readonly { value: number }[], value: number | null, level: BotLevel, rng: Rng): number {
  if (value === null) return Math.floor(rng.next() * (band.length + 1));
  const guess = value + (rng.next() * 2 - 1) * BOT_SPREAD[level];
  const gaps = correctGaps(band, guess);
  return gaps[Math.floor(rng.next() * gaps.length)]!;
}
