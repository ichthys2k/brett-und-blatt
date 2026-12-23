/**
 * Bewegungsplan für Karten (Etappe 1 „Übergänge“): Aus zwei aufeinanderfolgenden Tischbeschreibungen und den
 * Ereignissen des Zugs entsteht eine Liste von Flügen „von wo nach wo, wann, wie lange“. Reine Rechnung ohne
 * three.js und DOM, damit 2D, 3D und VR denselben Plan zeichnen können.
 *
 * Verdecktes bleibt verdeckt: Gelesen wird nur, was schon in den beiden Tischbeschreibungen steht (also in der
 * eigenen Sicht). Eine verdeckte Karte hat keine Kennung; ihr Weg ergibt sich nur aus den Kartenzahlen.
 */
import type { GameEvent } from '../types';
import type { CardFace, CardObject, Spot, TableSpec, Zone } from './types';

export type FlightKind = 'deal' | 'draw' | 'play' | 'collect' | 'move' | 'shuffle' | 'hold';

export interface CardFlight {
  /** Eindeutig je Plan. */
  id: string;
  kind: FlightKind;
  /** Start in der vorherigen Beschreibung. */
  from: Spot;
  /** Ziel in der neuen Beschreibung (bei `collect` ein Platz, an dem die Karte danach verschwindet). */
  to: Spot;
  face: CardFace | null;
  /** Kennung der offenen Karte (`CardObject.card`). */
  card?: string;
  /** Die Karte am Ziel bleibt verborgen, bis der Flug dort gelandet ist. */
  arrives: boolean;
  delayMs: number;
  durationMs: number;
  /** So lange bleibt die Karte nach der Landung liegen (letzte Karte eines Stichs). */
  restMs?: number;
  /** Vor dem Start unsichtbar (die Karte liegt dort noch gar nicht). */
  hiddenBefore?: boolean;
  /** Platz, vor dem die Karte im Stich liegt. */
  seat?: number;
}

export const FLIGHT_MS = 380;
export const DEAL_STAGGER_MS = 70;
/** So lange liegt ein voller Stich noch sichtbar, bevor er eingezogen wird. */
export const COLLECT_WAIT_MS = 700;
/** Mehr gleichzeitige Flüge zeigt niemand sinnvoll (neu gegeben: 32 und mehr Karten). */
export const MAX_FLIGHTS = 48;

const isCard = (o: unknown): o is CardObject => (o as CardObject).kind === 'card';
const cards = (spec: TableSpec) => spec.objects.filter(isCard);

/** Kartenzahl jeder Zone, die eine Zahl hat (Stapel, Ablage, Hände). */
function counts(spec: TableSpec): Map<string, number> {
  const result = new Map<string, number>();
  for (const z of spec.zones) {
    if (z.kind === 'pile' || z.kind === 'stock' || z.kind === 'seat-hand') result.set(z.id, z.count);
    else if (z.kind === 'hand' || z.kind === 'trick' || z.kind === 'row') result.set(z.id, cards(spec).filter((o) => o.spot.zone === z.id).length);
  }
  return result;
}

/** Zone der Hand eines Platzes: die eigene Fächerhand oder die verdeckte Hand gegenüber. */
function handOfSeat(spec: TableSpec, seat: number): Zone | undefined {
  return spec.zones.find((z) => (z.kind === 'hand' && z.owner === seat) || (z.kind === 'seat-hand' && z.seat === seat));
}

const zoneOfKind = (spec: TableSpec, kind: Zone['kind']) => spec.zones.find((z) => z.kind === kind);

function eventSeat(events: readonly GameEvent[], type: string, key: string): number | undefined {
  const value = events.find((e) => e.type === type)?.[key];
  return typeof value === 'number' ? value : undefined;
}

export function planCardMotion(prev: TableSpec, next: TableSpec, events: readonly GameEvent[] = []): CardFlight[] {
  // Anderer Platz am Gerät (Hot-Seat, Weitergeben): kein Weg, nur eine andere Sicht.
  if ((prev.seating?.me ?? null) !== (next.seating?.me ?? null)) return [];
  const before = counts(prev);
  const after = counts(next);
  const kindOf = new Map([...prev.zones, ...next.zones].map((z) => [z.id, z.kind]));
  /** So viele Karten hat die Zone abgegeben und noch keinem Flug zugeordnet. */
  const spare = new Map<string, number>();
  const gain = new Map<string, number>();
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const d = (after.get(id) ?? 0) - (before.get(id) ?? 0);
    if (d < 0) spare.set(id, -d);
    else if (d > 0) gain.set(id, d);
  }
  const takeFrom = (id: string) => {
    const n = spare.get(id) ?? 0;
    if (n > 0) spare.set(id, n - 1);
    return n > 0;
  };
  const arriveAt = (id: string) => {
    const n = gain.get(id) ?? 0;
    if (n > 0) gain.set(id, n - 1);
  };

  const prevByCard = new Map(cards(prev).flatMap((o) => (o.card ? [[o.card, o] as const] : [])));
  const nextByCard = new Map(cards(next).flatMap((o) => (o.card ? [[o.card, o] as const] : [])));
  const stock = zoneOfKind(prev, 'stock') ?? zoneOfKind(next, 'stock');
  const flights: CardFlight[] = [];
  const add = (f: Omit<CardFlight, 'id' | 'delayMs' | 'durationMs'> & { delayMs?: number; durationMs?: number }) =>
    flights.push({ delayMs: 0, durationMs: FLIGHT_MS, ...f, id: `${flights.length}-${f.card ?? f.from.zone}-${f.to.zone}-${f.to.at}` });

  // 1. Voller Stich wird eingezogen: Der Sieger steht im Ereignis; ohne ihn verschwindet der Stich still.
  const winner = eventSeat(events, 'trickTaken', 'winner');
  const gone = cards(prev).filter((o) => kindOf.get(o.spot.zone) === 'trick' && !(o.card && nextByCard.has(o.card)));
  let collectWait = 0;
  if (winner !== undefined) {
    const target = handOfSeat(next, winner);
    if (target) {
      // Die letzte Karte des Stichs war in der alten Beschreibung noch nicht da: erst ausspielen, dann einziehen.
      const last = events.find((e) => e.type === 'cardPlayed');
      const shown = next.lastTrick?.find((t) => !gone.some((o) => o.card === t.card));
      const lastSeat = shown?.seat ?? (typeof last?.seat === 'number' ? last.seat : typeof last?.player === 'number' ? last.player : undefined);
      const trick = zoneOfKind(prev, 'trick') ?? zoneOfKind(next, 'trick');
      const lastId = shown?.card ?? (typeof last?.card === 'string' ? last.card : undefined);
      if (trick && lastSeat !== undefined && lastId && !gone.some((o) => o.card === lastId)) {
        const source = handOfSeat(prev, lastSeat);
        const old = prevByCard.get(lastId);
        if (source) {
          const at = { zone: trick.id, at: gone.length };
          const face = old?.face ?? shown?.face ?? null;
          add({ kind: 'play', from: old?.spot ?? { zone: source.id, at: 0 }, to: at, face, card: lastId, arrives: false, restMs: COLLECT_WAIT_MS, seat: lastSeat });
          add({ kind: 'collect', from: at, to: { zone: target.id, at: 0 }, face, card: lastId, arrives: false, delayMs: FLIGHT_MS + COLLECT_WAIT_MS, hiddenBefore: true, seat: lastSeat });
          takeFrom(source.id);
          collectWait = FLIGHT_MS;
        }
      }
      gone.forEach((o) => add({ kind: 'collect', from: o.spot, to: { zone: target.id, at: 0 }, face: o.face, ...(o.card ? { card: o.card } : {}), ...(o.from === undefined ? {} : { seat: o.from }), arrives: false, delayMs: collectWait + COLLECT_WAIT_MS }));
    }
  }

  // 2. Offene Karten, die die Zone gewechselt haben oder neu sichtbar sind.
  const actor = eventSeat(events, 'cardPlayed', 'seat') ?? eventSeat(events, 'cardPlayed', 'player');
  // Zuerst die gewanderten: Sie belegen ihre Herkunft, bevor neu sichtbare Karten eine Quelle suchen.
  const moved = cards(next).sort((a, b) => Number(!prevByCard.has(a.card ?? '')) - Number(!prevByCard.has(b.card ?? '')));
  for (const o of moved) {
    if (!o.card) continue;
    const old = prevByCard.get(o.card);
    const targetKind = kindOf.get(o.spot.zone);
    if (old) {
      if (old.spot.zone === o.spot.zone) continue;
      add({ kind: targetKind === 'hand' ? 'draw' : 'play', from: old.spot, to: o.spot, face: o.face, card: o.card, arrives: true });
      takeFrom(old.spot.zone);
      arriveAt(o.spot.zone);
      continue;
    }
    // Neu sichtbar: Woher kam sie? Eine eigene Handkarte vom Stapel, eine ausgespielte aus einer fremden Hand.
    let source: string | undefined;
    if (targetKind === 'hand') {
      source = stock && (spare.get(stock.id) ?? 0) > 0 ? stock.id : [...spare].find(([id, n]) => n > 0 && id !== o.spot.zone)?.[0];
      source ??= stock?.id;
    } else if (targetKind === 'trick' || targetKind === 'pile' || targetKind === 'row') {
      const seat = o.from ?? actor;
      const own = seat === undefined ? undefined : handOfSeat(prev, seat);
      // Ablage: Die abgebende Hand ist die, deren Zahl gesunken ist.
      source = own?.id ?? [...spare].find(([id, n]) => n > 0 && (kindOf.get(id) === 'seat-hand' || kindOf.get(id) === 'hand'))?.[0] ?? (targetKind !== 'trick' ? [...spare].find(([id, n]) => n > 0 && kindOf.get(id) === 'stock')?.[0] : undefined);
    }
    if (!source) continue;
    const at = kindOf.get(source) === 'seat-hand' ? Math.max(0, (before.get(source) ?? 1) - 1) : 0;
    add({ kind: targetKind === 'hand' ? 'draw' : 'play', from: { zone: source, at }, to: o.spot, face: o.face, card: o.card, arrives: true });
    takeFrom(source);
    arriveAt(o.spot.zone);
  }

  // 3. Verdeckte Karten: Fremde Hände wachsen aus dem Stapel (oder der Tischmitte).
  for (const z of next.zones) {
    if (z.kind !== 'seat-hand') continue;
    const more = gain.get(z.id) ?? 0;
    for (let i = 0; i < more; i++) {
      const source = stock && (spare.get(stock.id) ?? 0) > 0 ? stock.id : ([...spare].find(([, n]) => n > 0)?.[0] ?? stock?.id);
      if (!source) break;
      takeFrom(source);
      add({ kind: 'draw', from: { zone: source, at: 0 }, to: { zone: z.id, at: z.count - more + i }, face: null, arrives: true });
    }
  }

  // 4. Ablage neu gemischt: Der Nachziehstapel ist gewachsen, die Ablage geschrumpft.
  const stockGrew = stock ? (after.get(stock.id) ?? 0) - (before.get(stock.id) ?? 0) : 0;
  const pile = zoneOfKind(prev, 'pile');
  if (stock && pile && stockGrew > 0 && (spare.get(pile.id) ?? 0) > 0) {
    for (let i = 0; i < Math.min(6, stockGrew); i++) add({ kind: 'shuffle', from: { zone: pile.id, at: 0 }, to: { zone: stock.id, at: 0 }, face: null, arrives: false, delayMs: i * DEAL_STAGGER_MS });
  }

  // Viele neue Karten auf einmal = geben: nacheinander, reihum durch die Zonen.
  const incoming = flights.filter((f) => f.arrives);
  const dealing = incoming.length > 6;
  const perZone = new Map<string, number>();
  const zoneOrder = next.zones.map((z) => z.id);
  if (dealing) {
    const rounds = incoming.map((f) => {
      const round = perZone.get(f.to.zone) ?? 0;
      perZone.set(f.to.zone, round + 1);
      return { f, key: round * zoneOrder.length + zoneOrder.indexOf(f.to.zone) };
    });
    rounds.sort((a, b) => a.key - b.key).forEach(({ f }, i) => {
      f.kind = 'deal';
      f.delayMs = i * DEAL_STAGGER_MS;
    });
  } else {
    incoming.forEach((f, i) => {
      f.delayMs = i * DEAL_STAGGER_MS * 2;
    });
  }

  // Unter einer anfliegenden Ablagekarte bleibt die bisherige liegen, bis die neue da ist.
  for (const f of flights.filter((x) => x.arrives && kindOf.get(x.to.zone) === 'pile')) {
    const top = cards(prev).find((o) => o.spot.zone === f.to.zone);
    if (top && top.card !== f.card) add({ kind: 'hold', from: top.spot, to: top.spot, face: top.face, arrives: false, durationMs: f.delayMs + f.durationMs });
  }
  return flights.slice(0, MAX_FLIGHTS);
}
