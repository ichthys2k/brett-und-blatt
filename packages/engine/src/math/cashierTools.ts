/*
 * Kasse (#1769): das Antwort-Werkzeug `kasse(preis; bezahlt)` für Wechselgeld in Euro (Klasse 2 bis 4). Beide Zahlen stehen in **Cent**
 * (ganz, ab 1), z. B. `kasse(345; 500)` für „3,45 € gekauft, mit 5 € bezahlt“. Das Kind gibt das Wechselgeld heraus, indem es Münzen und
 * Scheine hinlegt (Herausgeben durch Ergänzen: vom Preis hoch bis zum bezahlten Betrag). Die Antwort ist die Summe des Hingelegten als
 * Geldbetrag mit Komma („1,55“), also das Format `geld` der Vorlagen. Diese Datei liest und prüft die Aufgabe, stellt die Stückelung bereit
 * und schreibt die Hinweise; die Oberfläche liegt in `packages/ui/src/answerTools/kasse`. Dazu kommen die Kundschaft des Brezelstands
 * (`standCustomer`: Waren, Preise und bezahlter Betrag aus einem Seed, Stufe 1 bis 5) und eine kleine Rechnung der Waren.
 *
 *   kasse(preis; bezahlt)   preis 1 bis 99 999 ct, bezahlt größer als preis und höchstens 100 000 ct; das Wechselgeld ist höchstens 999,99 €.
 * Nur mit Münzen und Scheinen von 1 ct bis 50 € (eigene schlichte Zeichnungen, keine echten Bilder).
 */
import { Rng } from '../random';

export const MAX_PRICE_CENTS = 99_999;
export const MAX_PAID_CENTS = 100_000;

export interface CashUnit {
  /** Wert in Cent. */
  cents: number;
  /** Münze oder Schein. */
  kind: 'coin' | 'note';
  /** Kurzer Text auf dem Stück: „5 ct“, „2 €“. */
  label: string;
  /** Gesprochener Name: „5 Cent“, „2 Euro“. */
  name: string;
}

const unit = (cents: number): CashUnit => {
  const euro = cents >= 100;
  const value = euro ? cents / 100 : cents;
  return { cents, kind: cents >= 500 ? 'note' : 'coin', label: `${value} ${euro ? '€' : 'ct'}`, name: `${value} ${euro ? 'Euro' : 'Cent'}` };
};

/** Die Stückelung von klein nach groß: acht Münzen (1 ct bis 2 €) und vier Scheine (5 € bis 50 €). */
export const CASH_UNITS: readonly CashUnit[] = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].map(unit);

export interface CashTask {
  /** Preis der Ware in Cent. */
  price: number;
  /** Bezahlter Betrag in Cent. */
  paid: number;
  /** Das Wechselgeld in Cent (paid − price). */
  change: number;
}

/** Schreibt Cent als Geldbetrag mit Komma: 155 → „1,55“, 500 → „5,00“; ab 10 000 ct in Dreiergruppen wie das Format `geld`. */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '−' : '';
  const abs = Math.abs(Math.round(cents));
  const euro = Math.floor(abs / 100);
  const grouped = euro >= 10_000 ? String(euro).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') : String(euro);
  return `${sign}${grouped},${String(abs % 100).padStart(2, '0')}`;
}

/** Wie `formatCents` mit „ €“ dahinter. */
export const formatEuro = (cents: number): string => `${formatCents(cents)} €`;

/** Baut die Aufgabe aus den Zahlen des Aufrufs; eine Meldung, wenn sie nicht taugt. */
export function buildCashier(numbers: readonly number[]): CashTask | string {
  const [price = 0, paid = 0] = numbers;
  if (![price, paid].every(Number.isInteger)) return 'Werkzeug kasse: nur ganze Cent-Beträge.';
  if (price < 1 || price > MAX_PRICE_CENTS) return `Werkzeug kasse: Der Preis liegt zwischen 1 und ${MAX_PRICE_CENTS} Cent.`;
  if (paid <= price) return 'Werkzeug kasse: Es wurde mehr bezahlt als der Preis, sonst gibt es kein Wechselgeld.';
  if (paid > MAX_PAID_CENTS) return `Werkzeug kasse: höchstens ${MAX_PAID_CENTS} Cent bezahlt.`;
  return { price, paid, change: paid - price };
}

/** Die Antwort des Werkzeugs: das Wechselgeld als Betrag mit Komma („1,55“). */
export const cashierResult = (task: CashTask): string => formatCents(task.change);

/** Wert eines Haufens: Stückzahl je Wert (Schlüssel = Cent). */
export type CashPile = Readonly<Record<number, number>>;

export const pileValue = (pile: CashPile): number => Object.entries(pile).reduce((sum, [cents, n]) => sum + Number(cents) * n, 0);
export const pileCount = (pile: CashPile): number => Object.values(pile).reduce((sum, n) => sum + n, 0);

/** Höchstens so viele Stücke liegen auf dem Tisch (Platz auf dem Handy). */
export const MAX_PIECES = 30;

/** Legt ein Stück dazu (oder nimmt eins weg); der Haufen bleibt unverändert, wenn es nicht geht. */
export function addPiece(pile: CashPile, cents: number, delta: 1 | -1 = 1): CashPile {
  const have = pile[cents] ?? 0;
  if (!CASH_UNITS.some((u) => u.cents === cents)) return pile;
  if (delta > 0 ? pileCount(pile) >= MAX_PIECES : have <= 0) return pile;
  const next = { ...pile, [cents]: have + delta };
  if (next[cents] === 0) delete next[cents];
  return next;
}

/** Die Stückelung, die ein Kind anbietet bekommt: alles, was nicht größer ist als der bezahlte Betrag. */
export const unitsFor = (task: CashTask): CashUnit[] => CASH_UNITS.filter((u) => u.cents <= task.paid);

/** Wie weit man beim Ergänzen schon ist: Preis plus das Hingelegte. */
export const reachedCents = (task: CashTask, pile: CashPile): number => task.price + pileValue(pile);

/** Die Anweisung über dem Tisch; sie nennt den Weg („zähle hoch“), nie das Ergebnis. */
export function cashierMessage(task: CashTask, pile: CashPile): string {
  const given = pileValue(pile);
  const reached = task.price + given;
  if (given === 0) return `Zähle vom Preis ${formatEuro(task.price)} hoch bis ${formatEuro(task.paid)} und lege dabei Münzen und Scheine hin.`;
  if (reached < task.paid) return `Du bist bei ${formatEuro(reached)}. Zähle weiter bis ${formatEuro(task.paid)}.`;
  if (reached === task.paid) return `Du bist bei ${formatEuro(task.paid)}. Das passt zum bezahlten Betrag: Gib es heraus.`;
  return `Du bist schon über ${formatEuro(task.paid)} (bei ${formatEuro(reached)}). Nimm ein Stück zurück.`;
}

/** Ein Hinweis nach einer falschen Abgabe (ohne die Lösung zu verraten). */
export function cashierWrongHint(task: CashTask, answerCents: number): string {
  if (answerCents < task.change) return `Das ist noch zu wenig. Beginne beim Preis ${formatEuro(task.price)} und zähle hoch, bis du bei ${formatEuro(task.paid)} ankommst.`;
  return `Das ist zu viel. Beginne beim Preis ${formatEuro(task.price)} und höre bei ${formatEuro(task.paid)} auf zu zählen.`;
}

/** Liest einen getippten Betrag („3,45“, „3.45“, „3,45 €“, „3“) in Cent; `null`, wenn er keiner ist. */
export function readEuroCents(text: string): number | null {
  const t = text.replace(/\s|€|\u202f/g, '');
  const m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(t);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || '0');
}

// --- Der Brezelstand: Kundschaft aus einem Seed ---------------------------------------------------------------------------------------

export interface Ware {
  id: string;
  name: string;
  cents: number;
}

export interface StandCustomer {
  /** 1 bis 5: wie schwer die Rechnung ist. */
  level: number;
  /** Name der Kundin bzw. des Kunden, z. B. „Frau Dachs“. */
  name: string;
  wares: Ware[];
  /** Summe der Waren in Cent. */
  total: number;
  /** Bezahlter Betrag in Cent. */
  paid: number;
  /** Aufruf des Werkzeugs: `kasse(total; paid)`. */
  tool: string;
}

export const STAND_LEVELS = 5;

/** Waren des Stands mit Preisraster je Stufe (Cent-Beträge, die zur Stufe passen). */
const WARES: readonly { id: string; name: string; euro: [number, number] }[] = [
  { id: 'brezel', name: 'Mutschel', euro: [1, 2] },
  { id: 'brot', name: 'Brot', euro: [3, 5] },
  { id: 'apfel', name: 'Apfel', euro: [1, 2] },
  { id: 'broetchen', name: 'Brötchen', euro: [1, 1] },
  { id: 'kuchen', name: 'Kuchenstück', euro: [2, 4] },
  { id: 'saft', name: 'Saft', euro: [2, 3] },
  { id: 'kaese', name: 'Käsebrot', euro: [2, 4] },
];
const NAMES = ['Frau Dachs', 'Herr Igel', 'Frau Hase', 'Herr Biber', 'Frau Eule', 'Herr Fuchs', 'Frau Maus', 'Herr Bär'];
/** Geldscheine, mit denen bezahlt wird (und der Reihe nach „nächster passender“). */
const NOTES = [500, 1000, 2000, 5000];

/** Preisschritt in Cent je Stufe: ganze Euro, halbe Euro, 10 ct, 5 ct, 5 ct. */
const STEP = [100, 50, 10, 5, 5];
/** Anzahl der Waren je Stufe (von, bis). */
const COUNT: [number, number][] = [[1, 1], [2, 2], [2, 3], [3, 3], [3, 4]];

/**
 * Die Kundin bzw. der Kunde Nummer `index` (ab 1) des Stands in Runde `round`. Reine Funktion des Seeds: Stufe wächst mit der Nummer (1 bis 5,
 * danach bleibt es bei 5), Preise passen zur Stufe, bezahlt wird mit dem kleinsten Schein über der Summe (manchmal dem nächsten).
 */
export function standCustomer(index: number, round = 0): StandCustomer {
  const level = Math.max(1, Math.min(STAND_LEVELS, Math.floor(index)));
  const rng = Rng.fromSeed(`brezelstand:${round}:${index}`, 'kasse');
  const [lo, hi] = COUNT[level - 1]!;
  const n = lo + rng.int(hi - lo + 1);
  const step = STEP[level - 1]!;
  const kinds = rng.shuffle(WARES).slice(0, n);
  const wares: Ware[] = kinds.map((w) => {
    const euros = w.euro[0] + rng.int(w.euro[1] - w.euro[0] + 1);
    // Ein Betrag zwischen dem Euro-Preis und dem nächsten, im Raster der Stufe; ganze Euro bei Stufe 1.
    const extra = step >= 100 ? 0 : rng.int(100 / step) * step;
    return { id: w.id, name: w.name, cents: Math.max(step, euros * 100 + extra) };
  });
  const total = wares.reduce((sum, w) => sum + w.cents, 0);
  let note = NOTES.findIndex((v) => v > total);
  if (note < 0) note = NOTES.length - 1;
  if (level >= 3 && note < NOTES.length - 1 && rng.chance(0.4)) note += 1;
  const paid = Math.max(NOTES[note]!, total + step);
  return { level, name: NAMES[(index + round * 3 - 1 + NAMES.length * 8) % NAMES.length]!, wares, total, paid, tool: `kasse(${total}; ${paid})` };
}
