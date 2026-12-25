import type { Container, HudIntent, IntentBudget, IntentRefusal, ItemStack } from '@brett-und-blatt/hud/light';
import { KISTENBLOCK_ID } from './hud';
import { createKisteNet, isKistePos, sharedStateOf, type KisteNet, type KisteNetEvent, type KisteSubmit, type KisteTransport } from './kiste';
import { containerOfSlots, kistenKeyOf, parseKistenKey, slotsOfContainer, type KisteSlots } from './kisten';
import type { Beutel } from './kreislauf';

/*
 * Kisten als Blöcke im Raum (3.C, #1843): je Ort (Schlüssel „x,y,z“) ein Behälter mit `authority: 'host'`. Jede Kiste ist
 * ein eigenes `KisteNet` (gleiche Regeln wie die gemeinsame Kiste des Raums, H4 #1807: Raumleitung entscheidet, Gäste
 * schicken Umschläge und sehen die Vorhersage, nichts geht verloren); dieser Verwalter legt sie bei Bedarf an und ordnet die
 * Ereignisse (`kiste-zug`, `kiste` mit `pos`) der richtigen zu. Höchstens `KISTEN_NET_MAX` Kisten gleichzeitig; ob an
 * einem Ort wirklich eine Kiste steht, prüft die Bühne vor `receive` (sie kennt die Welt).
 */

export const KISTEN_NET_MAX = 256;

export interface KistenNetOptions {
  /** Ratenbremse der Raumleitung je Gast (alle Kisten teilen sie). */
  budget?: IntentBudget;
  /** Inhalt aus dem Dokument (Raumleitung: gespeicherter Stand; Gast: Stand aus dem Schnappschuss). */
  load: (key: string) => KisteSlots | undefined;
  /** Der bestätigte Inhalt einer Kiste hat sich geändert: ins Dokument schreiben. */
  onChange?: (key: string, slots: KisteSlots) => void;
  now?: () => number;
}

export interface KistenNet {
  /** Inhalt wie ihn die Oberfläche zeigt (Vorhersage beim Gast); `null` ohne Raum. */
  view(key: string): Container | null;
  subscribe(listener: () => void): () => void;
  /** Zählt bei jeder Änderung hoch (für `useSyncExternalStore`). */
  version(): number;
  attach(transport: KisteTransport | null): void;
  hostChanged(): void;
  receive(from: string, ev: KisteNetEvent): void;
  /** Ein neuer Schnappschuss ins Dokument gekommen: Gäste gleichen ihre Kisten daran ab. */
  receiveSnapshot(): void;
  submit(key: string, intent: HudIntent, beutel: Beutel): KisteSubmit;
  tick(nowMs: number): void;
  /** Hat die Kiste (Raum) Inhalt? Fällt auf das Dokument zurück, solange es noch keine Verbindung gibt. */
  hasContent(key: string): boolean;
  /** Zurück an den eigenen Beutel (Rest, Genommenes, Ablehnung). */
  onGive: ((stacks: ItemStack[], ok: boolean, reason?: IntentRefusal) => void) | null;
  activeCount(): number;
}

export function createKistenNet(options: KistenNetOptions): KistenNet {
  const nets = new Map<string, KisteNet>();
  const listeners = new Set<() => void>();
  const unsubs = new Map<string, () => void>();
  let transport: KisteTransport | null = null;
  let version = 0;
  const notify = () => {
    version += 1;
    for (const l of listeners) l();
  };

  const rawOf = (key: string): string | null => {
    const slots = options.load(key);
    return slots ? JSON.stringify(containerOfSlots(slots)) : null;
  };

  const ensure = (key: string): KisteNet | null => {
    const known = nets.get(key);
    if (known) return known;
    const pos = parseKistenKey(key);
    if (!pos || !transport || nets.size >= KISTEN_NET_MAX) return null;
    const net = createKisteNet({
      containerId: KISTENBLOCK_ID,
      pos,
      ...(options.budget ? { budget: options.budget } : {}),
      load: () => rawOf(key),
      save: (raw) => {
        try {
          const c = JSON.parse(raw) as Container;
          options.onChange?.(key, slotsOfContainer(c));
        } catch {
          // unlesbar: nichts speichern
        }
      },
      ...(options.now ? { now: options.now } : {}),
    });
    net.onGive = (stacks, ok, reason) => api.onGive?.(stacks, ok, reason);
    unsubs.set(key, net.subscribe(notify));
    nets.set(key, net);
    net.attach(transport);
    // Gast: Stand aus dem Dokument (Schnappschuss) als bestätigter Stand übernehmen.
    const slots = options.load(key);
    if (net.diagnostics().role === 'gast' && slots) net.receiveSnapshot(sharedStateOf(containerOfSlots(slots)));
    return net;
  };

  const api: KistenNet = {
    onGive: null,
    view: (key) => nets.get(key)?.view() ?? null,
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    version: () => version,
    attach(next) {
      transport = next;
      if (!next) {
        for (const off of unsubs.values()) off();
        for (const net of nets.values()) net.attach(null);
        unsubs.clear();
        nets.clear();
      } else for (const net of nets.values()) net.attach(next);
      notify();
    },
    hostChanged() {
      for (const net of nets.values()) net.hostChanged();
    },
    receive(from, ev) {
      if (!transport || !isKistePos(ev.pos)) return;
      const key = kistenKeyOf(ev.pos);
      ensure(key)?.receive(from, ev);
      if (!transport.isHost) {
        const net = nets.get(key);
        // Gast: den bestätigten Stand ins eigene Dokument spiegeln (Abbau-Prüfung, nächster Besuch).
        if (net && net.diagnostics().pending === 0) options.onChange?.(key, slotsOfContainer(net.view()!));
      }
    },
    receiveSnapshot() {
      for (const [key, net] of nets) {
        const slots = options.load(key);
        if (net.diagnostics().role === 'gast' && slots) net.receiveSnapshot(sharedStateOf(containerOfSlots(slots)));
      }
    },
    submit(key, intent, beutel) {
      const net = ensure(key);
      if (!net) return { ok: false, reason: 'unknown' };
      return net.submit(intent, beutel);
    },
    tick(nowMs) {
      for (const net of nets.values()) net.tick(nowMs);
    },
    hasContent(key) {
      const view = nets.get(key)?.view();
      if (view) return view.slots.some((s) => s !== null);
      return (options.load(key) ?? []).some((s) => s !== null && s.count > 0);
    },
    activeCount: () => nets.size,
  };
  return api;
}

/** Was die Bühne von der Ansicht braucht: Netz (nur im Raum), Abfrage „hat Inhalt?“ und Öffnen des Fensters. */
export interface KistenAccess {
  net: KistenNet | null;
  /** Hält der Block an diesem Ort etwas (Kiste, Ofen, Ausbau)? (Dokument allein, Netz bzw. Server im Raum.) */
  hasContent(key: string): boolean;
  /** Warum der Block an diesem Ort stehen bleiben muss; `null`, wenn er abgebaut werden darf. */
  fullNotice(key: string, block: number): string | null;
  /** Öffnet das Fenster des Ofens an diesem Ort (#1802). */
  openOven(key: string, art: 'brennofen' | 'backofen'): void;
  /** Öffnet das Kistenfenster für diesen Ort. */
  open(key: string): void;
}
