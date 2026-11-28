/**
 * Auswahl über Wege (Tisch-Baukasten S1, #964): Aus allen Handlungen und den bisher gewählten
 * Stellen ergibt sich, welche Stellen als Nächstes leuchten und ob schon ein Zug feststeht.
 * Antippen (Stelle für Stelle) und Greifen (Herkunft greifen, über dem Ziel loslassen) laufen
 * beide hierüber; die Darstellung braucht keine Regeln.
 */
import { sameSpot, spotKey, type Spot, type TableAction } from './types';

/** Handlungen, deren Weg mit `prefix` beginnt. */
export function actionsFrom(actions: readonly TableAction[], prefix: readonly Spot[]): TableAction[] {
  return actions.filter((a) => a.path.length >= prefix.length && prefix.every((s, i) => sameSpot(s, a.path[i]!)));
}

/** Stellen, die nach `prefix` als Nächstes wählbar sind (ohne Doppelte, in der Reihenfolge der Handlungen). */
export function nextSpots(actions: readonly TableAction[], prefix: readonly Spot[]): Spot[] {
  const seen = new Map<string, Spot>();
  for (const a of actionsFrom(actions, prefix)) {
    const next = a.path[prefix.length];
    if (next && !seen.has(spotKey(next))) seen.set(spotKey(next), next);
  }
  return [...seen.values()];
}

/** Die Handlung, deren Weg genau `path` ist, sonst `null`. */
export function actionAt(actions: readonly TableAction[], path: readonly Spot[]): TableAction | null {
  return actions.find((a) => a.path.length === path.length && path.every((s, i) => sameSpot(s, a.path[i]!))) ?? null;
}

/** Ergebnis eines Auswahlschritts. */
export type SelectResult = { kind: 'move'; action: TableAction } | { kind: 'more'; path: Spot[] } | { kind: 'reset' };

/** Anfänge aus Vorräten (Schale, Steinreihe): Sie dürfen beim Antippen übersprungen werden. */
function supplyStarts(actions: readonly TableAction[], supplies: ReadonlySet<string>): Spot[] {
  return nextSpots(actions, []).filter((s) => supplies.has(s.zone));
}

/**
 * Wählt `spot` nach `path`: steht damit ein Zug fest, kommt er zurück; geht es weiter, der neue Weg;
 * passt die Stelle nicht, wird neu begonnen (und ist sie selbst ein Anfang, beginnt sie den Weg).
 * `supplies` sind die Zonen-Kennungen der Vorräte: Wer ohne Auswahl ein Ziel antippt, nimmt
 * stillschweigend den Stein aus dem eigenen Vorrat (wie bisher: leeres Feld antippen = setzen).
 */
export function select(actions: readonly TableAction[], path: readonly Spot[], spot: Spot, supplies: ReadonlySet<string> = new Set()): SelectResult {
  const next = [...path, spot];
  const done = actionAt(actions, next);
  if (done) return { kind: 'move', action: done };
  if (actionsFrom(actions, next).length > 0) return { kind: 'more', path: next };
  // Andere Herkunft angetippt: neu anfangen.
  if (path.length > 0) return select(actions, [], spot, supplies);
  // Ziel ohne Herkunft: aus genau einem Vorrat nehmen.
  const fits = supplyStarts(actions, supplies)
    .map((start) => select(actions, [start], spot))
    .filter((r) => r.kind !== 'reset' && !(r.kind === 'more' && !supplies.has(r.path[0]!.zone)));
  if (fits.length === 1) return fits[0]!;
  return { kind: 'reset' };
}

/**
 * Was gerade leuchtet: die nächsten Stellen nach `path`; ohne Auswahl zusätzlich alle Ziele, die
 * man direkt aus einem Vorrat erreicht.
 */
export function highlighted(actions: readonly TableAction[], path: readonly Spot[], supplies: ReadonlySet<string> = new Set()): Spot[] {
  const own = nextSpots(actions, path);
  if (path.length > 0) return own;
  const seen = new Map(own.filter((s) => !supplies.has(s.zone)).map((s) => [spotKey(s), s]));
  for (const start of supplyStarts(actions, supplies)) for (const s of nextSpots(actions, [start])) seen.set(spotKey(s), s);
  return [...seen.values()];
}

/**
 * Greifen und Ablegen: von `from` (erster Schritt) nach `to`. Ergibt einen Zug oder einen Weg,
 * auf dem es weitergeht (z. B. „welchen Stein schlagen?“), sonst `null` (Loslassen im Leeren).
 */
export function drop(actions: readonly TableAction[], from: Spot, to: Spot): SelectResult | null {
  const first = select(actions, [], from);
  if (first.kind !== 'more') return null;
  const second = select(actions, first.path, to);
  return second.kind === 'reset' || (second.kind === 'more' && !sameSpot(second.path[0]!, from)) ? null : second;
}

/** Ziele, auf die man das von `from` Gegriffene ablegen kann. */
export function dropTargets(actions: readonly TableAction[], from: Spot): Spot[] {
  return nextSpots(actions, [from]);
}
