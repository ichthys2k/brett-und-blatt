import { createContainer, type Container, type HudIntent } from '@brett-und-blatt/hud/light';
import type { ClientMessage, ServerMessage, TradeClientAction, TradeLine, TradeView } from '@brett-und-blatt/online';
import { BEUTEL_ID, KLOETZCHEN_HUD, TAUSCH_ABLAGE_ID } from './hud';
import type { GrantLog } from './kreisKiste';

/*
 * Tauschfenster auf der Client-Seite (Item-System C, #2041). Gebucht wird allein am Server (`packages/online/src/worldTrade.ts`):
 * - Anbieten: Die Menge geht zuerst aus dem Beutel, dann folgt der Vorgang mit Kennung; bei Ablehnung kommt sie zurück. Ohne Antwort
 *   wird dieselbe Kennung erneut geschickt (der Server bucht nie doppelt); beim Verlassen gehen unbeantwortete Angebote zurück.
 * - Zurücknehmen, Abbruch, Ablehnung, Weggehen und der Abschluss selbst kommen als Anteile (`grants`): gutschreiben, mit `ack`
 *   bestätigen; schon gutgeschriebene Kennungen (auch nach Neuladen, `GrantLog`) werden nur noch bestätigt.
 * Nie Freitext: nur Kennungen von Gegenständen, Zahlen und feste Knöpfe.
 */

export const TAUSCH_RESEND_MS = 1500;
export const TAUSCH_PENDING_MAX = 12;
const GRANT_LOG_MAX = 64;

export type TradeMessage = Extract<ServerMessage, { type: 'worldTrade' }>;

export const TAUSCH_REFUSALS: Record<string, string> = {
  off: 'Tauschen ist hier nicht möglich.',
  busy: 'Einer von euch tauscht gerade schon.',
  far: 'Stellt euch näher zusammen (höchstens fünf Schritte).',
  self: 'Das geht nur mit anderen.',
  notThere: 'Diese Person ist gerade nicht da.',
  noTrade: 'Der Tausch läuft nicht mehr.',
  stage: 'Jetzt kann nichts mehr geändert werden.',
  full: 'Mehr passt nicht in die Ablage.',
  missing: 'Das geht so nicht.',
  tooFast: 'Etwas langsamer, bitte.',
  dayLimit: 'Für heute sind es genug Tausche.',
  empty: 'Beide müssen etwas anbieten.',
};

export function localStorageTradeLog(key = 'brett-und-blatt:welt:kloetzchenland:tausch-anteile'): GrantLog {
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

export interface TauschHooks {
  send: (message: ClientMessage) => void;
  credit: (item: string, count: number) => void;
  notice?: (text: string) => void;
  grantLog?: GrantLog;
}

export class TauschClient {
  view: TradeView | null = null;
  private pending = new Map<string, { action: TradeClientAction; sentAt: number }>();
  private counter = 0;
  private booked: string[];
  private readonly hooks: TauschHooks;
  private readonly rand: () => number;

  constructor(hooks: TauschHooks, rand: () => number = Math.random) {
    this.hooks = hooks;
    this.rand = rand;
    this.booked = hooks.grantLog?.load() ?? [];
  }

  private op(): string {
    this.counter += 1;
    return `x${this.counter.toString(36)}${Math.floor(this.rand() * 36 ** 6).toString(36).padStart(6, '0')}`;
  }

  canSubmit(): boolean {
    return this.pending.size < TAUSCH_PENDING_MAX;
  }

  private submit(action: TradeClientAction, now: number): boolean {
    if (!this.canSubmit()) return false;
    const op = this.op();
    this.pending.set(op, { action, sentAt: now });
    this.hooks.send({ type: 'worldTrade', op, action });
    return true;
  }

  invite(to: string, now: number) { return this.submit({ act: 'invite', to }, now); }
  accept(now: number) { return this.submit({ act: 'accept' }, now); }
  decline(now: number) { return this.submit({ act: 'decline' }, now); }
  confirm(now: number) { return this.submit({ act: 'confirm' }, now); }
  cancel(now: number) { return this.submit({ act: 'cancel' }, now); }
  /** Anbieten: der Aufrufer hat die Menge schon aus dem Beutel genommen. */
  offer(item: string, count: number, now: number) { return this.submit({ act: 'offer', item, count }, now); }
  withdraw(item: string, count: number, now: number) { return this.submit({ act: 'withdraw', item, count }, now); }

  sync(): void {
    this.hooks.send({ type: 'worldTrade', op: this.op(), action: { act: 'sync' } });
  }

  receive(msg: TradeMessage): void {
    if (msg.view) this.view = msg.view;
    const r = msg.result;
    if (r) {
      const p = this.pending.get(r.op);
      if (p) {
        this.pending.delete(r.op);
        if (!r.ok) {
          if (p.action.act === 'offer') this.hooks.credit(p.action.item, p.action.count);
          this.hooks.notice?.(TAUSCH_REFUSALS[r.why] ?? 'Das ging nicht.');
        }
      }
    }
    for (const g of msg.grants ?? []) {
      if (!this.booked.includes(g.op)) {
        this.booked.push(g.op);
        this.booked = this.booked.slice(-GRANT_LOG_MAX);
        this.hooks.grantLog?.save(this.booked);
        this.hooks.credit(g.item, g.count);
      }
      this.hooks.send({ type: 'worldTrade', op: this.op(), action: { act: 'ack', grant: g.op } });
    }
    if ((msg.grants ?? []).length > 0) this.hooks.notice?.('Etwas liegt wieder in deinem Beutel.');
  }

  tick(now: number): void {
    for (const [op, p] of this.pending) {
      if (now - p.sentAt < TAUSCH_RESEND_MS) continue;
      p.sentAt = now;
      this.hooks.send({ type: 'worldTrade', op, action: p.action });
    }
  }

  /** Raum verlassen: unbeantwortete Angebote gehen zurück in den Beutel. */
  dispose(): void {
    for (const p of this.pending.values()) if (p.action.act === 'offer') this.hooks.credit(p.action.item, p.action.count);
    this.pending.clear();
    this.view = null;
  }
}

/** Behälter der eigenen Ablage aus dem Stand des Servers (nur zur Anzeige im Fenster). */
export function containerOfTausch(lines: readonly TradeLine[] | undefined): Container {
  const def = KLOETZCHEN_HUD.containers.find((c) => c.id === TAUSCH_ABLAGE_ID)!;
  const c = createContainer(def, { kind: 'world' });
  (lines ?? []).forEach((l, i) => {
    if (l.count > 0 && i < c.slots.length) c.slots[i] = { item: l.item, count: l.count };
  });
  return c;
}

export type TauschStep = { kind: 'offer'; item: string; count: number } | { kind: 'withdraw'; item: string; count: number };

/** Übersetzt einen Zugvorschlag des Fensters in einen Schritt des Tauschs. */
export function tauschStepOf(intent: HudIntent, beutel: Container, ablage: Container): TauschStep | null {
  if (intent.type !== 'move' && intent.type !== 'quick') return null;
  const from = intent.from;
  if (from.container === BEUTEL_ID) {
    const stack = beutel.slots[from.index];
    return stack ? { kind: 'offer', item: stack.item, count: Math.min(intent.count ?? stack.count, stack.count) } : null;
  }
  if (from.container === TAUSCH_ABLAGE_ID) {
    const stack = ablage.slots[from.index];
    return stack ? { kind: 'withdraw', item: stack.item, count: Math.min(intent.count ?? stack.count, stack.count) } : null;
  }
  return null;
}

/*
 * Wertwaage: nur ein Hinweis, kein Preis und keine Währung. Die Gewichte ergeben sich aus den festen Kursen der Bewohner
 * (`bewohner.ts`: 4 Sand = 2 Glas, 1 Holz = 4 Planken, 4 Laub = 2 Zweige, 2 Erde + 1 Pflaster = 2 Backstein) und der Seltenheit
 * (Erz, Brezel); Unbekanntes zählt als Grundstoff (1) bzw. Gebasteltes (3). Die Waage hält niemanden auf: bei stark ungleichem
 * Tausch erscheint nur ein Hinweis, der Server prüft nichts davon.
 */
const GEWICHT: Readonly<Record<string, number>> = {
  gras: 1, erde: 1, stein: 1, laub: 1, sand: 1, schnee: 1, pflaster: 1, zweig: 2, holz: 4, planken: 1, backstein: 2, glas: 2, erz: 6,
  kaktus: 2, brezel: 8, leuchtstein: 8, gluehpilz: 6, pilz: 4, werkbank: 6, kiste: 5,
};

export const gewichtOf = (item: string, category?: string): number => GEWICHT[item] ?? (category === 'natur' ? 1 : 3);

export type TauschWaage = { mine: number; theirs: number; level: 'gleich' | 'etwas' | 'stark' };

export function waage(mine: readonly TradeLine[], theirs: readonly TradeLine[]): TauschWaage {
  const sum = (l: readonly TradeLine[]) => l.reduce((n, x) => n + gewichtOf(x.item) * x.count, 0);
  const a = sum(mine);
  const b = sum(theirs);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  const level = hi - lo <= 4 || hi <= lo * 1.5 ? 'gleich' : hi <= lo * 3 ? 'etwas' : 'stark';
  return { mine: a, theirs: b, level };
}
