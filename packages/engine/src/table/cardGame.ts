/**
 * Baukasten für Kartenspiele (Tisch-Baukasten S4b, #967): Aus dem, was ein Spiel aus seiner Sicht
 * liest (eigene Hand, Stapel, Stich, Reihen, Kartenzahl der anderen), und den erlaubten Zügen
 * entsteht eine vollständige Tischbeschreibung.
 * - Kartenzüge: Weg über die Handkarten (in Handreihenfolge), bei Speed dazu der Zielstapel.
 * - Gibt es zu denselben Karten mehrere Züge (Wunschfarbe, Ziel, „Eins!“ rufen), folgt ein Wahlknopf
 *   mit dem Zugtext.
 * - Ist ein Kartenweg Anfang eines anderen (eine Karte oder ein Paar, Präsident), endet er mit „Ausspielen“.
 * - Ziehen: Nachziehstapel. Alle übrigen Züge (Reizen, Ansagen, Passen, Einsätze) werden Knöpfe mit dem
 *   Zugtext – das sind die „Ansagekarten“ des Plans.
 */
import type { CardFace, CardObject, Spot, TableAction, TableSpec, Zone } from './types';
import { spotKey } from './types';

export interface CardInfo {
  id: string;
  face: CardFace | null;
}

export interface CardGameInput<M> {
  seat: number | null;
  /** Zahl der Plätze. */
  count: number;
  hand: readonly CardInfo[];
  /** Offene Stapel (Ablage, bei Speed zwei); oberste Karte und Kartenzahl. */
  piles?: readonly { top: CardInfo | null; count: number }[];
  /** Nachziehstapel (Kartenzahl); fehlt, wenn es keinen gibt. */
  stock?: number;
  trick?: readonly { seat: number; card: CardInfo }[];
  /** Zuletzt eingezogener Stich (öffentlich). */
  lastTrick?: readonly { seat: number; card: CardInfo }[];
  rows?: readonly (readonly CardInfo[])[];
  /** Die anderen Plätze, die mitspielen: Kartenzahl, offen gezeigte Karten (Poker beim Aufdecken). */
  others: readonly { seat: number; count: number; open?: readonly CardInfo[] }[];
  moves: readonly M[];
  /** Handkarten eines Zugs, `null` = kein Kartenzug. */
  cardsOf: (move: M) => readonly string[] | null;
  /** Zielstapel eines Kartenzugs (Speed). */
  pileOf?: (move: M) => number | undefined;
  /** Zug „vom Stapel ziehen“? */
  isDraw?: (move: M) => boolean;
  /** Zugtext für Knöpfe und Wahl (`describeMove`). */
  label: (move: M) => string;
  hint?: string;
  /** Spielmarken (Poker): je Platz und Pot (`seat: null`). */
  chips?: readonly { seat: number | null; amount: number }[];
}

const PILES_Z = -0.04;

export function cardGameTable<M>(input: CardGameInput<M>): TableSpec {
  const { seat, moves } = input;
  const zones: Zone[] = [];
  const objects: CardObject[] = [];
  const piles = input.piles ?? [];
  piles.forEach((pile, i) => {
    const id = piles.length === 1 ? 'ablage' : `ablage-${i}`;
    zones.push({ kind: 'pile', id, at: [0.05 + (i - (piles.length - 1) / 2) * 0.09, PILES_Z], count: pile.count });
    if (pile.top) objects.push({ kind: 'card', id: `${id}-${pile.top.id}`, card: pile.top.id, spot: { zone: id, at: 0 }, face: pile.top.face });
  });
  if (input.stock !== undefined) zones.push({ kind: 'stock', id: 'stapel', at: [piles.length ? -0.1 - (piles.length - 1) * 0.045 : -0.05, PILES_Z], count: input.stock, ...(input.isDraw ? { takeLabel: 'Ziehen' } : {}) });
  if (input.trick?.length) {
    zones.push({ kind: 'trick', id: 'stich' });
    input.trick.forEach((t, i) => objects.push({ kind: 'card', id: `stich-${t.card.id}`, card: t.card.id, spot: { zone: 'stich', at: i }, face: t.card.face, from: t.seat }));
  }
  (input.rows ?? []).forEach((row, r) => {
    const id = `reihe-${r}`;
    zones.push({ kind: 'row', id, at: [-((row.length - 1) * 0.072) / 2, -0.2 + r * 0.105] });
    row.forEach((c, i) => objects.push({ kind: 'card', id: `${id}-${c.id}`, card: c.id, spot: { zone: id, at: i }, face: c.face }));
  });
  for (const c of input.chips ?? []) zones.push({ kind: 'chips', id: c.seat === null ? 'pot' : `marken-${c.seat}`, seat: c.seat, amount: c.amount });
  const handIndex = new Map<string, number>();
  if (seat !== null) {
    zones.push({ kind: 'hand', id: 'hand', owner: seat });
    input.hand.forEach((c, i) => {
      handIndex.set(c.id, i);
      objects.push({ kind: 'card', id: c.id, card: c.id, spot: { zone: 'hand', at: i }, face: c.face });
    });
  }
  for (const o of input.others) {
    if (o.seat === seat) continue;
    const id = `hand-${o.seat}`;
    const open = o.open ?? [];
    zones.push({ kind: 'seat-hand', id, seat: o.seat, count: Math.max(o.count, open.length) });
    open.forEach((c, i) => objects.push({ kind: 'card', id: `${id}-${c.id}`, card: c.id, spot: { zone: id, at: i }, face: c.face }));
  }

  // Handlungen
  const actions: TableAction[] = [];
  if (seat !== null && moves.length > 0) {
    const pileZone = (p: number) => (piles.length === 1 ? 'ablage' : `ablage-${p}`);
    // Kartenzüge nach ihrem Grundweg gruppieren.
    const groups = new Map<string, { base: Spot[]; moves: number[] }>();
    const buttonMoves: number[] = [];
    moves.forEach((m, i) => {
      const cards = input.cardsOf(m);
      if (cards && cards.length > 0 && cards.every((c) => handIndex.has(c))) {
        const at = [...cards].map((c) => handIndex.get(c)!).sort((a, b) => a - b);
        const base: Spot[] = at.map((a) => ({ zone: 'hand', at: a }));
        const pile = input.pileOf?.(m);
        if (pile !== undefined && pile < piles.length) base.push({ zone: pileZone(pile), at: 0 });
        const key = base.map(spotKey).join('>');
        const g = groups.get(key) ?? { base, moves: [] };
        g.moves.push(i);
        groups.set(key, g);
      } else if (input.isDraw?.(m) && input.stock !== undefined) actions.push({ kind: 'take', path: [{ zone: 'stapel', at: 0 }], move: i });
      else buttonMoves.push(i);
    });
    const choiceLabels: string[] = [];
    // Die Hand ist ungeordnet: Ein Kartenweg ist Anfang eines anderen, sobald seine Karten Teilmenge sind.
    // Vorsichtig und linear (auch bei sehr vielen Kombinationen): Kommt eine Karte in Wegen verschiedener
    // Länge vor, schließen alle Wege mit ihr „Ausspielen“ ab.
    const lengthsOf = new Map<number, Set<number>>();
    for (const g of groups.values()) {
      const run = g.base.filter((s) => s.zone === 'hand');
      for (const s of run) (lengthsOf.get(s.at) ?? lengthsOf.set(s.at, new Set()).get(s.at)!).add(run.length);
    }
    const isPrefix = (base: Spot[]) => base.every((s) => s.zone === 'hand') && base.some((s) => (lengthsOf.get(s.at)?.size ?? 0) > 1);
    let needsConfirm = false;
    for (const g of groups.values()) {
      if (g.moves.length > 1) {
        for (const m of g.moves) {
          choiceLabels.push(input.label(moves[m]!));
          actions.push({ kind: 'play-card', path: [...g.base, { zone: 'wahl', at: choiceLabels.length - 1 }], move: m });
        }
      } else {
        // Ist dieser Weg Anfang eines längeren (eine Karte vs. Paar), schließt „Ausspielen“ ihn ab.
        const prefix = isPrefix(g.base);
        if (prefix) needsConfirm = true;
        actions.push({ kind: 'play-card', path: prefix ? [...g.base, { zone: 'ausspielen', at: 0 }] : g.base, move: g.moves[0]! });
      }
    }
    if (choiceLabels.length) zones.push({ kind: 'buttons', id: 'wahl', buttons: choiceLabels.map((label) => ({ label })) });
    if (needsConfirm) {
      // Mehrere Karten: Auch die längeren Wege enden mit „Ausspielen“, damit man jederzeit abschließen kann.
      for (const a of actions) if (a.kind === 'play-card' && a.path[a.path.length - 1]!.zone === 'hand') a.path.push({ zone: 'ausspielen', at: 0 });
      zones.push({ kind: 'buttons', id: 'ausspielen', buttons: [{ label: 'Ausspielen' }] });
    }
    if (buttonMoves.length) {
      zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttonMoves.map((m) => ({ label: input.label(moves[m]!) })) });
      buttonMoves.forEach((m, k) => actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: k }], move: m }));
    }
  }
  return { zones, objects, actions, seating: { count: input.count, me: seat }, unordered: ['hand'], ...(input.lastTrick ? { lastTrick: input.lastTrick.map((t) => ({ seat: t.seat, card: t.card.id, face: t.card.face })) } : {}), ...(input.hint ? { hint: input.hint } : {}) };
}

/** Handkarten der üblichen Kartenzüge (`play`, `discard`, `give`, `jumpIn` mit `card`, `cardId` oder `cards`). */
export function standardCardsOf(move: unknown): string[] | null {
  const m = move as { type?: string; cardId?: string; card?: string; cards?: string[]; alsoCardId?: string };
  if (!['play', 'jumpIn', 'discard', 'give'].includes(m.type ?? '')) return null;
  if (typeof m.cardId === 'string') return typeof m.alsoCardId === 'string' ? [m.cardId, m.alsoCardId] : [m.cardId];
  if (typeof m.card === 'string') return [m.card];
  if (Array.isArray(m.cards) && m.cards.every((c) => typeof c === 'string')) return m.cards;
  return null;
}
