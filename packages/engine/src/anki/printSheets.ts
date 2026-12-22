import { Rng } from '../random';
import { deriveItems, fieldText, withTextImage, type LearnItem, type LearnItemOf } from './learnItems';

/*
 * Druckvorlagen aus Lernstoff (#1173, H8a): Bingo-Bögen, Domino-Steine, Fragekarten und Quartett.
 * Reine Funktionen ohne Oberfläche; die Druckansicht liegt in `apps/web/src/console/learn/PrintSheets.tsx`.
 * Alles wird aus den Lernarten abgeleitet (Paare, Auswahlfragen, Steckbriefe), nichts davon ist geheim:
 * Die Vorlagen sind ja zum Ausdrucken da.
 */

/** Kürzt auf die Zeichen, die auf einem Zettel lesbar bleiben. */
const clean = (text: string): string => fieldText(text).replace(/\s+/g, ' ').trim();

export interface BingoCall {
  /** Was die Spielleitung vorliest (A-Seite des Paares). */
  call: string;
  /** Was auf den Bögen steht (B-Seite). */
  answer: string;
}

export interface BingoSheets {
  size: number;
  /** Je Bogen `size × size` Felder (Zeile für Zeile), jedes mit Text der Antwortseite. */
  cards: string[][][];
  /** Alle vorkommenden Aufrufe, in Spielreihenfolge gemischt. */
  calls: BingoCall[];
}

/** Anzahl Paare, die ein Bogen der Größe `size` mindestens braucht. */
export const bingoNeeds = (size: number): number => size * size;

/**
 * Bingo-Bögen: Die Spielleitung liest A vor, wer B auf dem Bogen hat, streicht es.
 * Jeder Bogen zieht `size²` verschiedene Paare; mehr Paare als Felder machen die Bögen verschieden.
 * `null`, wenn der Stoff zu wenige Paare hat.
 */
export function bingoSheets(items: readonly LearnItem[], options: { size?: number; cards?: number; seed?: string } = {}): BingoSheets | null {
  const size = Math.min(5, Math.max(3, Math.floor(options.size ?? 4)));
  const count = Math.min(40, Math.max(1, Math.floor(options.cards ?? 6)));
  const rng = Rng.fromSeed(options.seed ?? 'bingo', 'druck');
  const pairs = uniquePairs(deriveItems(items, 'pair', rng));
  if (pairs.length < bingoNeeds(size)) return null;
  const cards: string[][][] = [];
  for (let i = 0; i < count; i++) {
    const picked = rng.shuffle(pairs).slice(0, bingoNeeds(size));
    cards.push(Array.from({ length: size }, (_, row) => picked.slice(row * size, (row + 1) * size).map((p) => p.b)));
  }
  const used = new Set(cards.flat(2));
  return { size, cards, calls: rng.shuffle(pairs.filter((p) => used.has(p.b))).map((p) => ({ call: p.a, answer: p.b })) };
}

export interface DominoStone {
  /** Linke Hälfte: Antwort (B) zur Frage des Vorgängers, beim ersten Stein „START“. */
  left: string;
  /** Rechte Hälfte: Frage (A), zu der der Nachfolger die Antwort trägt, beim letzten Stein „ZIEL“. */
  right: string;
  start: boolean;
  end: boolean;
}

export interface DominoSet {
  stones: DominoStone[];
}

/**
 * Lern-Domino: Eine Kette aus `n + 1` Steinen für `n` Paare. Der Startstein trägt links „START“ und rechts die Frage A₀; der folgende Stein links die
 * Antwort B₀ und rechts die Frage A₁ usw.; der letzte trägt links Bₙ₋₁ und rechts „ZIEL“. Angelegt wird, was zusammengehört. Das Ergebnis ist gemischt.
 * `null` bei weniger als drei Paaren.
 */
export function dominoStones(items: readonly LearnItem[], options: { max?: number; seed?: string } = {}): DominoSet | null {
  const rng = Rng.fromSeed(options.seed ?? 'domino', 'druck');
  const pairs = rng.shuffle(uniquePairs(deriveItems(items, 'pair', rng))).slice(0, Math.min(40, Math.max(3, options.max ?? 20)));
  if (pairs.length < 3) return null;
  const chain: DominoStone[] = [{ left: 'START', right: pairs[0]!.a, start: true, end: false }];
  for (let i = 0; i < pairs.length; i++) {
    const next = pairs[i + 1];
    chain.push({ left: pairs[i]!.b, right: next ? next.a : 'ZIEL', start: false, end: !next });
  }
  return { stones: rng.shuffle(chain) };
}

export interface PrintCard {
  title: string;
  /** Zeilen unter dem Titel (Antwortmöglichkeiten bzw. Werte). */
  lines: string[];
  /** Rückseite oder Lösung (auf Fragekarten klein am unteren Rand). */
  answer?: string;
  /** Satz, Gruppe oder Kategorie (Quartett: „1 von 4“ usw. steht in `tag`). */
  tag?: string;
}

/** Fragekarten aus Auswahlfragen: Frage, vier Antworten (gemischt), Lösung klein darunter. `null`, wenn es keine gibt. */
export function questionCards(items: readonly LearnItem[], options: { max?: number; seed?: string } = {}): PrintCard[] | null {
  const rng = Rng.fromSeed(options.seed ?? 'fragen', 'druck');
  const choices = deriveItems(items.map(withTextImage), 'choice', rng) as LearnItemOf<'choice'>[];
  if (choices.length === 0) return null;
  const letters = 'ABCDEF';
  const cards = rng.shuffle(choices).slice(0, Math.min(120, Math.max(1, options.max ?? 60))).map((q) => {
    const answers = rng.shuffle([q.correct, ...q.wrong]).map(clean);
    const right = clean(q.correct);
    return { title: clean(q.question), lines: answers.map((a, i) => `${letters[i]}  ${a}`), answer: `Lösung: ${letters[answers.indexOf(right)] ?? '?'}`, tag: q.deck ? clean(q.deck) : undefined } satisfies PrintCard;
  });
  return cards;
}

/** Quartett: Steckbriefe gruppiert, je vier Karten eines Satzes; unvollständige Sätze (weniger als vier) fallen weg. */
export function quartettCards(items: readonly LearnItem[]): { sets: { name: string; cards: PrintCard[] }[]; left: number } | null {
  const profiles = items.filter((i): i is LearnItemOf<'profile'> => i.kind === 'profile');
  if (profiles.length === 0) return null;
  const groups = new Map<string, LearnItemOf<'profile'>[]>();
  for (const p of profiles) groups.set(clean(p.group ?? 'Sammlung'), [...(groups.get(clean(p.group ?? 'Sammlung')) ?? []), p]);
  const sets: { name: string; cards: PrintCard[] }[] = [];
  let left = 0;
  for (const [group, list] of groups) {
    const full = Math.floor(list.length / 4);
    left += list.length - full * 4;
    for (let s = 0; s < full; s++) {
      const part = list.slice(s * 4, s * 4 + 4);
      const name = full > 1 ? `${group} ${s + 1}` : group;
      sets.push({ name, cards: part.map((p, i) => ({ title: clean(p.name), tag: `${name} · ${i + 1}`, lines: p.values.map((v) => `${clean(v.label)}: ${v.value}${v.unit ? ` ${clean(v.unit)}` : ''}`) })) });
    }
  }
  return sets.length > 0 ? { sets, left } : null;
}

/** Paare ohne leere Seiten und ohne doppelte Antwortseite (sonst wäre Bingo mehrdeutig). */
function uniquePairs(pairs: readonly LearnItemOf<'pair'>[]): { a: string; b: string }[] {
  const seenA = new Set<string>();
  const seenB = new Set<string>();
  const out: { a: string; b: string }[] = [];
  for (const p of pairs) {
    const a = clean(p.a);
    const b = clean(p.b);
    if (!a || !b || seenA.has(a.toLowerCase()) || seenB.has(b.toLowerCase())) continue;
    seenA.add(a.toLowerCase());
    seenB.add(b.toLowerCase());
    out.push({ a, b });
  }
  return out;
}
