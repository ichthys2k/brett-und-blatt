import { addStacks, removeItems, transferTargets, type IntentRefusal } from './containers';
import { applyEnvelope, baseOf, runCraftQueue, type HudEvent, type HudIntent, type IntentEnvelope, type IntentSession } from './intents';
import { CONTAINER_ID_PATTERN, POUCH_MAX, cloneStack, defOf, type Container, type ContainerId, type Containers, type ItemDef, type ItemStack, type SlotRef } from './items';
import type { HudSpec } from './layout';
import { MAX_CRAFT_TIMES, type CraftQueue } from './recipes';

/*
 * Geteilte Behälter mit `authority: 'host'` (Abschnitt 2.5, H4 #1807): Truhe, Teamvorrat, Werkbank. Der Gast schickt einen
 * Umschlag an die Raumleitung (`PeerIntent` über `WorldNetTransport.sendEventTo`), zeigt sofort die Vorhersage und nimmt sie
 * zurück, wenn die Raumleitung ablehnt. Die Raumleitung prüft mit `validateIntentFromPeer`, zählt jeden Umschlag im
 * `WorldMessageBudget` (`IntentBudget`), wendet in Eingangsreihenfolge an und schickt allen den neuen Stand (`SharedSync`).
 *
 * Eigene Behälter des Gasts (`authority: 'local'`, z. B. der Beutel) kennt die Raumleitung nicht. Was der Gast aus ihnen
 * hinüberlegt, reist als `carry` mit: Die Raumleitung legt es in eine vorübergehende Hand unter der Kennung des lokalen
 * Behälters, wendet den Vorschlag ganz normal mit `applyIntent` an und schickt zurück, was danach in der Hand liegt (`give`):
 * beim Hineinlegen der Rest, der nicht passte, beim Herausnehmen die genommenen Dinge, bei Ablehnung alles. Der Gast nimmt
 * `carry` beim Absenden aus seinem Beutel und legt `give` beim Bescheid hinein – so entsteht nichts doppelt und nichts geht
 * verloren. Doppelte Umschläge (gleicher Absender, keine höhere Nummer) wirken nicht noch einmal; der letzte Bescheid je
 * Absender steht im Stand und wird bei einer Wiederholung erneut geschickt.
 */

/** Höchstzahl mitgebrachter Stapel je Umschlag. */
export const MAX_CARRY_STACKS = 4;
/** Nach so vielen Millisekunden ohne Bescheid schickt der Gast einen Umschlag erneut (gleiche Nummer). */
export const PEER_RESEND_MS = 1500;
/** Höchstzahl offener Umschläge eines Gasts; darüber lehnt der Gast selbst ab (`busy`). */
export const MAX_PENDING_INTENTS = 16;

/** Was ein Gast der Raumleitung schickt. */
export interface PeerIntent {
  env: IntentEnvelope;
  /** Mitgebrachte Stapel aus eigenen (lokalen) Behältern. */
  carry?: readonly ItemStack[];
}

/** Bescheid der Raumleitung zu einem Umschlag. */
export interface SharedAck {
  by: string;
  seq: number;
  ok: boolean;
  reason?: IntentRefusal;
  /** Zurück in die eigenen Behälter des Absenders. */
  give: ItemStack[];
  /** Der Umschlag war ungültig: Der Absender nimmt sein Mitgebrachtes selbst zurück. */
  invalid?: true;
}

/** Geteilter Stand: Behälter der Raumleitung, zuletzt gesehene Nummern, letzte Bescheide je Absender, Warteschlange. */
export interface SharedState {
  containers: Containers;
  seen: Readonly<Record<string, number>>;
  /** Letzte Bescheide je Absender (höchstens `MAX_PENDING_INTENTS`), damit auch ein verpasster Abgleich nichts verliert. */
  acks: Readonly<Record<string, readonly SharedAck[]>>;
  queue?: CraftQueue;
}

function withAck(acks: SharedState['acks'], ack: SharedAck): SharedState['acks'] {
  const list = [...(acks[ack.by] ?? []).filter((a) => a.seq !== ack.seq), ack].slice(-MAX_PENDING_INTENTS);
  return { ...acks, [ack.by]: list };
}

function ackOf(state: SharedState, by: string, seq: number): SharedAck | null {
  return state.acks[by]?.find((a) => a.seq === seq) ?? null;
}

/** Schon bearbeitet? Eine Nummer unter der höchsten gesehenen, die nie ankam, zählt nicht dazu. */
function handled(state: SharedState, by: string, seq: number): boolean {
  const last = state.seen[by];
  if (last === undefined || seq > last) return false;
  const list = state.acks[by];
  if (!list?.length || list.some((a) => a.seq === seq)) return true;
  // Ist die Liste voll, sind ältere Bescheide herausgefallen.
  return list.length >= MAX_PENDING_INTENTS && seq < Math.min(...list.map((a) => a.seq));
}

/** Was die Raumleitung nach jeder Änderung allen schickt (und im Snapshot für Nachzügler). */
export interface SharedSync {
  state: SharedState;
  /** Bescheid zum Umschlag, der diese Änderung ausgelöst hat. */
  ack?: SharedAck;
}

/** Ratenbremse je Absender; `WorldMessageBudget` aus `welt3d` erfüllt diese Form. */
export interface IntentBudget {
  take(senderId: string, nowMs: number): boolean;
}

export type PeerCheck = { ok: true } | { ok: false; reason: IntentRefusal };

export function createSharedState(containers: Containers, queue?: CraftQueue): SharedState {
  return queue ? { containers, seen: {}, acks: {}, queue } : { containers, seen: {}, acks: {} };
}

/** Kennungen der Behälter mit `authority: 'host'` in der Spezifikation. */
export function hostContainerIds(spec: Pick<HudSpec, 'containers'>): ContainerId[] {
  return spec.containers.filter((c) => c.authority === 'host').map((c) => c.id);
}

function localContainerIds(spec: Pick<HudSpec, 'containers'>): ContainerId[] {
  return spec.containers.filter((c) => c.authority !== 'host').map((c) => c.id);
}

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function isSlotRef(v: unknown): v is SlotRef {
  return isObj(v) && typeof v.container === 'string' && isInt(v.index, 0, 9999);
}

function isStack(v: unknown, spec: Pick<HudSpec, 'items'>): v is ItemStack {
  if (!isObj(v) || typeof v.item !== 'string' || !defOf(spec.items, v.item) || !isInt(v.count, 1, POUCH_MAX)) return false;
  if (v.state === undefined) return true;
  if (!isObj(v.state)) return false;
  const entries = Object.entries(v.state);
  return entries.length <= 8 && entries.every(([k, x]) => k.length <= 24 && (typeof x === 'number' ? Number.isFinite(x) : typeof x === 'string' && x.length <= 40));
}

/** Behälter, die ein Vorschlag nennt. */
export function intentContainers(intent: HudIntent): ContainerId[] {
  switch (intent.type) {
    case 'move':
      return [intent.from.container, intent.to.container];
    case 'quick':
    case 'drop':
      return [intent.from.container];
    case 'take':
      return [intent.from];
    case 'craft':
      return [...intent.from, intent.to];
    case 'sort':
      return [intent.container];
    case 'consume':
      return [...intent.from];
    case 'grant':
      return [...intent.to];
    case 'cancelCraft':
      return [];
  }
}

/** Behälter, die ein Vorschlag berührt: genannte plus die Ziele des Schnellverschiebens (`quick`, `take`). */
export function touchedContainers(spec: Pick<HudSpec, 'transfer'>, intent: HudIntent): ContainerId[] {
  const named = intentContainers(intent);
  if (intent.type === 'quick') named.push(...(transferTargets(spec, intent.from.container) ?? []));
  if (intent.type === 'take') named.push(...(transferTargets(spec, intent.from) ?? []));
  return [...new Set(named)];
}

/**
 * Prüft einen Umschlag eines Gasts, bevor die Raumleitung ihn anwendet: Form, Absender, Nummer, nur bekannte Behälter,
 * mindestens ein geteilter Behälter, Mitgebrachtes nur aus eigenen Behältern. `consume` und `grant` stellt nur die Weltlogik,
 * nie ein Client über das Netz (`forbidden`); `drop` nur bei `allowDrop`.
 */
export function validateIntentFromPeer(spec: Pick<HudSpec, 'containers' | 'items' | 'recipes' | 'allowDrop' | 'transfer'>, message: unknown, senderId: string): PeerCheck {
  if (!isObj(message) || !isObj(message.env)) return { ok: false, reason: 'unknown' };
  const env = message.env;
  if (env.by !== senderId || typeof env.by !== 'string' || env.by.length === 0 || env.by.length > 48) return { ok: false, reason: 'forbidden' };
  if (!isInt(env.seq, 1, Number.MAX_SAFE_INTEGER)) return { ok: false, reason: 'unknown' };
  if (!isObj(env.base) || Object.keys(env.base).length > 16 || !Object.values(env.base).every((r) => isInt(r, 0, Number.MAX_SAFE_INTEGER))) return { ok: false, reason: 'unknown' };
  if (!isObj(env.intent) || typeof env.intent.type !== 'string') return { ok: false, reason: 'unknown' };
  const intent = env.intent as Record<string, unknown>;
  if (intent.type === 'consume' || intent.type === 'grant') return { ok: false, reason: 'forbidden' };
  if (intent.type === 'drop' && !spec.allowDrop) return { ok: false, reason: 'forbidden' };
  const ids = new Set(spec.containers.map((c) => c.id));
  const shared = new Set(hostContainerIds(spec));
  const okId = (v: unknown): v is string => typeof v === 'string' && CONTAINER_ID_PATTERN.test(v) && ids.has(v);
  switch (intent.type) {
    case 'move':
      if (!isSlotRef(intent.from) || !isSlotRef(intent.to) || !okId(intent.from.container) || !okId(intent.to.container)) return { ok: false, reason: 'unknown' };
      if (intent.count !== undefined && !isInt(intent.count, 1, POUCH_MAX)) return { ok: false, reason: 'missing' };
      break;
    case 'quick':
    case 'drop':
      if (!isSlotRef(intent.from) || !okId(intent.from.container)) return { ok: false, reason: 'unknown' };
      if (intent.count !== undefined && !isInt(intent.count, 1, POUCH_MAX)) return { ok: false, reason: 'missing' };
      break;
    case 'take':
      if (!okId(intent.from) || typeof intent.item !== 'string' || !defOf(spec.items, intent.item) || !isInt(intent.count, 1, POUCH_MAX)) return { ok: false, reason: 'unknown' };
      break;
    case 'sort':
      if (!okId(intent.container)) return { ok: false, reason: 'unknown' };
      break;
    case 'craft':
      if (typeof intent.recipe !== 'string' || !spec.recipes?.some((r) => r.id === intent.recipe)) return { ok: false, reason: 'unknown' };
      if (!isInt(intent.times, 1, MAX_CRAFT_TIMES) || !Array.isArray(intent.from) || intent.from.length === 0 || intent.from.length > 4 || !intent.from.every(okId) || !okId(intent.to)) return { ok: false, reason: 'unknown' };
      // An geteilten Werkbänken nur aus und in geteilte Behälter (das Ergebnis kommt später, ohne den Gast).
      if (![...intent.from, intent.to].every((id) => shared.has(id as string))) return { ok: false, reason: 'forbidden' };
      break;
    case 'cancelCraft':
      if (!isInt(intent.job, 1, Number.MAX_SAFE_INTEGER)) return { ok: false, reason: 'unknown' };
      break;
    default:
      return { ok: false, reason: 'unknown' };
  }
  // Schnellverschieben nennt seine Ziele über `transfer` (z. B. Beutel → Kiste).
  const named = touchedContainers(spec, intent as unknown as HudIntent);
  if (intent.type !== 'cancelCraft' && !named.some((id) => shared.has(id))) return { ok: false, reason: 'forbidden' };
  const carry = message.carry;
  if (carry !== undefined) {
    if (!Array.isArray(carry) || carry.length > MAX_CARRY_STACKS || !carry.every((s) => isStack(s, spec))) return { ok: false, reason: 'unknown' };
    // Mitgebrachtes gibt es nur, wenn der Vorschlag einen eigenen Behälter nennt.
    if (carry.length > 0 && !named.some((id) => !shared.has(id))) return { ok: false, reason: 'forbidden' };
  }
  return { ok: true };
}

/** Vorübergehende Hand für einen eigenen Behälter des Gasts (Zählbeutel, wird nie voll). */
function handFor(id: ContainerId, carry: readonly ItemStack[], defs: readonly ItemDef[]): Container {
  const empty: Container = { id, form: 'pouch', slots: [], owner: { kind: 'player', id: 'gast' }, authority: 'local', rev: 0 };
  return addStacks([empty], defs, carry).containers[0]!;
}

/** Stapel in den Händen nach dem Anwenden (alles, was zurück zum Absender geht). */
function handStacks(containers: Containers, hands: readonly ContainerId[]): ItemStack[] {
  const out: ItemStack[] = [];
  for (const id of hands) for (const s of containers[id]?.slots ?? []) if (s) out.push(cloneStack(s));
  return out;
}

/** Nur die geteilten Behälter eines Stands (ohne Hände). */
function onlyShared(containers: Containers, shared: readonly ContainerId[]): Containers {
  const out: Record<ContainerId, Container> = {};
  for (const id of shared) if (containers[id]) out[id] = containers[id]!;
  return out;
}

/**
 * Wendet einen Umschlag mit Mitgebrachtem auf die geteilten Behälter an (Raumleitung und Vorhersage des Gasts rechnen
 * gleich). Ergebnis: neue geteilte Behälter, Warteschlange, Ereignisse und was zurück an den Absender geht.
 */
export function applyPeerIntent(
  state: SharedState,
  defs: readonly ItemDef[],
  spec: HudSpec,
  message: PeerIntent,
  options: { stations?: readonly string[] } = {},
): { state: SharedState; ack: SharedAck; events: HudEvent[] } {
  const shared = hostContainerIds(spec);
  const locals = new Set(localContainerIds(spec));
  const carry = message.carry ?? [];
  const env = message.env;
  // Doppelte Umschläge wirken nie noch einmal: gespeicherter Bescheid bzw. ein leerer, ohne etwas zurückzugeben.
  const last = state.seen[env.by];
  if (handled(state, env.by, env.seq)) {
    return { state, ack: ackOf(state, env.by, env.seq) ?? { by: env.by, seq: env.seq, ok: false, reason: 'stale', give: [] }, events: [] };
  }
  const highest = Math.max(last ?? 0, env.seq);
  const refuse = (reason: IntentRefusal): { state: SharedState; ack: SharedAck; events: HudEvent[] } => {
    const ack: SharedAck = { by: env.by, seq: env.seq, ok: false, reason, give: carry.map((s) => cloneStack(s)) };
    return { state: { ...state, seen: { ...state.seen, [env.by]: highest }, acks: withAck(state.acks, ack) }, ack, events: [{ kind: 'refused', reason }] };
  };
  // Hände für die eigenen Behälter, die der Vorschlag nennt (beim Schnellverschieben auch die Ziele); das Mitgebrachte liegt in der ersten.
  const hands = touchedContainers(spec, env.intent).filter((id) => locals.has(id));
  const work: Record<ContainerId, Container> = { ...onlyShared(state.containers, shared) };
  hands.forEach((id, i) => (work[id] = handFor(id, i === 0 ? carry : [], defs)));
  if (hands.length === 0 && carry.length > 0) return refuse('forbidden');
  // Ein nachgereichter Umschlag darf unter der höchsten Nummer liegen; `handled` hat Doppelte schon abgewiesen.
  const { [env.by]: _own, ...others } = state.seen;
  void _own;
  const session: IntentSession = state.queue ? { containers: work, seen: others, queue: state.queue } : { containers: work, seen: others };
  const { session: next, result } = applyEnvelope(session, defs, spec, env, options);
  if (!result.ok) return refuse(result.reason);
  const ack: SharedAck = { by: env.by, seq: env.seq, ok: true, give: handStacks(next.containers, hands) };
  const out: SharedState = {
    containers: { ...state.containers, ...onlyShared(next.containers, shared) },
    seen: { ...next.seen, [env.by]: highest },
    acks: withAck(state.acks, ack),
    ...(next.queue ? { queue: next.queue } : state.queue ? { queue: state.queue } : {}),
  };
  return { state: out, ack, events: result.events };
}

/**
 * Raumleitung: nimmt einen Umschlag eines Gasts an. Prüft Form (`validateIntentFromPeer`) und Tempo (`budget`), wendet an
 * und gibt den Bescheid; `sync` ist das, was allen geschickt wird (fehlt bei Wiederholungen ohne Änderung nicht: auch dann
 * geht der gespeicherte Bescheid noch einmal hinaus).
 */
export function hostReceive(
  state: SharedState,
  defs: readonly ItemDef[],
  spec: HudSpec,
  from: string,
  message: unknown,
  options: { budget?: IntentBudget; nowMs?: number; stations?: readonly string[] } = {},
): { state: SharedState; sync: SharedSync | null; events: HudEvent[] } {
  const check = validateIntentFromPeer(spec, message, from);
  if (!check.ok) {
    const events: HudEvent[] = [{ kind: 'refused', reason: check.reason }];
    const env = isObj(message) && isObj(message.env) ? message.env : null;
    // Ist der Absender mit Nummer lesbar, erfährt er die Ablehnung, sonst wartete er ewig. Sein Mitgebrachtes wird nicht übernommen.
    if (!env || env.by !== from || !isInt(env.seq, 1, Number.MAX_SAFE_INTEGER) || (options.budget && !options.budget.take(from, options.nowMs ?? Date.now()))) return { state, sync: null, events };
    const ack: SharedAck = { by: from, seq: env.seq, ok: false, reason: check.reason, give: [], invalid: true };
    return { state, sync: { state, ack }, events };
  }
  const msg = message as PeerIntent;
  if (options.budget && !options.budget.take(from, options.nowMs ?? Date.now())) {
    const ack: SharedAck = { by: from, seq: msg.env.seq, ok: false, reason: 'busy', give: (msg.carry ?? []).map((s) => cloneStack(s)) };
    // Zu schnell: abgelehnt, aber die Nummer gilt nicht als verbraucht (der Gast darf sie später erneut schicken).
    return { state, sync: { state, ack }, events: [{ kind: 'refused', reason: 'busy' }] };
  }
  const applied = applyPeerIntent(state, defs, spec, msg, options.stations ? { stations: options.stations } : {});
  return { state: applied.state, sync: { state: applied.state, ack: applied.ack }, events: applied.events };
}

/**
 * Prüft einen empfangenen Stand (Snapshot oder Abgleich) grob, bevor ein Gast ihn übernimmt. `required` nennt die geteilten
 * Behälter, die der Stand enthalten muss (Standard: alle der Spezifikation); Welten mit einem Behälter je Ort (Kisten als
 * Blöcke) halten je Ort einen Stand mit nur diesem einen Behälter.
 */
export function isValidSharedState(spec: Pick<HudSpec, 'containers' | 'items'>, raw: unknown, required?: readonly ContainerId[]): raw is SharedState {
  if (!isObj(raw) || !isObj(raw.containers) || !isObj(raw.seen) || !isObj(raw.acks)) return false;
  const shared = required ?? hostContainerIds(spec);
  const defs = new Map(spec.containers.map((c) => [c.id, c]));
  for (const [id, c] of Object.entries(raw.containers)) {
    const def = defs.get(id);
    if (!def || def.authority !== 'host' || !isObj(c) || c.id !== id || !Array.isArray(c.slots) || !isInt(c.rev, 0, Number.MAX_SAFE_INTEGER)) return false;
    if (def.form === 'grid' ? c.slots.length !== def.size : c.slots.length > spec.items.length) return false;
    if (!c.slots.every((s) => s === null || isStack(s, spec))) return false;
  }
  if (!shared.every((id) => isObj((raw.containers as Record<string, unknown>)[id]))) return false;
  if (!Object.values(raw.seen).every((n) => isInt(n, 0, Number.MAX_SAFE_INTEGER)) || Object.keys(raw.acks).length > 256) return false;
  return Object.values(raw.acks).every((list) => Array.isArray(list) && list.length <= MAX_PENDING_INTENTS && list.every((a) => isObj(a) && isInt(a.seq, 1, Number.MAX_SAFE_INTEGER) && typeof a.ok === 'boolean' && Array.isArray(a.give) && a.give.every((s) => isStack(s, spec))));
}

/** Form eines Bescheids aus dem Netz. */
export function isValidSharedAck(spec: Pick<HudSpec, 'items'>, raw: unknown): raw is SharedAck {
  return (
    isObj(raw) &&
    typeof raw.by === 'string' &&
    isInt(raw.seq, 1, Number.MAX_SAFE_INTEGER) &&
    typeof raw.ok === 'boolean' &&
    Array.isArray(raw.give) &&
    raw.give.length <= 64 &&
    raw.give.every((s) => isStack(s, spec))
  );
}

/* ---------------------------------------------------------------- Gast ---------------------------------------------------------------- */

export interface PendingIntent {
  msg: PeerIntent;
  sentAt: number;
  /** Die Raumleitung hat ihn einmal als zu schnell abgelehnt (noch nicht angewendet). */
  busy?: boolean;
}

/** Sicht eines Gasts: bestätigter Stand der Raumleitung plus eigene offene Umschläge (für die Vorhersage). */
export interface SharedClient {
  confirmed: SharedState;
  pending: readonly PendingIntent[];
  seq: number;
}

export function createSharedClient(confirmed: SharedState): SharedClient {
  return { confirmed, pending: [], seq: 0 };
}

/** Vorhersage: bestätigter Stand mit allen eigenen offenen Umschlägen (in Reihenfolge) angewendet. */
export function predictShared(client: SharedClient, defs: readonly ItemDef[], spec: HudSpec): SharedState {
  let state = client.confirmed;
  for (const p of client.pending) state = applyPeerIntent(state, defs, spec, p.msg).state;
  return state;
}

/**
 * Bereitet einen Vorschlag eines Gasts vor: Was aus eigenen Behältern hinüber soll, wird zum Mitgebrachten (`carry`), und
 * der Vorschlag verweist auf Platz 0 der Hand. Gibt außerdem die eigenen Behälter ohne das Mitgebrachte zurück.
 */
export function preparePeerIntent(
  intent: HudIntent,
  local: Containers,
  defs: readonly ItemDef[],
  spec: Pick<HudSpec, 'containers'>,
): { intent: HudIntent; carry: ItemStack[]; local: Containers } | { ok: false; reason: IntentRefusal } {
  const locals = new Set(localContainerIds(spec));
  const pickFrom = (ref: SlotRef, count?: number): { stack: ItemStack; local: Containers } | null => {
    const c = local[ref.container];
    const s = c?.slots[ref.index];
    if (!c || !s) return null;
    const n = count === undefined ? s.count : Math.min(count, s.count);
    if (n < 1) return null;
    const taken = removeItems([c], s.item, n, s.state);
    if (!taken) return null;
    return { stack: cloneStack(s, n), local: { ...local, [c.id]: taken[0]! } };
  };
  if ((intent.type === 'move' || intent.type === 'quick' || intent.type === 'drop') && locals.has(intent.from.container)) {
    const picked = pickFrom(intent.from, intent.count);
    if (!picked) return { ok: false, reason: 'empty' };
    const from = { container: intent.from.container, index: 0 };
    const next: HudIntent = intent.type === 'move' ? { type: 'move', from, to: intent.to } : intent.type === 'quick' ? { type: 'quick', from } : { type: 'drop', from, count: picked.stack.count };
    return { intent: next, carry: [picked.stack], local: picked.local };
  }
  if (intent.type === 'move' && locals.has(intent.to.container)) {
    // Herausnehmen in einen eigenen Behälter: die Hand ist leer, das Ergebnis kommt mit dem Bescheid.
    return { intent: { ...intent, to: { container: intent.to.container, index: 0 } }, carry: [], local };
  }
  if (intent.type === 'craft' && intent.from.some((id) => locals.has(id))) return { ok: false, reason: 'forbidden' };
  return { intent, carry: [], local };
}

/** Gast: legt einen neuen Umschlag an (Nummer, `base` aus der Vorhersage) und merkt ihn sich für Vorhersage und Wiederholung. */
export function submitShared(
  client: SharedClient,
  defs: readonly ItemDef[],
  spec: HudSpec,
  me: string,
  intent: HudIntent,
  carry: readonly ItemStack[],
  nowMs: number,
): { client: SharedClient; msg: PeerIntent } | { ok: false; reason: IntentRefusal } {
  if (client.pending.length >= MAX_PENDING_INTENTS) return { ok: false, reason: 'busy' };
  const predicted = predictShared(client, defs, spec);
  const seq = Math.max(client.seq, client.confirmed.seen[me] ?? 0) + 1;
  const base: Record<ContainerId, number> = {};
  const shared = new Set(hostContainerIds(spec));
  const touched = touchedContainers(spec, intent);
  for (const [id, rev] of Object.entries(baseOf(predicted.containers))) if (shared.has(id) && touched.includes(id)) base[id] = rev;
  const msg: PeerIntent = carry.length > 0 ? { env: { seq, by: me, base, intent }, carry: carry.map((s) => cloneStack(s)) } : { env: { seq, by: me, base, intent } };
  const valid = validateIntentFromPeer(spec, msg, me);
  if (!valid.ok) return valid;
  // Lehnt schon die eigene Vorhersage ab, geht nichts hinaus (spart Nachrichten; die Raumleitung entschiede genauso).
  const local = applyPeerIntent(predicted, defs, spec, msg);
  if (!local.ack.ok) return { ok: false, reason: local.ack.reason ?? 'unknown' };
  return { client: { ...client, seq, pending: [...client.pending, { msg, sentAt: nowMs }] }, msg };
}

/**
 * Gast: übernimmt einen Stand der Raumleitung (Abgleich oder Snapshot). Offene Umschläge, die die Raumleitung schon gesehen
 * hat, fallen weg; für eigene kommt der Bescheid zurück (mit `give` für die eigenen Behälter). Die Vorhersage rechnet danach
 * neu – eine Ablehnung nimmt die Vorhersage so von selbst zurück.
 */
export function receiveShared(client: SharedClient, sync: SharedSync, me: string): { client: SharedClient; acks: SharedAck[] } {
  const seen = sync.state.seen[me] ?? 0;
  const done = (seq: number) => handled(sync.state, me, seq);
  const acks: SharedAck[] = [];
  const pending: PendingIntent[] = [];
  for (const p of client.pending) {
    const ack = sync.ack && sync.ack.by === me && sync.ack.seq === p.msg.env.seq ? sync.ack : ackOf(sync.state, me, p.msg.env.seq);
    if (ack && !(ack.reason === 'busy' && !done(p.msg.env.seq))) {
      acks.push(ack.invalid ? { ...ack, give: (p.msg.carry ?? []).map((c) => cloneStack(c)) } : ack);
      continue;
    }
    // Bearbeitet, aber der Bescheid ist überschrieben: Die Wirkung steckt schon im Stand, nichts zurück.
    // Ein nie angekommener Umschlag bleibt offen und geht erneut hinaus.
    if (!ack && done(p.msg.env.seq)) continue;
    // Zu schnell abgelehnt: gilt als nicht gesehen und geht beim nächsten `resendShared` erneut hinaus.
    pending.push(ack?.reason === 'busy' ? { ...p, sentAt: 0, busy: true } : p);
  }
  return { client: { ...client, confirmed: sync.state, pending, seq: Math.max(client.seq, seen) }, acks };
}

/** Gast: Umschläge, die länger als `afterMs` ohne Bescheid sind, erneut schicken (gleiche Nummer; doppelt wirkt nichts). */
export function resendShared(client: SharedClient, nowMs: number, afterMs = PEER_RESEND_MS): { client: SharedClient; msgs: PeerIntent[] } {
  const msgs: PeerIntent[] = [];
  const pending = client.pending.map((p) => {
    if (nowMs - p.sentAt < afterMs) return p;
    msgs.push(p.msg);
    return { ...p, sentAt: nowMs };
  });
  return msgs.length === 0 ? { client, msgs } : { client: { ...client, pending }, msgs };
}

/** Gast: legt zurückgegebene Stapel (`SharedAck.give`) in die eigenen Behälter; was nicht passt, steht in `rest`. */
export function receiveGive(local: Containers, defs: readonly ItemDef[], into: readonly ContainerId[], give: readonly ItemStack[]): { local: Containers; rest: ItemStack[] } {
  const list = into.map((id) => local[id]).filter((c): c is Container => Boolean(c));
  if (list.length === 0 || give.length === 0) return { local, rest: give.map((s) => cloneStack(s)) };
  const added = addStacks(list, defs, give);
  const out: Record<ContainerId, Container> = { ...local };
  for (const c of added.containers) out[c.id] = c;
  return { local: out, rest: added.rest };
}

/** Für Tests und die Raumleitung selbst: eigener Vorschlag der Raumleitung (wie ein Gast, aber sofort entschieden). */
export function hostOwnIntent(state: SharedState, defs: readonly ItemDef[], spec: HudSpec, me: string, intent: HudIntent, carry: readonly ItemStack[] = []): { state: SharedState; ack: SharedAck; events: HudEvent[] } {
  const seq = (state.seen[me] ?? 0) + 1;
  const base: Record<ContainerId, number> = {};
  for (const id of intentContainers(intent)) if (state.containers[id]) base[id] = state.containers[id]!.rev;
  return applyPeerIntent(state, defs, spec, carry.length > 0 ? { env: { seq, by: me, base, intent }, carry: [...carry] } : { env: { seq, by: me, base, intent } });
}

/** Raumleitung: lässt die Warteschlange des geteilten Stands laufen (Ergebnisse landen in geteilten Behältern). */
export function runSharedQueue(state: SharedState, defs: readonly ItemDef[], spec: HudSpec, dt: number): { state: SharedState; events: HudEvent[]; changed: boolean } {
  if (!state.queue || state.queue.jobs.length === 0) return { state, events: [], changed: false };
  const run = runCraftQueue(state.containers, defs, spec, state.queue, dt);
  const changed = run.containers !== state.containers || run.events.length > 0;
  return { state: { ...state, containers: run.containers, queue: run.queue }, events: run.events, changed };
}
