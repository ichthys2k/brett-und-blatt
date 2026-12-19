/**
 * Auswahl über Wege (Tisch-Baukasten S1, #964): Aus allen Handlungen und den bisher gewählten
 * Stellen ergibt sich, welche Stellen als Nächstes leuchten und ob schon ein Zug feststeht.
 * Antippen (Stelle für Stelle) und Greifen (Herkunft greifen, über dem Ziel loslassen) laufen
 * beide hierüber; die Darstellung braucht keine Regeln.
 *
 * Ungeordnete Zonen (S4c, #967, `TableSpec.unordered`, etwa die eigene Hand): Beginnt ein Weg mit
 * mehreren Stellen derselben ungeordneten Zone, zählt nur die Menge, nicht die Reihenfolge. Der Weg
 * wird dazu stets aufsteigend sortiert gehalten; erneutes Antippen einer gewählten Karte nimmt sie
 * wieder heraus.
 */
import { sameSpot, spotKey, type Spot, type TableAction, type TableSpec } from './types';

const NONE: ReadonlySet<string> = new Set();

/** Länge des ungeordneten Anfangs: Stellen derselben ungeordneten Zone ganz vorn im Weg. */
function leadOf(path: readonly Spot[], unordered: ReadonlySet<string>): number {
  const zone = path[0]?.zone;
  if (zone === undefined || !unordered.has(zone)) return 0;
  let n = 0;
  while (n < path.length && path[n]!.zone === zone) n++;
  return n;
}

/** Ist `prefix` Anfang des Wegs (ungeordneter Anfang als Teilmenge)? Beide Anfänge sind aufsteigend sortiert. */
function startsWith(path: readonly Spot[], prefix: readonly Spot[], unordered: ReadonlySet<string>): boolean {
  if (path.length < prefix.length) return false;
  const lp = leadOf(prefix, unordered);
  if (lp === 0) {
    for (let i = 0; i < prefix.length; i++) if (!sameSpot(prefix[i]!, path[i]!)) return false;
    return true;
  }
  const zone = prefix[0]!.zone;
  if (path[0]!.zone !== zone) return false;
  const la = leadOf(path, unordered);
  if (lp > la || (prefix.length > lp && lp !== la)) return false;
  // Teilmenge zweier aufsteigender Folgen: gemeinsam durchlaufen.
  let j = 0;
  for (let i = 0; i < lp; i++) {
    const at = prefix[i]!.at;
    while (j < la && path[j]!.at < at) j++;
    if (j >= la || path[j]!.at !== at) return false;
    j++;
  }
  for (let i = lp; i < prefix.length; i++) if (!sameSpot(prefix[i]!, path[i]!)) return false;
  return true;
}

const sorted = (spots: readonly Spot[]): Spot[] => [...spots].sort((a, b) => a.at - b.at);

/** Zonen-Mengen einer Tischbeschreibung für die Auswahl: Vorräte und ungeordnete Zonen. */
export function selectionSets(spec: TableSpec): { supplies: ReadonlySet<string>; unordered: ReadonlySet<string> } {
  return { supplies: new Set(spec.zones.filter((z) => z.kind === 'supply').map((z) => z.id)), unordered: new Set(spec.unordered ?? []) };
}

/** Handlungen, deren Weg mit `prefix` beginnt. */
export function actionsFrom(actions: readonly TableAction[], prefix: readonly Spot[], unordered: ReadonlySet<string> = NONE): TableAction[] {
  return actions.filter((a) => startsWith(a.path, prefix, unordered));
}

/** Stellen, die nach `prefix` als Nächstes wählbar sind (ohne Doppelte, in der Reihenfolge der Handlungen). */
export function nextSpots(actions: readonly TableAction[], prefix: readonly Spot[], unordered: ReadonlySet<string> = NONE): Spot[] {
  const seen = new Map<string, Spot>();
  const add = (s: Spot | undefined) => {
    if (s && !seen.has(spotKey(s))) seen.set(spotKey(s), s);
  };
  const lp = leadOf(prefix, unordered);
  for (const a of actionsFrom(actions, prefix, unordered)) {
    if (lp > 0 && prefix.length === lp) {
      // Noch im ungeordneten Anfang: alle übrigen Stellen davon, und ist er vollständig, der nächste Schritt.
      const la = leadOf(a.path, unordered);
      for (const s of a.path.slice(0, la)) if (!prefix.some((p) => sameSpot(p, s))) add(s);
      if (la === lp) add(a.path[la]);
    } else add(a.path[prefix.length]);
  }
  return [...seen.values()];
}

/** Die Handlung, deren Weg genau `path` ist, sonst `null`. */
export function actionAt(actions: readonly TableAction[], path: readonly Spot[], unordered: ReadonlySet<string> = NONE): TableAction | null {
  return actions.find((a) => a.path.length === path.length && startsWith(a.path, path, unordered) && leadOf(a.path, unordered) === leadOf(path, unordered)) ?? null;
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
 * In einer ungeordneten Zone (`unordered`) zählt die Reihenfolge des Anfangs nicht.
 */
export function select(actions: readonly TableAction[], path: readonly Spot[], spot: Spot, supplies: ReadonlySet<string> = NONE, unordered: ReadonlySet<string> = NONE): SelectResult {
  // Ungeordneter Anfang: einsortieren bzw. eine schon gewählte Stelle wieder herausnehmen.
  if (unordered.has(spot.zone) && leadOf(path, unordered) === path.length && (path.length === 0 || path[0]!.zone === spot.zone)) {
    const chosen = path.some((p) => sameSpot(p, spot));
    const next = chosen ? path.filter((p) => !sameSpot(p, spot)) : sorted([...path, spot]);
    if (next.length === 0) return { kind: 'reset' };
    const done = actionAt(actions, next, unordered);
    if (done) return { kind: 'move', action: done };
    if (actionsFrom(actions, next, unordered).length > 0) return { kind: 'more', path: next };
    if (path.length > 0 && !chosen) return select(actions, [], spot, supplies, unordered);
    return { kind: 'reset' };
  }
  const next = [...path, spot];
  const done = actionAt(actions, next, unordered);
  if (done) return { kind: 'move', action: done };
  if (actionsFrom(actions, next, unordered).length > 0) return { kind: 'more', path: next };
  // Andere Herkunft angetippt: neu anfangen.
  if (path.length > 0) return select(actions, [], spot, supplies, unordered);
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
export function highlighted(actions: readonly TableAction[], path: readonly Spot[], supplies: ReadonlySet<string> = NONE, unordered: ReadonlySet<string> = NONE): Spot[] {
  const own = nextSpots(actions, path, unordered);
  if (path.length > 0) return own;
  const seen = new Map(own.filter((s) => !supplies.has(s.zone)).map((s) => [spotKey(s), s]));
  for (const start of supplyStarts(actions, supplies)) for (const s of nextSpots(actions, [start])) seen.set(spotKey(s), s);
  return [...seen.values()];
}

/**
 * Greifen und Ablegen: von `from` (erster Schritt) nach `to`. Ergibt einen Zug oder einen Weg,
 * auf dem es weitergeht (z. B. „welchen Stein schlagen?“), sonst `null` (Loslassen im Leeren).
 */
export function drop(actions: readonly TableAction[], from: Spot, to: Spot, unordered: ReadonlySet<string> = NONE): SelectResult | null {
  const first = select(actions, [], from, NONE, unordered);
  if (first.kind !== 'more') return null;
  const second = select(actions, first.path, to, NONE, unordered);
  if (second.kind === 'reset') return null;
  // Loslassen über einem fremden Ziel (neu angefangen mit `to`) ergibt keinen Zug von `from` (ANK-6).
  if (second.kind === 'more') return sameSpot(second.path[0]!, from) ? second : null;
  return sameSpot(second.action.path[0]!, from) ? second : null;
}

/** Ziele, auf die man das von `from` Gegriffene ablegen kann. */
export function dropTargets(actions: readonly TableAction[], from: Spot, unordered: ReadonlySet<string> = NONE): Spot[] {
  return nextSpots(actions, [from], unordered);
}
