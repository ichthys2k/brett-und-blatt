import { createContainer, type Container, type HudIntent } from '@brett-und-blatt/hud/light';
import type { ChestClientAction, ChestView, ClientMessage, ServerMessage } from '@brett-und-blatt/online';
import { BEUTEL_ID, KLOETZCHEN_HUD, KREIS_KISTE_ID } from './hud';
import { ITEM_KEYS, type Beutel } from './kreislauf';

/*
 * Kreiskiste auf der Client-Seite (Item-System B, #2040). Gebucht wird allein am Server (`packages/online/src/worldChest.ts`):
 * - Einlegen: Die Menge geht zuerst aus dem Beutel (`debitBeutel`), dann folgt der Vorgang mit Kennung; bei Ablehnung kommt sie
 *   zurück. Ohne Antwort wird dieselbe Kennung erneut geschickt (der Server bucht nie doppelt); beim Verlassen des Raums
 *   gehen unbeantwortete Einlagen zurück in den Beutel (lieber einmal zu viel im Beutel als etwas verloren).
 * - Entnehmen: Gutschrift in den Beutel erst bei `ok`, genau einmal je Kennung (`repeat` bucht nichts).
 * - Anteile aus „gleichmäßig aufteilen“: gutschreiben und mit `ack` bestätigen; schon gutgeschriebene Kennungen (auch nach
 *   Neuladen, `GrantLog`) werden nur noch bestätigt, nicht noch einmal gebucht.
 * Nie Freitext: nur Kennungen von Gegenständen, Zahlen und feste Rollen.
 */

export const KREIS_RESEND_MS = 1500;
export const KREIS_PENDING_MAX = 16;
const GRANT_LOG_MAX = 64;

export type ChestMessage = Extract<ServerMessage, { type: 'worldChest' }>;

/** Merkt gutgeschriebene Anteile über ein Neuladen hinweg (nur Kennungen). */
export interface GrantLog {
  load(): string[];
  save(list: string[]): void;
}

export function localStorageGrantLog(key = 'brett-und-blatt:welt:kloetzchenland:kreis-anteile'): GrantLog {
  return {
    load: () => {
      try {
        const raw = JSON.parse(window.localStorage.getItem(key) ?? '[]') as unknown;
        return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string').slice(-GRANT_LOG_MAX) : [];
      } catch {
        return [];
      }
    },
    save: (list) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(list.slice(-GRANT_LOG_MAX)));
      } catch {
        // Speicher gesperrt: gilt bis zum Neuladen
      }
    },
  };
}

interface Pending {
  action: ChestClientAction;
  sentAt: number;
}

export interface KreisKisteHooks {
  send: (message: ClientMessage) => void;
  /** Gutschrift in den Beutel (Entnahme, Anteil, Rückgabe). */
  credit: (item: string, count: number) => void;
  /** Meldet einen kurzen Hinweis (keine Zahlen für Druck, nur Gründe in Worten). */
  notice?: (text: string) => void;
  grantLog?: GrantLog;
}

/** Hinweise zu Ablehnungen, in Worten (nie Freitext vom Server). */
export const KREIS_REFUSALS: Record<string, string> = {
  locked: 'Die Leitung hat die Kreiskiste gesperrt.',
  role: 'Du darfst hier nur einlegen.',
  dropbox: 'Das ist eine Einwurfkiste: nur die Leitung entnimmt.',
  newcomer: 'Neue dürfen am Anfang nur einlegen.',
  limit: 'Das ist für diese Stunde genug.',
  full: 'Die Kreiskiste ist voll.',
  empty: 'Da liegt nichts mehr.',
  missing: 'Das geht so nicht.',
  notHost: 'Das darf nur die Leitung.',
  tooFew: 'Zum Aufteilen sind es zu wenige.',
  tooFast: 'Etwas langsamer, bitte.',
  notThere: 'Diese Person ist nicht mehr da.',
};

export class KreisKisteClient {
  view: ChestView | null = null;
  private pending = new Map<string, Pending>();
  private counter = 0;
  private booked: string[];
  private readonly hooks: KreisKisteHooks;
  private readonly rand: () => number;

  constructor(hooks: KreisKisteHooks, rand: () => number = Math.random) {
    this.hooks = hooks;
    this.rand = rand;
    this.booked = hooks.grantLog?.load() ?? [];
  }

  get pendingCount(): number {
    return this.pending.size;
  }

  private op(): string {
    this.counter += 1;
    return `k${this.counter.toString(36)}${Math.floor(this.rand() * 36 ** 6).toString(36).padStart(6, '0')}`;
  }

  private submit(action: ChestClientAction, now: number): string | null {
    if (this.pending.size >= KREIS_PENDING_MAX) return null;
    const op = this.op();
    this.pending.set(op, { action, sentAt: now });
    this.hooks.send({ type: 'worldChest', op, action });
    return op;
  }

  /** Einlegen: der Aufrufer hat die Menge schon aus dem Beutel genommen. `false`, wenn zu viel offen ist (dann nicht abziehen). */
  canSubmit(): boolean {
    return this.pending.size < KREIS_PENDING_MAX;
  }

  put(item: string, count: number, now: number): boolean {
    return this.submit({ act: 'put', item, count }, now) !== null;
  }

  take(slot: number, count: number, now: number): boolean {
    return this.submit({ act: 'take', slot, count }, now) !== null;
  }

  split(slot: number, now: number): boolean {
    return this.submit({ act: 'split', slot }, now) !== null;
  }

  setRole(member: string, role: 'put' | 'take', now: number): boolean {
    return this.submit({ act: 'role', member, role }, now) !== null;
  }

  setConfig(config: Extract<ChestClientAction, { act: 'config' }>['config'], now: number): boolean {
    return this.submit({ act: 'config', config }, now) !== null;
  }

  /** Nachricht des Servers einarbeiten. */
  receive(msg: ChestMessage): void {
    if (msg.view) this.view = msg.view;
    const r = msg.result;
    if (r) {
      const p = this.pending.get(r.op);
      // Nur eigene, noch offene Vorgänge zählen: eine fremde oder doppelte Antwort bucht nichts.
      if (p) {
        this.pending.delete(r.op);
        if (r.ok) {
          if (r.act === 'take' && !r.repeat && r.item && r.count) this.hooks.credit(r.item, r.count);
        } else {
          if (p.action.act === 'put') this.hooks.credit(p.action.item, p.action.count);
          this.hooks.notice?.(KREIS_REFUSALS[r.why] ?? 'Das ging nicht.');
        }
      }
    }
    for (const g of msg.grants ?? []) {
      if (!this.booked.includes(g.op)) {
        this.booked.push(g.op);
        this.booked = this.booked.slice(-GRANT_LOG_MAX);
        this.hooks.grantLog?.save(this.booked);
        this.hooks.credit(g.item, g.count);
        this.hooks.notice?.('Dein Anteil aus der Kreiskiste liegt im Beutel.');
      }
      this.hooks.send({ type: 'worldChest', op: this.op(), action: { act: 'ack', grant: g.op } });
    }
  }

  /** Unbeantwortete Vorgänge nach einer Weile mit derselben Kennung wiederholen. */
  tick(now: number): void {
    for (const [op, p] of this.pending) {
      if (now - p.sentAt < KREIS_RESEND_MS) continue;
      p.sentAt = now;
      this.hooks.send({ type: 'worldChest', op, action: p.action });
    }
  }

  /** Raum verlassen: unbeantwortete Einlagen gehen zurück in den Beutel. */
  dispose(): void {
    for (const p of this.pending.values()) if (p.action.act === 'put') this.hooks.credit(p.action.item, p.action.count);
    this.pending.clear();
    this.view = null;
  }
}

/** Behälter der Kreiskiste aus dem Stand des Servers (nur zur Anzeige im Fenster). */
export function containerOfKreis(view: ChestView | null): Container {
  const def = KLOETZCHEN_HUD.containers.find((c) => c.id === KREIS_KISTE_ID)!;
  const c = createContainer(def, { kind: 'world' });
  (view?.slots ?? []).forEach((s, i) => {
    if (s && s.count > 0 && i < c.slots.length) c.slots[i] = { item: s.item, count: s.count };
  });
  return c;
}

/** Nimmt `count` Stück aus dem Beutel; `null`, wenn so viel nicht da ist oder die Art unbekannt ist. */
export function debitBeutel(beutel: Beutel, item: string, count: number): Beutel | null {
  if (!(ITEM_KEYS as readonly string[]).includes(item) || !Number.isInteger(count) || count < 1) return null;
  const have = beutel[item as keyof Beutel] ?? 0;
  if (have < count) return null;
  const next: Beutel = { ...beutel, [item]: have - count };
  if (next[item as keyof Beutel] === 0) delete next[item as keyof Beutel];
  return next;
}

/** Übersetzt einen Zugvorschlag des Fensters in einen Schritt der Kreiskiste. */
export type KreisStep = { kind: 'put'; item: string; count: number } | { kind: 'take'; slot: number; count: number };

export function kreisStepOf(intent: HudIntent, beutel: Container, kiste: Container): KreisStep | null {
  if (intent.type !== 'move' && intent.type !== 'quick') return null;
  const from = intent.from;
  if (from.container === BEUTEL_ID) {
    const stack = beutel.slots[from.index];
    if (!stack) return null;
    return { kind: 'put', item: stack.item, count: Math.min(intent.count ?? stack.count, stack.count) };
  }
  if (from.container === KREIS_KISTE_ID) {
    const stack = kiste.slots[from.index];
    if (!stack) return null;
    return { kind: 'take', slot: from.index, count: Math.min(intent.count ?? stack.count, stack.count) };
  }
  return null;
}
