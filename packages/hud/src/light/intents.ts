import { addStacks, moveStack, quickTransfer, removeItems, sortContainer, type IntentRefusal, type MoveOutcome } from './containers';
import { defOf, type Container, type ContainerId, type Containers, type ItemDef, type ItemId, type ItemStack, type SlotRef } from './items';
import type { HudSpec } from './layout';
import { craft } from './recipes';

/*
 * Zugvorschläge (Abschnitt 2.5): Niemand ändert Behälter direkt; jede Bedienung erzeugt einen `HudIntent`, und `applyIntent`
 * ist die einzige Funktion, die Behälter verändert. Dieselbe Funktion läuft beim Gast (Vorhersage) und bei der Raumleitung.
 */


export type HudIntent =
  | { type: 'move'; from: SlotRef; to: SlotRef; count?: number }
  | { type: 'quick'; from: SlotRef; count?: number }
  | { type: 'take'; from: ContainerId; item: ItemId; count: number }
  | { type: 'drop'; from: SlotRef; count: number }
  | { type: 'craft'; recipe: string; times: number; from: readonly ContainerId[]; to: ContainerId }
  | { type: 'cancelCraft'; job: number }
  | { type: 'sort'; container: ContainerId }
  | { type: 'consume'; from: readonly ContainerId[]; item: ItemId; count: number; reason: string }
  | { type: 'grant'; to: readonly ContainerId[]; stacks: readonly ItemStack[]; reason: string };

export interface IntentEnvelope {
  seq: number;
  by: string;
  /** `rev` der beteiligten Behälter, wie der Absender sie kannte. */
  base: Readonly<Record<ContainerId, number>>;
  intent: HudIntent;
}

export type HudEvent =
  | { kind: 'moved'; item: ItemId; count: number; from: ContainerId; to: ContainerId }
  | { kind: 'crafted'; recipe: string; times: number }
  | { kind: 'gained' | 'spent' | 'dropped'; item: ItemId; count: number }
  | { kind: 'refused'; reason: IntentRefusal };

export type IntentResult = { ok: true; containers: Containers; events: HudEvent[] } | { ok: false; reason: IntentRefusal };

export interface ApplyOptions {
  /** Stationen in Reichweite (Tags), für `RecipeDef.station`. */
  stations?: readonly string[];
}

function isCount(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1;
}

/** Jeder geänderte Behälter zählt `rev` genau um eins hoch, egal wie viele Schritte ein Vorschlag braucht. */
function normalizeRevs(before: Containers, after: Containers): Containers {
  let out: Record<ContainerId, Container> | null = null;
  for (const [id, c] of Object.entries(after)) {
    const old = before[id];
    if (!old || c === old) continue;
    if (c.rev !== old.rev + 1) {
      out ??= { ...after };
      out[id] = { ...c, rev: old.rev + 1 };
    }
  }
  return out ?? after;
}

function fromMove(outcome: MoveOutcome, from: ContainerId, to: ContainerId, before: Containers): IntentResult {
  if (!outcome.ok) return outcome;
  const events: HudEvent[] = outcome.moved > 0 && from !== to ? [{ kind: 'moved', item: outcome.item, count: outcome.moved, from, to }] : [];
  return { ok: true, containers: normalizeRevs(before, outcome.containers), events };
}

function apply(containers: Containers, defs: readonly ItemDef[], spec: HudSpec, intent: HudIntent, options: ApplyOptions): IntentResult {
  switch (intent.type) {
    case 'move':
      return fromMove(moveStack(containers, defs, intent.from, intent.to, intent.count), intent.from.container, intent.to.container, containers);
    case 'quick': {
      const outcome = quickTransfer(containers, defs, spec, intent.from, intent.count);
      if (!outcome.ok) return outcome;
      // Bei mehreren Zielen meldet das Ereignis das erste geänderte.
      const to = Object.keys(outcome.containers).find((id) => id !== intent.from.container && outcome.containers[id] !== containers[id]) ?? intent.from.container;
      return fromMove(outcome, intent.from.container, to, containers);
    }
    case 'take': {
      const src = containers[intent.from];
      if (!src) return { ok: false, reason: 'unknown' };
      if (!isCount(intent.count)) return { ok: false, reason: 'missing' };
      const index = src.slots.findIndex((s) => s !== null && s.item === intent.item);
      if (index < 0) return { ok: false, reason: 'empty' };
      if (src.slots[index]!.count < intent.count) return { ok: false, reason: 'missing' };
      return apply(containers, defs, spec, { type: 'quick', from: { container: intent.from, index }, count: intent.count }, options);
    }
    case 'drop': {
      if (!spec.allowDrop) return { ok: false, reason: 'forbidden' };
      const src = containers[intent.from.container];
      if (!src) return { ok: false, reason: 'unknown' };
      const stack = src.slots[intent.from.index];
      if (!stack) return { ok: false, reason: 'empty' };
      if (!isCount(intent.count) || intent.count > stack.count) return { ok: false, reason: 'missing' };
      if (defOf(defs, stack.item)?.keep) return { ok: false, reason: 'kept' };
      const c: Container = { ...src, slots: [...src.slots], rev: src.rev + 1 };
      if (intent.count === stack.count) {
        if (c.form === 'pouch') c.slots.splice(intent.from.index, 1);
        else c.slots[intent.from.index] = null;
      } else c.slots[intent.from.index] = { ...stack, count: stack.count - intent.count };
      return { ok: true, containers: { ...containers, [c.id]: c }, events: [{ kind: 'dropped', item: stack.item, count: intent.count }] };
    }
    case 'craft': {
      const recipe = spec.recipes?.find((r) => r.id === intent.recipe);
      if (!recipe) return { ok: false, reason: 'unknown' };
      const outcome = craft(containers, defs, recipe, intent.times, intent.from, intent.to, options.stations);
      if (!outcome.ok) return outcome;
      const events: HudEvent[] = [
        ...recipe.needs.map((n): HudEvent => ({ kind: 'spent', item: n.item, count: n.count * intent.times })),
        ...recipe.makes.map((m): HudEvent => ({ kind: 'gained', item: m.item, count: m.count * intent.times })),
        { kind: 'crafted', recipe: recipe.id, times: intent.times },
      ];
      return { ok: true, containers: normalizeRevs(containers, outcome.containers), events };
    }
    case 'cancelCraft':
      // Warteschlangen kommen mit H4; bis dahin gibt es keinen Auftrag, der abgebrochen werden könnte.
      return { ok: false, reason: 'unknown' };
    case 'sort': {
      const c = containers[intent.container];
      if (!c) return { ok: false, reason: 'unknown' };
      const sorted = sortContainer(c, defs, spec);
      return { ok: true, containers: sorted === c ? containers : { ...containers, [c.id]: sorted }, events: [] };
    }
    case 'consume': {
      const list = intent.from.map((id) => containers[id]);
      if (list.some((c) => !c)) return { ok: false, reason: 'unknown' };
      if (!isCount(intent.count)) return { ok: false, reason: 'missing' };
      if (defOf(defs, intent.item)?.keep) return { ok: false, reason: 'kept' };
      const next = removeItems(list as Container[], intent.item, intent.count);
      if (!next) return { ok: false, reason: 'missing' };
      const out: Record<ContainerId, Container> = { ...containers };
      for (const c of next) out[c.id] = c;
      return { ok: true, containers: normalizeRevs(containers, out), events: [{ kind: 'spent', item: intent.item, count: intent.count }] };
    }
    case 'grant': {
      const list = intent.to.map((id) => containers[id]);
      if (list.some((c) => !c)) return { ok: false, reason: 'unknown' };
      if (intent.stacks.some((s) => !isCount(s.count) || !defOf(defs, s.item))) return { ok: false, reason: 'unknown' };
      const added = addStacks(list as Container[], defs, intent.stacks, { all: true });
      if (added.rest.length > 0) return { ok: false, reason: 'full' };
      const out: Record<ContainerId, Container> = { ...containers };
      for (const c of added.containers) out[c.id] = c;
      const events = intent.stacks.map((s): HudEvent => ({ kind: 'gained', item: s.item, count: s.count }));
      return { ok: true, containers: normalizeRevs(containers, out), events };
    }
  }
}

/**
 * Einzige verändernde Funktion: wendet einen Zugvorschlag an. Abgelehnte Vorschläge lassen alles, wie es war.
 * Kannte der Absender einen älteren Stand (`base`) und passt der Vorschlag nicht mehr, lautet die Ablehnung `stale`.
 */
export function applyIntent(containers: Containers, defs: readonly ItemDef[], spec: HudSpec, envelope: IntentEnvelope, options: ApplyOptions = {}): IntentResult {
  let result: IntentResult;
  try {
    result = apply(containers, defs, spec, envelope.intent, options);
  } catch {
    result = { ok: false, reason: 'unknown' };
  }
  if (result.ok) return result;
  const outdated = Object.entries(envelope.base ?? {}).some(([id, rev]) => containers[id] !== undefined && containers[id]!.rev > rev);
  return outdated ? { ok: false, reason: 'stale' } : result;
}

/** Stand einer Raumleitung bzw. eines Gasts: Behälter plus zuletzt gesehene Nummer je Absender. */
export interface IntentSession {
  containers: Containers;
  seen: Readonly<Record<string, number>>;
}

export function createIntentSession(containers: Containers): IntentSession {
  return { containers, seen: {} };
}

/** Wendet Umschläge in Eingangsreihenfolge an; doppelte (gleicher Absender, keine höhere Nummer) wirken nicht noch einmal. */
export function applyEnvelope(session: IntentSession, defs: readonly ItemDef[], spec: HudSpec, envelope: IntentEnvelope, options: ApplyOptions = {}): { session: IntentSession; result: IntentResult } {
  const last = session.seen[envelope.by];
  if (last !== undefined && envelope.seq <= last) return { session, result: { ok: false, reason: 'stale' } };
  const seen = { ...session.seen, [envelope.by]: envelope.seq };
  const result = applyIntent(session.containers, defs, spec, envelope, options);
  return { session: { containers: result.ok ? result.containers : session.containers, seen }, result };
}

/** `base` für einen neuen Umschlag: die aktuellen `rev` aller Behälter. */
export function baseOf(containers: Containers): Record<ContainerId, number> {
  const out: Record<ContainerId, number> = {};
  for (const [id, c] of Object.entries(containers)) out[id] = c.rev;
  return out;
}
