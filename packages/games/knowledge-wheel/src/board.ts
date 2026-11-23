/*
 * Das Rad: Nabe in der Mitte, sechs Speichen mit je fünf Feldern, ein Außenring mit 42 Feldern.
 * Auf dem Ring liegen an den Enden der Speichen die sechs Ecken (eine je Kategorie), dazwischen
 * je sechs Felder, davon zwei „Nochmal würfeln“. Zusammen 73 Felder.
 *
 * Nummern: 0 = Nabe; 1–30 Speichen (Speiche s, Schritt k von innen: 1 + s·5 + k − 1);
 * 31–72 Ring (Ringplatz r: 31 + r, die Ecke der Speiche s liegt bei r = 7·s).
 */

export const CATEGORY_COUNT = 6;
export const SPOKE_LENGTH = 5;
export const RING_LENGTH = 42;
export const HUB = 0;
export const FIELD_COUNT = 1 + CATEGORY_COUNT * SPOKE_LENGTH + RING_LENGTH;

export type FieldKind = 'hub' | 'spoke' | 'ring' | 'corner' | 'again';

export interface Field {
  id: number;
  kind: FieldKind;
  /** Kategorie 0–5; bei Nabe und „Nochmal würfeln“ `null`. */
  category: number | null;
  neighbors: number[];
  /** Lage für die Darstellung, Mittelpunkt (0, 0), Ring mit Radius 1. */
  x: number;
  y: number;
}

export const spokeField = (spoke: number, step: number): number => 1 + spoke * SPOKE_LENGTH + step - 1;
export const ringField = (r: number): number => 1 + CATEGORY_COUNT * SPOKE_LENGTH + (((r % RING_LENGTH) + RING_LENGTH) % RING_LENGTH);
export const cornerField = (spoke: number): number => ringField(spoke * 7);

/** Kategorien der sechs Felder zwischen Ecke s und Ecke s + 1 (Versatz zur Kategorie s); `null` = nochmal würfeln. */
const SEGMENT = [2, null, 4, 5, null, 3] as const;

function buildBoard(): Field[] {
  const fields: Field[] = [];
  const angle = (spoke: number) => -Math.PI / 2 + (spoke * 2 * Math.PI) / CATEGORY_COUNT;
  fields.push({ id: HUB, kind: 'hub', category: null, neighbors: [], x: 0, y: 0 });
  for (let s = 0; s < CATEGORY_COUNT; s++) {
    for (let k = 1; k <= SPOKE_LENGTH; k++) {
      const radius = k / (SPOKE_LENGTH + 1);
      fields.push({
        id: spokeField(s, k),
        kind: 'spoke',
        category: (s + k) % CATEGORY_COUNT,
        neighbors: [],
        x: Math.cos(angle(s)) * radius,
        y: Math.sin(angle(s)) * radius,
      });
    }
  }
  for (let r = 0; r < RING_LENGTH; r++) {
    const spoke = Math.floor(r / 7);
    const offset = r % 7;
    const a = -Math.PI / 2 + (r * 2 * Math.PI) / RING_LENGTH;
    const segment = offset === 0 ? undefined : SEGMENT[offset - 1];
    fields.push({
      id: ringField(r),
      kind: offset === 0 ? 'corner' : segment === null ? 'again' : 'ring',
      category: offset === 0 ? spoke : segment === null || segment === undefined ? null : (spoke + segment) % CATEGORY_COUNT,
      neighbors: [],
      x: Math.cos(a),
      y: Math.sin(a),
    });
  }
  const link = (a: number, b: number) => {
    fields[a]!.neighbors.push(b);
    fields[b]!.neighbors.push(a);
  };
  for (let s = 0; s < CATEGORY_COUNT; s++) {
    link(HUB, spokeField(s, 1));
    for (let k = 1; k < SPOKE_LENGTH; k++) link(spokeField(s, k), spokeField(s, k + 1));
    link(spokeField(s, SPOKE_LENGTH), cornerField(s));
  }
  for (let r = 0; r < RING_LENGTH; r++) link(ringField(r), ringField(r + 1));
  return fields;
}

export const BOARD: readonly Field[] = buildBoard();

/**
 * Alle Felder, die von `from` aus mit genau `steps` Schritten erreichbar sind, ohne innerhalb
 * des Zuges umzukehren. Abbiegen an Nabe und Ecken ist erlaubt. Aufsteigend sortiert.
 */
export function reachable(from: number, steps: number): number[] {
  const targets = new Set<number>();
  const walk = (at: number, previous: number, left: number) => {
    if (left === 0) {
      targets.add(at);
      return;
    }
    for (const next of BOARD[at]!.neighbors) if (next !== previous) walk(next, at, left - 1);
  };
  walk(from, -1, steps);
  return [...targets].sort((a, b) => a - b);
}

/** Kürzester Abstand zwischen zwei Feldern (Breitensuche), für den Bot. */
export function distance(from: number, to: number): number {
  if (from === to) return 0;
  const seen = new Map<number, number>([[from, 0]]);
  const queue = [from];
  while (queue.length > 0) {
    const at = queue.shift()!;
    const d = seen.get(at)!;
    for (const next of BOARD[at]!.neighbors) {
      if (seen.has(next)) continue;
      if (next === to) return d + 1;
      seen.set(next, d + 1);
      queue.push(next);
    }
  }
  return Infinity;
}

/** Lesbarer Name eines Felds für Zugtexte, ohne Kategorie. */
export function fieldName(id: number): string {
  const field = BOARD[id]!;
  if (field.kind === 'hub') return 'Nabe';
  if (field.kind === 'corner') return `Ecke ${(field.category ?? 0) + 1}`;
  if (field.kind === 'spoke') {
    const s = Math.floor((id - 1) / SPOKE_LENGTH);
    return `Speiche ${s + 1}, Feld ${((id - 1) % SPOKE_LENGTH) + 1}`;
  }
  return `Ring ${id - ringField(0) + 1}`;
}
