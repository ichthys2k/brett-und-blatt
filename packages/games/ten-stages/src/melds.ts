/**
 * Auslage-Kern: Gruppen prüfen (Satz, Folge, Farbe …), anlegen und den besten Weg zu einer Stufe
 * suchen. Reine Funktionen ohne Spielstand – wiederverwendbar für späteres Rommé.
 */
import { colorOf, isJoker, isNatural, valueOf, type Color } from './cards';

/**
 * - `set`: gleiche Zahlen (Farbe egal)
 * - `run`: Zahlen der Reihe nach (Farbe egal, kein Umlauf von 12 nach 1)
 * - `color`: Karten einer Farbe
 * - `colorRun`: Folge in einer Farbe
 * - `even` / `odd`: nur gerade bzw. nur ungerade Zahlen
 */
export type GroupKind = 'set' | 'run' | 'color' | 'colorRun' | 'even' | 'odd';

export interface Requirement {
  kind: GroupKind;
  size: number;
}

/** Eine ausgelegte Gruppe. Bei Folgen steht `cards[i]` für den Wert `low + i`. */
export interface Meld {
  id: number;
  owner: number;
  kind: GroupKind;
  cards: number[];
  /** Satz: die Zahl. */
  value?: number;
  /** Farbe, Farbfolge: die Farbe. */
  color?: Color;
  /** Folgen: niedrigster und höchster Wert. */
  low?: number;
  high?: number;
}

export type MeldShape = Omit<Meld, 'id' | 'owner'>;

const MAX_VALUE = 12;

// ── Bezeichnungen ────────────────────────────────────────────────────────────

const SET_NAMES: Record<number, string> = { 2: 'Zwilling', 3: 'Drilling', 4: 'Vierling', 5: 'Fünfling', 6: 'Sechsling' };
const NUMBER_WORDS: Record<number, string> = { 2: 'Zweier', 3: 'Dreier', 4: 'Vierer', 5: 'Fünfer', 6: 'Sechser', 7: 'Siebener', 8: 'Achter', 9: 'Neuner', 10: 'Zehner' };

export function requirementLabel(req: Requirement): string {
  switch (req.kind) {
    case 'set':
      return SET_NAMES[req.size] ?? `${req.size} Gleiche`;
    case 'run':
      return `${NUMBER_WORDS[req.size] ?? `${req.size}er-`}folge`;
    case 'color':
      return `${req.size} einer Farbe`;
    case 'colorRun':
      return `Farbfolge ${req.size}`;
    case 'even':
      return `${req.size} gerade`;
    case 'odd':
      return `${req.size} ungerade`;
  }
}

/** „2 Drillinge“, „Drilling + Viererfolge“ … */
export function stageLabel(reqs: readonly Requirement[]): string {
  const parts: string[] = [];
  for (let i = 0; i < reqs.length; i++) {
    const req = reqs[i]!;
    let n = 1;
    while (i + 1 < reqs.length && reqs[i + 1]!.kind === req.kind && reqs[i + 1]!.size === req.size) {
      n++;
      i++;
    }
    const label = requirementLabel(req);
    if (n === 1) parts.push(label);
    else if (req.kind === 'set') parts.push(`${n} ${label === 'Zwilling' ? 'Zwillinge' : label === 'Drilling' ? 'Drillinge' : `${label}e`}`);
    else parts.push(`${n} × ${label}`);
  }
  return parts.join(' + ');
}

// ── Gruppen prüfen ───────────────────────────────────────────────────────────

/**
 * Bilden die Karten eine Gruppe der verlangten Art mit mindestens `size` Karten? Jede Gruppe
 * braucht eine echte Karte, Aussetzen gehören nie hinein. Liefert die Form der Gruppe
 * (bei Folgen mit den Karten in Reihenfolge, Joker in den Lücken und darüber) oder null.
 */
export function fits(req: Requirement, cards: readonly number[]): MeldShape | null {
  if (cards.length < req.size) return null;
  if (cards.some((id) => !isNatural(id) && !isJoker(id))) return null;
  if (new Set(cards).size !== cards.length) return null;
  const naturals = cards.filter(isNatural);
  if (naturals.length === 0) return null;
  const values = naturals.map(valueOf);
  const colors = naturals.map(colorOf);
  const sameColor = colors.every((c) => c === colors[0]);
  switch (req.kind) {
    case 'set':
      return values.every((v) => v === values[0]) ? { kind: 'set', cards: [...cards], value: values[0]! } : null;
    case 'color':
      return sameColor ? { kind: 'color', cards: [...cards], color: colors[0]! } : null;
    case 'even':
    case 'odd': {
      const rest = req.kind === 'even' ? 0 : 1;
      return values.every((v) => v % 2 === rest) ? { kind: req.kind, cards: [...cards] } : null;
    }
    case 'run':
    case 'colorRun': {
      if (req.kind === 'colorRun' && !sameColor) return null;
      return arrangeRun(req.kind, cards);
    }
  }
}

/** Ordnet die Karten einer Folge; Joker füllen Lücken, übrige Joker kommen möglichst nach oben. */
function arrangeRun(kind: 'run' | 'colorRun', cards: readonly number[]): MeldShape | null {
  const naturals = cards.filter(isNatural);
  const jokers = cards.filter(isJoker);
  const values = naturals.map(valueOf);
  if (new Set(values).size !== values.length) return null;
  const length = cards.length;
  if (length > MAX_VALUE) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  // low ≤ min und low + length − 1 ≥ max, dazu 1 ≤ low und low + length − 1 ≤ 12.
  const lowMax = Math.min(min, MAX_VALUE - length + 1);
  const lowMin = Math.max(1, max - length + 1);
  if (lowMax < lowMin) return null;
  const low = lowMax;
  const ordered: number[] = [];
  const byValue = new Map(naturals.map((id) => [valueOf(id), id]));
  let j = 0;
  for (let v = low; v < low + length; v++) ordered.push(byValue.get(v) ?? jokers[j++]!);
  const shape: MeldShape = { kind, cards: ordered, low, high: low + length - 1 };
  if (kind === 'colorRun') shape.color = colorOf(naturals[0]!);
  return shape;
}

// ── Anlegen ──────────────────────────────────────────────────────────────────

export type HitEnd = 'low' | 'high';

/** Wo eine Karte an eine Gruppe passt: bei Folgen die Enden, sonst `[null]`; leer, wenn gar nicht. */
export function hitEnds(meld: MeldShape, card: number): (HitEnd | null)[] {
  if (!isNatural(card) && !isJoker(card)) return [];
  const joker = isJoker(card);
  switch (meld.kind) {
    case 'set':
      return joker || valueOf(card) === meld.value ? [null] : [];
    case 'color':
      return joker || colorOf(card) === meld.color ? [null] : [];
    case 'even':
    case 'odd':
      return joker || valueOf(card) % 2 === (meld.kind === 'even' ? 0 : 1) ? [null] : [];
    case 'run':
    case 'colorRun': {
      if (!joker && meld.kind === 'colorRun' && colorOf(card) !== meld.color) return [];
      const ends: HitEnd[] = [];
      if (meld.low! > 1 && (joker || valueOf(card) === meld.low! - 1)) ends.push('low');
      if (meld.high! < MAX_VALUE && (joker || valueOf(card) === meld.high! + 1)) ends.push('high');
      return ends;
    }
  }
}

/** Legt eine Karte an (vorher mit `hitEnds` geprüft). */
export function applyHit<T extends MeldShape>(meld: T, card: number, end: HitEnd | null): T {
  if (meld.kind !== 'run' && meld.kind !== 'colorRun') return { ...meld, cards: [...meld.cards, card] };
  if (end === 'low') return { ...meld, cards: [card, ...meld.cards], low: meld.low! - 1 };
  return { ...meld, cards: [...meld.cards, card], high: meld.high! + 1 };
}

// ── Suche: wie weit ist eine Hand von einer Stufe entfernt? ─────────────────

export interface StageAnalysis {
  /** Wie viele Karten noch fehlen (0 = die Stufe lässt sich jetzt auslegen). */
  missing: number;
  /** Echte Karten, die in der besten Teilauslage stecken. */
  used: number[];
  /** Bei `missing === 0`: eine gültige Auslage, je Anforderung die Karten. */
  groups: number[][] | null;
}

interface Target {
  /** Welche echten Karten die Gruppe aufnehmen kann (je Wert höchstens eine bei Folgen). */
  take(available: readonly number[], size: number): number[];
}

function targetsFor(req: Requirement): Target[] {
  const targets: Target[] = [];
  const pickWhere = (pred: (id: number) => boolean): Target => ({
    take: (available, size) => available.filter(pred).slice(0, size),
  });
  const pickRun = (low: number, color: Color | null): Target => ({
    take: (available, size) => {
      const out: number[] = [];
      for (let v = low; v < low + size; v++) {
        const id = available.find((c) => valueOf(c) === v && (color === null || colorOf(c) === color));
        if (id !== undefined) out.push(id);
      }
      return out;
    },
  });
  switch (req.kind) {
    case 'set':
      for (let v = 1; v <= MAX_VALUE; v++) targets.push(pickWhere((id) => valueOf(id) === v));
      break;
    case 'color':
      for (let c = 0; c < 4; c++) targets.push(pickWhere((id) => colorOf(id) === c));
      break;
    case 'even':
      targets.push(pickWhere((id) => valueOf(id) % 2 === 0));
      break;
    case 'odd':
      targets.push(pickWhere((id) => valueOf(id) % 2 === 1));
      break;
    case 'run':
      for (let low = 1; low + req.size - 1 <= MAX_VALUE; low++) targets.push(pickRun(low, null));
      break;
    case 'colorRun':
      for (let c = 0; c < 4; c++) for (let low = 1; low + req.size - 1 <= MAX_VALUE; low++) targets.push(pickRun(low, c as Color));
      break;
  }
  return targets;
}

const targetCache = new Map<string, Target[]>();
function cachedTargets(req: Requirement): Target[] {
  const key = `${req.kind}:${req.size}`;
  let list = targetCache.get(key);
  if (!list) targetCache.set(key, (list = targetsFor(req)));
  return list;
}

function permutations(n: number): number[][] {
  if (n <= 1) return [[0]];
  const out: number[][] = [];
  const rec = (prefix: number[], rest: number[]) => {
    if (rest.length === 0) out.push(prefix);
    for (const r of rest) rec([...prefix, r], rest.filter((x) => x !== r));
  };
  rec([], [...Array(n).keys()]);
  return out;
}

/**
 * Sucht die Teilauslage, der am wenigsten Karten fehlen. Joker füllen Lücken, jede Gruppe braucht
 * mindestens eine echte Karte. Die Suche ist gierig je Gruppe (für Sätze wird nicht jede
 * Farbaufteilung probiert), deshalb findet sie in seltenen Fällen nicht jede mögliche Auslage;
 * die Regeln prüfen eine ausgelegte Stufe immer genau mit `fits`.
 */
export function analyzeStage(hand: readonly number[], reqs: readonly Requirement[]): StageAnalysis {
  const naturals = [...hand].filter(isNatural).sort((a, b) => a - b);
  const jokers = hand.filter(isJoker);
  let best: { missing: number; usedCount: number; picks: number[][] } | null = null;

  const seenOrders = new Set<string>();
  for (const order of permutations(reqs.length)) {
    // Gleiche Anforderungen in anderer Reihenfolge ergeben dieselbe Suche.
    const signature = order.map((g) => `${reqs[g]!.kind}${reqs[g]!.size}`).join(',');
    if (seenOrders.has(signature)) continue;
    seenOrders.add(signature);
    const picks: number[][] = Array.from({ length: reqs.length }, () => []);
    const rec = (step: number, available: number[]) => {
      if (step === order.length) {
        let naturalsNeeded = 0;
        let jokerable = 0;
        let usedCount = 0;
        for (let i = 0; i < reqs.length; i++) {
          const have = picks[i]!.length;
          usedCount += have;
          const deficit = reqs[i]!.size - have;
          if (have === 0) {
            naturalsNeeded += 1;
            jokerable += deficit - 1;
          } else jokerable += deficit;
        }
        const missing = naturalsNeeded + Math.max(0, jokerable - jokers.length);
        if (!best || missing < best.missing || (missing === best.missing && usedCount > best.usedCount)) {
          best = { missing, usedCount, picks: picks.map((p) => [...p]) };
        }
        return;
      }
      const g = order[step]!;
      const req = reqs[g]!;
      let triedEmpty = false;
      for (const target of cachedTargets(req)) {
        const taken = target.take(available, req.size);
        if (taken.length === 0) {
          if (triedEmpty) continue;
          triedEmpty = true;
        }
        picks[g] = taken;
        const rest = taken.length ? available.filter((id) => !taken.includes(id)) : available;
        rec(step + 1, rest);
      }
      picks[g] = [];
    };
    rec(0, naturals);
    if (best && (best as { missing: number }).missing === 0) break;
  }

  const found = best as { missing: number; usedCount: number; picks: number[][] } | null;
  if (!found) return { missing: reqs.reduce((s, r) => s + r.size, 0), used: [], groups: null };
  const used = found.picks.flat();
  if (found.missing > 0) return { missing: found.missing, used, groups: null };
  // Joker verteilen und die Auslage genau prüfen.
  const pool = [...jokers];
  const groups = found.picks.map((p, i) => {
    const g = [...p];
    while (g.length < reqs[i]!.size) g.push(pool.pop()!);
    return g;
  });
  const ok = groups.every((g, i) => fits(reqs[i]!, g) !== null);
  return { missing: ok ? 0 : 1, used, groups: ok ? groups : null };
}

/** Prüft eine ganze Stufe: je Anforderung eine Gruppe, keine Karte doppelt. */
export function checkStage(reqs: readonly Requirement[], groups: readonly (readonly number[])[]): MeldShape[] | null {
  if (groups.length !== reqs.length) return null;
  const all = groups.flat();
  if (new Set(all).size !== all.length) return null;
  const shapes: MeldShape[] = [];
  for (let i = 0; i < reqs.length; i++) {
    const shape = fits(reqs[i]!, groups[i]!);
    if (!shape) return null;
    shapes.push(shape);
  }
  return shapes;
}
