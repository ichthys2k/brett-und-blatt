import {
  WORLD_SENDER,
  applyIntent,
  beutelToContainer,
  containerToBeutel,
  createContainer,
  createSharedClient,
  createSharedState,
  hostOwnIntent,
  hostReceive,
  isValidSharedState,
  predictShared,
  preparePeerIntent,
  receiveShared,
  resendShared,
  submitShared,
  type Container,
  type HudIntent,
  type IntentBudget,
  type IntentRefusal,
  type ItemStack,
  type PeerIntent,
  type SharedClient,
  type SharedState,
  type SharedSync,
} from '@brett-und-blatt/hud/light';
import { BEUTEL_ID, KISTE_ID, KLOETZCHEN_HUD, KLOETZCHEN_ITEMS } from './hud';
import type { Beutel } from './kreislauf';

/*
 * Gemeinsame Kiste im Raum (HUD H4 #1807, Abschnitt 2.5): ein Behälter mit `authority: 'host'`. Die Raumleitung entscheidet
 * über jede Änderung, Gäste schicken Umschläge (`kiste-zug`) und sehen sofort die Vorhersage; die Raumleitung schickt allen
 * den neuen Stand (`kiste`). Nachzügler bekommen die Kiste im Snapshot der Welt. Was ein Gast aus seinem Beutel hineinlegt,
 * reist als `carry` mit; zurück kommt, was nicht passte (bzw. beim Herausnehmen die genommenen Dinge).
 *
 * Frei von React und DOM: Die Bühne verbindet den Transport (`attach`), die Oberfläche liest `view()` und meldet Wünsche mit
 * `submit()`. Die Raumleitung speichert die Kiste auf ihrem Gerät (Weltstand), damit nichts verloren geht, wenn der Raum endet.
 */

export const KISTE_STORAGE_KEY = 'brett-und-blatt:welt:kloetzchenland:kiste';

/** Netz-Ereignisse der Kiste (Teil von `KloetzchenNetEvent`). */
export type KisteNetEvent = { type: 'kiste-zug'; msg: PeerIntent; by: string } | { type: 'kiste'; sync: SharedSync; by: string };

/** Was die Kiste vom Transport braucht (`MeshHostTransport` erfüllt das). */
export interface KisteTransport {
  readonly isHost: boolean;
  readonly hostMemberId: string | null;
  readonly localMemberId: string;
  sendEvent(event: KisteNetEvent): void;
  sendEventTo(memberId: string, event: KisteNetEvent): void;
}

export interface KisteDiagnostics {
  role: 'aus' | 'raumleitung' | 'gast';
  rev: number;
  slots: (ItemStack | null)[];
  pending: number;
  confirmedRev: number;
}

export function emptyKiste(): Container {
  const def = KLOETZCHEN_HUD.containers.find((c) => c.id === KISTE_ID)!;
  return createContainer(def, { kind: 'world' });
}

export function parseStoredKiste(raw: string | null | undefined): SharedState {
  const fresh = createSharedState({ [KISTE_ID]: emptyKiste() });
  if (!raw) return fresh;
  try {
    const parsed = JSON.parse(raw) as unknown;
    const state = { containers: { [KISTE_ID]: parsed }, seen: {}, acks: {} };
    return isValidSharedState(KLOETZCHEN_HUD, state) ? (state as SharedState) : fresh;
  } catch {
    return fresh;
  }
}

export function isValidKisteEvent(ev: Record<string, unknown>, senderId: string, hostMemberId: string | null): boolean {
  if (ev.type === 'kiste-zug') {
    // Die genaue Prüfung (`validateIntentFromPeer`) macht die Raumleitung beim Anwenden.
    return typeof ev.msg === 'object' && ev.msg !== null && !Array.isArray(ev.msg);
  }
  if (ev.type === 'kiste') {
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    const sync = ev.sync as Record<string, unknown> | null;
    return typeof sync === 'object' && sync !== null && isValidSharedState(KLOETZCHEN_HUD, sync.state);
  }
  return false;
}

/** Ergebnis eines eigenen Wunsches: neuer Beutel (ohne Mitgebrachtes) bzw. Ablehnung. */
export type KisteSubmit = { ok: true; beutel: Beutel } | { ok: false; reason: IntentRefusal };

export interface KisteNet {
  /** Kiste wie sie die Oberfläche zeigt (Vorhersage beim Gast), `null` ohne Raum. */
  view(): Container | null;
  subscribe(listener: () => void): () => void;
  attach(transport: KisteTransport | null): void;
  /** Rolle neu bestimmen (Host-Wechsel); bei neuer Raumleitung geht der Stand an alle. */
  hostChanged(): void;
  receive(from: string, ev: KisteNetEvent): void;
  snapshotState(): SharedState | undefined;
  receiveSnapshot(raw: unknown): void;
  submit(intent: HudIntent, beutel: Beutel): KisteSubmit;
  /** Zeitgeber: offene Umschläge ohne Bescheid erneut schicken. */
  tick(nowMs: number): void;
  diagnostics(): KisteDiagnostics;
  /** Ein Bescheid gab etwas zurück (Rest oder Genommenes): in den Beutel legen. */
  onGive: ((stacks: ItemStack[], ok: boolean, reason?: IntentRefusal) => void) | null;
}

export interface KisteNetOptions {
  /** Ratenbremse der Raumleitung je Gast (`WorldMessageBudget`). */
  budget?: IntentBudget;
  load?: () => string | null;
  save?: (raw: string) => void;
  now?: () => number;
}

export function createKisteNet(options: KisteNetOptions = {}): KisteNet {
  const now = options.now ?? (() => Date.now());
  const listeners = new Set<() => void>();
  let transport: KisteTransport | null = null;
  let host: SharedState | null = null;
  let client: SharedClient | null = null;
  let cachedView: Container | null = null;

  const emit = () => {
    const state = host ?? (client ? predictShared(client, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD) : null);
    cachedView = state?.containers[KISTE_ID] ?? null;
    for (const l of listeners) l();
  };
  const persist = () => {
    if (host && options.save) options.save(JSON.stringify(host.containers[KISTE_ID]));
  };
  const broadcast = (sync: SharedSync) => {
    if (!transport) return;
    transport.sendEvent({ type: 'kiste', sync, by: transport.localMemberId });
  };
  const becomeHost = () => {
    // Neue Raumleitung: der zuletzt bestätigte Stand gilt (bei der ersten Raumleitung der gespeicherte).
    const base = client?.confirmed ?? parseStoredKiste(options.load?.() ?? null);
    const pending = client?.pending ?? [];
    host = base;
    client = null;
    // Eigene offene Umschläge wendet die neue Raumleitung selbst an (nichts geht verloren).
    for (const p of pending) {
      const r = hostReceive(host, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, p.msg.env.by, p.msg);
      host = r.state;
      if (r.sync?.ack && net.onGive && r.sync.ack.give.length > 0) net.onGive(r.sync.ack.give, r.sync.ack.ok, r.sync.ack.reason);
    }
    persist();
    broadcast({ state: host });
  };
  const becomeGuest = () => {
    client = createSharedClient(host ?? client?.confirmed ?? createSharedState({ [KISTE_ID]: emptyKiste() }));
    host = null;
  };

  const net: KisteNet = {
    onGive: null,
    view: () => cachedView,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    attach(next) {
      transport = next;
      if (!next) {
        host = null;
        client = null;
      } else if (next.isHost) becomeHost();
      else becomeGuest();
      emit();
    },
    hostChanged() {
      if (!transport) return;
      if (transport.isHost && !host) becomeHost();
      else if (!transport.isHost && host) becomeGuest();
      else if (!transport.isHost && client) {
        // Neue Raumleitung: offene Umschläge gleich an sie schicken (gleiche Nummer, doppelt wirkt nichts).
        const target = transport.hostMemberId;
        if (target) for (const p of client.pending) transport.sendEventTo(target, { type: 'kiste-zug', msg: p.msg, by: transport.localMemberId });
      }
      emit();
    },
    receive(from, ev) {
      if (!transport) return;
      if (ev.type === 'kiste-zug' && host) {
        const r = hostReceive(host, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, from, ev.msg, { ...(options.budget ? { budget: options.budget } : {}), nowMs: now() });
        if (!r.sync) return;
        const changed = r.state !== host;
        host = r.state;
        if (changed) persist();
        broadcast(r.sync);
        emit();
        return;
      }
      if (ev.type === 'kiste' && client) {
        const r = receiveShared(client, ev.sync, transport.localMemberId);
        client = r.client;
        for (const ack of r.acks) if (ack.give.length > 0 || !ack.ok) net.onGive?.(ack.give, ack.ok, ack.reason);
        emit();
      }
    },
    snapshotState: () => host ?? undefined,
    receiveSnapshot(raw) {
      if (!client || !isValidSharedState(KLOETZCHEN_HUD, raw)) return;
      const r = receiveShared(client, { state: raw }, transport?.localMemberId ?? '');
      client = r.client;
      for (const ack of r.acks) if (ack.give.length > 0 || !ack.ok) net.onGive?.(ack.give, ack.ok, ack.reason);
      emit();
    },
    submit(intent, beutel) {
      if (!transport || (!host && !client)) return { ok: false, reason: 'unknown' };
      const me = transport.localMemberId;
      const local = { [BEUTEL_ID]: beutelToContainer(beutel, KLOETZCHEN_ITEMS, { id: BEUTEL_ID }) };
      const prepared = preparePeerIntent(intent, local, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD);
      if (!('intent' in prepared)) return prepared;
      const left = containerToBeutel(prepared.local[BEUTEL_ID]!, beutel) as Beutel;
      if (host) {
        const r = hostOwnIntent(host, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, me, prepared.intent, prepared.carry);
        if (!r.ack.ok) return { ok: false, reason: r.ack.reason ?? 'unknown' };
        host = r.state;
        persist();
        broadcast({ state: host, ack: r.ack });
        emit();
        // Was in der Hand der Raumleitung landet (Genommenes, Rest), kommt sofort in den Beutel.
        if (r.ack.give.length > 0) {
          const back = applyIntent({ [BEUTEL_ID]: beutelToContainer(left, KLOETZCHEN_ITEMS, { id: BEUTEL_ID }) }, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, {
            seq: 0,
            by: WORLD_SENDER,
            base: {},
            intent: { type: 'grant', to: [BEUTEL_ID], stacks: r.ack.give, reason: 'kiste' },
          });
          if (back.ok) return { ok: true, beutel: containerToBeutel(back.containers[BEUTEL_ID]!, left) as Beutel };
        }
        return { ok: true, beutel: left };
      }
      const sent = submitShared(client!, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, me, prepared.intent, prepared.carry, now());
      if (!('msg' in sent)) return sent;
      client = sent.client;
      const target = transport.hostMemberId;
      if (target) transport.sendEventTo(target, { type: 'kiste-zug', msg: sent.msg, by: me });
      emit();
      return { ok: true, beutel: left };
    },
    tick(nowMs) {
      if (!transport || !client || client.pending.length === 0) return;
      const r = resendShared(client, nowMs);
      client = r.client;
      const target = transport.hostMemberId;
      if (target) for (const msg of r.msgs) transport.sendEventTo(target, { type: 'kiste-zug', msg, by: transport.localMemberId });
    },
    diagnostics() {
      const view = cachedView;
      return {
        role: !transport ? 'aus' : host ? 'raumleitung' : 'gast',
        rev: view?.rev ?? 0,
        slots: view ? view.slots.map((s) => (s ? { ...s } : null)) : [],
        pending: client?.pending.length ?? 0,
        confirmedRev: (host ?? client?.confirmed)?.containers[KISTE_ID]?.rev ?? 0,
      };
    },
  };
  return net;
}
