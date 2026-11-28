/**
 * Kartenspiele in VR (#350, #358, S4c #967): Was der Kartentisch zeigt, kommt allein aus der
 * Tischbeschreibung des Spiels (`src/tisch.ts`, Tisch-Baukasten); was man tun kann, aus deren
 * Handlungen. Hier nur die Umrechnung für Lage, Hinweis und Kartenflüge, ohne Spielregeln.
 * Ohne three.js, damit `tests/xr-karten.test.ts` sie gegen echte Partien prüfen kann.
 */
import type { GameMessage } from '@brett-und-blatt/online';
import bruecheText from '../../../../content/paare/brueche.txt';
import einmaleinsText from '../../../../content/paare/einmaleins.txt';
import englischText from '../../../../content/paare/englisch.txt';
import ganzeZahlenText from '../../../../content/paare/ganze-zahlen.txt';
import groessenText from '../../../../content/paare/groessen.txt';
import grossesEinmaleinsText from '../../../../content/paare/grosses-einmaleins.txt';
import kopfrechnenText from '../../../../content/paare/kopfrechnen.txt';
import teilbarkeitText from '../../../../content/paare/teilbarkeit.txt';
import tiereText from '../../../../content/paare/tiere.txt';
import { isCard, pairsPackFromText, type TableSpec } from '@brett-und-blatt/engine';
import { tableFor } from '../tables';

const brueche = pairsPackFromText(bruecheText, 'paare/brueche');
const einmaleins = pairsPackFromText(einmaleinsText, 'paare/einmaleins');
const englisch = pairsPackFromText(englischText, 'paare/englisch');
const ganzeZahlen = pairsPackFromText(ganzeZahlenText, 'paare/ganze-zahlen');
const groessen = pairsPackFromText(groessenText, 'paare/groessen');
const grossesEinmaleins = pairsPackFromText(grossesEinmaleinsText, 'paare/grosses-einmaleins');
const kopfrechnen = pairsPackFromText(kopfrechnenText, 'paare/kopfrechnen');
const teilbarkeit = pairsPackFromText(teilbarkeitText, 'paare/teilbarkeit');
const tiere = pairsPackFromText(tiereText, 'paare/tiere');

export const CARD_GAMES = ['mau-mau', 'uno', 'skat', 'doppelkopf', 'schafkopf', 'binokel', 'president', 'speed', 'black-peter', 'elevens', 'poker'] as const;

export function isCardGame(id: string | null | undefined): boolean {
  return (CARD_GAMES as readonly string[]).includes(id ?? '');
}

/** Wie eine Kartenseite aussieht. */
export interface Face {
  /** Großes Zeichen in der Mitte, z. B. „♥“, „7“ oder „+2“. */
  center: string;
  /** Ecke oben links, z. B. „A♥“. */
  corner: string;
  color: string;
  background: string;
}

export interface HandCard {
  id: string;
  /** Stelle in der Hand (`{ zone: 'hand', at }` der Tischbeschreibung). */
  at: number;
  face: Face;
}

/** Was der Kartentisch aus der Sicht braucht. */
export interface CardView {
  hand: HandCard[];
  /** Offene Stapel in der Tischmitte, jeweils die obere Karte (Ablage bei Mau-Mau, zwei Stapel bei Speed). */
  piles: (Face | null)[];
  /** Karten des laufenden Stichs mit dem Platz, der sie gespielt hat (Skat, Doppelkopf; bei Präsident mehrere). */
  trick: { seat: number; faces: Face[] }[];
  /** Offene Reihen in der Tischmitte (Elfer raus, Gemeinschaftskarten beim Poker). */
  rows: Face[][];
  /** Nachziehstapel: Anzahl verdeckter Karten. */
  stock: number;
  /** Handkarten der anderen Plätze: verdeckt als Anzahl, offen gezeigte Karten als Bilder. */
  others: { seat: number; count: number; open?: Face[] }[];
  /** Schwarzer Peter: Aus der verdeckten Hand dieses Platzes wird gezogen (Zug mit `index`). */
  drawFrom?: number;
  /** Hinweis neben der Ablage, z. B. die Wunschfarbe oder der Pot. */
  note?: string;
}

// ---------------------------------------------------------------------------
// Schwarzer Peter: Paare aus den Inhaltspaketen, der Peter ist eine schwarze Katze

const PAIR_SETS: Record<string, { pairs: { a: string; b: string }[] }> = {
  tiere,
  einmaleins,
  'grosses-einmaleins': grossesEinmaleins,
  kopfrechnen,
  groessen,
  teilbarkeit,
  brueche,
  'ganze-zahlen': ganzeZahlen,
  englisch,
};

export function peterFace(set: string, card: { pair: number; side: 'a' | 'b' }): Face {
  const text = card.pair < 0 ? '🐈‍⬛' : (PAIR_SETS[set]?.pairs[card.pair]?.[card.side] ?? '?');
  return { center: text, corner: '', color: '#1d1510', background: card.pair < 0 ? '#e9d7b0' : '#fbf5e6' };
}

/** Spiele, deren Sicht gewonnene Stiche offen nennt (`completedTricks` mit Gewinner, #390). */
export const TRICK_PILE_GAMES = ['skat', 'doppelkopf', 'schafkopf', 'binokel'] as const;

/** Zahl der gewonnenen Stiche je Platz; `null`, wo die Sicht keine nennt. Nur Gewinner und Zahl, nie Karten. */
export function trickCounts(game: GameMessage): number[] | null {
  if (!(TRICK_PILE_GAMES as readonly string[]).includes(game.gameId)) return null;
  const completed = (game.view as { completedTricks?: { winner?: unknown }[] }).completedTricks;
  if (!Array.isArray(completed)) return null;
  const counts = game.seats.map(() => 0);
  for (const trick of completed) {
    const winner = trick?.winner;
    if (typeof winner === 'number' && winner >= 0 && winner < counts.length) counts[winner]!++;
  }
  return counts.some((n) => n > 0) ? counts : null;
}

/**
 * Tisch-Baukasten (S4, #967): Alle Kartenspiele liefern ihre Karten selbst (`src/tisch.ts`); hier wird die
 * Tischbeschreibung in das Format des Kartentischs übersetzt (Lage und Kartenflüge).
 */
export function cardViewFromTable(spec: TableSpec): CardView {
  const cardsIn = (zone: string) => spec.objects.filter(isCard).filter((o) => o.spot.zone === zone).sort((a, b) => a.spot.at - b.spot.at);
  const hand = spec.zones.find((z) => z.kind === 'hand');
  const drawZones = new Set(spec.actions.filter((a) => a.kind === 'draw-from').map((a) => a.path[0]!.zone));
  const drawFrom = spec.zones.find((z) => z.kind === 'seat-hand' && drawZones.has(z.id));
  return {
    hand: hand ? cardsIn(hand.id).flatMap((o) => (o.face ? [{ id: o.id, at: o.spot.at, face: o.face }] : [])) : [],
    piles: spec.zones.flatMap((z) => (z.kind === 'pile' ? [cardsIn(z.id)[0]?.face ?? null] : [])),
    trick: spec.zones.flatMap((z) => {
      if (z.kind !== 'trick') return [];
      // Karten in Reihenfolge, je Platz zusammengefasst (Präsident legt mehrere auf einmal).
      const out: CardView['trick'] = [];
      for (const o of cardsIn(z.id)) {
        if (!o.face) continue;
        const last = out[out.length - 1];
        if (last && last.seat === (o.from ?? -1)) last.faces.push(o.face);
        else out.push({ seat: o.from ?? -1, faces: [o.face] });
      }
      return out;
    }),
    rows: spec.zones.flatMap((z) => {
      if (z.kind !== 'row') return [];
      const faces = cardsIn(z.id).flatMap((o) => (o.face ? [o.face] : []));
      return faces.length ? [faces] : [];
    }),
    stock: spec.zones.reduce((n, z) => n + (z.kind === 'stock' ? z.count : 0), 0),
    others: spec.zones.flatMap((z) => {
      if (z.kind !== 'seat-hand') return [];
      const open = cardsIn(z.id).flatMap((o) => (o.face ? [o.face] : []));
      return [{ seat: z.seat, count: open.length ? 0 : z.count, ...(open.length ? { open } : {}) }];
    }),
    ...(drawFrom?.kind === 'seat-hand' ? { drawFrom: drawFrom.seat } : {}),
    ...(spec.hint ? { note: spec.hint } : {}),
  };
}

/** Was der Kartentisch zeigt – allein aus der Tischbeschreibung des Spiels (`src/tisch.ts`). */
export function readCardView(game: GameMessage): CardView | null {
  const spec = tableFor(game);
  return spec ? cardViewFromTable(spec) : null;
}

// ---------------------------------------------------------------------------
// Hinweis am Fächer (#350): sagt in der Brille, was man gerade tun kann.

export interface FanHintState {
  /** Eine Karte ist gerade gegriffen. */
  held: boolean;
  /** Es gibt spielbare Handkarten. */
  playable: boolean;
  /** Mindestens eine spielbare Karte lässt sich allein spielen (sonst nur Züge mit mehreren Karten). */
  single: boolean;
  /** Schon angetippte Karten eines Mehrkartenzugs. */
  picked: number;
  /** Für eine Karte stehen Wahlknöpfe offen (Wunschfarbe u. ä.). */
  choosing: boolean;
  /** Vom Nachziehstapel darf gezogen werden. */
  canDraw: boolean;
  /** Aus der verdeckten Hand eines Nachbarn darf gezogen werden (Schwarzer Peter). */
  canDrawFromNeighbor: boolean;
}

/** Zeilen des Hinweisschilds am eigenen Fächer; leer, wenn gerade nichts zu tun ist oder Knöpfe es schon sagen. */
export function fanHint(s: FanHintState): string[] {
  if (s.held) return ['Über der Tischmitte loslassen'];
  if (s.choosing) return ['Daneben wählen, wie du', 'die Karte spielst'];
  if (s.picked > 0) return [];
  if (s.playable && s.single) {
    const lines = ['Leuchtende Karte antippen', 'oder in die Mitte legen'];
    if (s.canDraw) lines.push('Ziehen: Stapel antippen');
    return lines;
  }
  if (s.playable) return ['Leuchtende Karten nacheinander', 'antippen, dann daneben bestätigen'];
  if (s.canDrawFromNeighbor) return ['Leuchtende Karte des', 'Nachbarn antippen'];
  if (s.canDraw) return ['Keine Karte passt:', 'leuchtenden Stapel antippen'];
  return [];
}

// ---------------------------------------------------------------------------
// Kartenflug (#366): Aus zwei aufeinanderfolgenden Sichten ergibt sich, woher eine neue Karte kam.

/** Wo eine Karte losfliegt. */
export type Origin = { kind: 'hand'; index: number; count: number } | { kind: 'seat'; seat: number } | { kind: 'stock' };

export interface Flights {
  /** Neue Runde: Die Karten kommen alle vom Stapel. */
  deal: boolean;
  /** Je Ablage: Herkunft der neuen oberen Karte (null: unverändert oder unbekannt). */
  piles: (Origin | null)[];
  /** Je Reihe und Karte. */
  rows: (Origin | null)[][];
  /** Parallel zu `view.trick`. */
  trick: (Origin | null)[];
  /** Neue Karten der eigenen Hand nach Karten-ID. */
  handDraws: Record<string, Origin>;
  /** Je Platz: Zahl der neu in die Hand gekommenen (äußersten) Karten. */
  otherDraws: Record<number, number>;
}

export const NO_FLIGHTS: Flights = { deal: false, piles: [], rows: [], trick: [], handDraws: {}, otherDraws: {} };

const faceKey = (face: Face | null | undefined): string => (face ? `${face.corner}|${face.center}|${face.color}` : '');

/**
 * Vergleicht die vorige mit der neuen Sicht. `deal`: Neue Runde, alles kommt vom Stapel.
 * Wer eine Karte gespielt hat, ergibt sich daraus, wessen Hand kleiner wurde; bei mehreren
 * gleichzeitig (Speed) bleibt die Herkunft unbekannt und die Karte erscheint ohne Flug.
 */
export function diffFlights(prev: CardView | null, next: CardView, opts: { mySeat: number | null; deal: boolean }): Flights {
  if (opts.deal) {
    return {
      ...NO_FLIGHTS,
      deal: true,
      handDraws: Object.fromEntries(next.hand.map((c) => [c.id, { kind: 'stock' } as Origin])),
      otherDraws: Object.fromEntries(next.others.map((o) => [o.seat, o.count])),
    };
  }
  if (!prev) return NO_FLIGHTS;

  const nextIds = new Set(next.hand.map((c) => c.id));
  const prevIds = new Set(prev.hand.map((c) => c.id));
  const missing = prev.hand.map((c, index) => ({ id: c.id, index })).filter((x) => !nextIds.has(x.id));
  const movers: Origin[] = [];
  if (missing.length > 0) movers.push({ kind: 'hand', index: missing[0]!.index, count: prev.hand.length });
  for (const o of next.others) {
    const before = prev.others.find((p) => p.seat === o.seat);
    if (before && o.count < before.count) movers.push({ kind: 'seat', seat: o.seat });
  }
  const mover = movers.length === 1 ? movers[0]! : null;

  const piles = next.piles.map((face, k) => (face && faceKey(face) !== faceKey(prev.piles[k]) ? mover : null));
  const rows = next.rows.map((row, r) => {
    const before = new Set((prev.rows[r] ?? []).map(faceKey));
    return row.map((face) => (before.has(faceKey(face)) ? null : mover));
  });
  const trick = next.trick.map((t) => {
    const sameBefore = prev.trick.some((p) => p.seat === t.seat && p.faces.map(faceKey).join() === t.faces.map(faceKey).join());
    if (sameBefore) return null;
    if (t.seat === opts.mySeat) return mover?.kind === 'hand' ? mover : ({ kind: 'seat', seat: t.seat } as Origin);
    return { kind: 'seat', seat: t.seat } as Origin;
  });
  const handDraws: Record<string, Origin> = {};
  for (const c of next.hand) if (!prevIds.has(c.id)) handDraws[c.id] = { kind: 'stock' };
  const otherDraws: Record<number, number> = {};
  for (const o of next.others) {
    const before = prev.others.find((p) => p.seat === o.seat);
    if (before && o.count > before.count) otherDraws[o.seat] = o.count - before.count;
  }
  return { deal: false, piles, rows, trick, handDraws, otherDraws };
}
