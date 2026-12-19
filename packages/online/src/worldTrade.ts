/*
 * Tauschfenster unter Freunden (Item-System, Vorhaben #2037, Etappe C #2041). Reine Logik ohne Anbieterbindung; der Raum
 * (`room.ts`) reicht Nachrichten durch und prüft Nähe und Kreis. Plan und Entscheidungen: `docs/spiele/item-system.md`.
 *
 * Regeln
 * - Nur in geschlossenen Welt-Räumen (privater Raum, Party, Klasse), nie in öffentlichen Welten, nie im Dorf, und nur hinter dem
 *   Schalter `welten-tausch` (`features.ts`). Nur per Einladung: A lädt B ein, B nimmt an oder lehnt ab. Beide stehen dabei höchstens
 *   `TRADE_RADIUS` Blöcke auseinander; wer sich danach über `TRADE_STAY_RADIUS` entfernt, bricht den Tausch ab (Raum prüft).
 * - Nichts liegt am Boden: Die Angebote stehen nur im Fenster. Der Server hält je Seite eine Ablage in Verwahrung. Der Client hat
 *   die Menge vorher aus seinem Beutel genommen (`offer`); zurück kommt sie nur als Anteil (`ChestGrant`), den der Client
 *   gutschreibt und mit `ack` quittiert (wie bei der Kreiskiste). Bei Abbruch, Weggehen, Ablehnung, Verbindungsverlust oder Ablauf
 *   geht jede Ablage als Anteil zurück an den, der sie eingelegt hat.
 * - Doppelbestätigung: In der Stufe `edit` drücken beide „Bereit“ (`confirm`). Jede Änderung eines Angebots setzt beide
 *   Bestätigungen zurück. Wenn beide bereit sind, folgt die Stufe `review` (zweites Prüffenster, keine Änderung möglich); dort
 *   bestätigen beide noch einmal, dann tauscht der Server in einem Schritt: je Seite entsteht ein Anteil für die andere Seite.
 * - Idempotent: jeder Schritt trägt eine Vorgangs-Kennung (`op`); Wiederholung liefert die erste Antwort (`repeat`) und bucht
 *   nichts doppelt. Ein Tausch entsteht genau einmal, weil er beim Abschluss aus der Liste verschwindet.
 * - Tageslimit: höchstens `TRADE_DAILY_MAX` abgeschlossene Tausche je Person und Tag (nur im Speicher des Raums).
 * - Verlauf: nur feste Bausteine (Art, Namen der beiden, Gegenstandskennungen, Zahlen), nie Freitext (`docs/jugendschutz.md`).
 */

import { CHEST_OP_PATTERN, isChestCount, isChestItem, type ChestGrant } from './worldChest';

export const TRADE_OP_PATTERN = CHEST_OP_PATTERN;
/** Höchstens so weit auseinander darf man eine Einladung schicken und annehmen (Blöcke, wie beim Aufheben). */
export const TRADE_RADIUS = 5;
/** Wer sich im laufenden Tausch weiter entfernt, bricht ihn ab (etwas großzügiger, damit kein Hin und Her entsteht). */
export const TRADE_STAY_RADIUS = 8;
export const TRADE_LINES_MAX = 6;
export const TRADE_STACK_MAX = 99;
export const TRADE_DAILY_MAX = 10;
export const TRADE_INVITE_MS = 60_000;
export const TRADE_IDLE_MS = 10 * 60_000;
export const TRADE_LOG_MAX = 40;
export const TRADE_VIEW_LOG = 10;
const OP_CACHE_MAX = 128;
const DAY_MS = 86_400_000;

export interface TradeLine {
  item: string;
  count: number;
}

export type TradeStage = 'invite' | 'edit' | 'review';

export type TradeAction =
  | { act: 'invite'; to: string }
  | { act: 'accept' }
  | { act: 'decline' }
  | { act: 'offer'; item: string; count: number }
  | { act: 'withdraw'; item: string; count: number }
  | { act: 'confirm' }
  | { act: 'cancel' };

export type TradeWhy =
  | 'off'
  | 'busy'
  | 'far'
  | 'self'
  | 'notThere'
  | 'noTrade'
  | 'stage'
  | 'full'
  | 'missing'
  | 'tooFast'
  | 'dayLimit'
  | 'empty';

export type TradeActName = TradeAction['act'] | 'ack' | 'sync';

export type TradeResult =
  | { op: string; ok: true; act: TradeActName; done?: true; repeat?: true }
  | { op: string; ok: false; act: TradeActName; why: TradeWhy; repeat?: true };

export type TradeLogKind = 'done' | 'cancelled' | 'declined' | 'expired';

/** Ein Schritt im Verlauf; alles feste Bausteine. */
export interface TradeLogEntry {
  at: number;
  kind: TradeLogKind;
  a: { id: string; name: string };
  b: { id: string; name: string };
  /** Was `a` hinlegte und was `b` hinlegte (bei `done`: so getauscht). */
  aGave: TradeLine[];
  bGave: TradeLine[];
}

/** Eintrag des Verlaufs aus Sicht eines Mitglieds. */
export interface TradeLogView {
  at: number;
  kind: TradeLogKind;
  partner: { id: string; name: string };
  gave: TradeLine[];
  got: TradeLine[];
}

export interface TradeStateView {
  id: string;
  partner: { id: string; name: string };
  stage: TradeStage;
  /** Die Einladung gilt mir (ich kann annehmen). */
  incoming: boolean;
  mine: TradeLine[];
  theirs: TradeLine[];
  myReady: boolean;
  theirReady: boolean;
  myFinal: boolean;
  theirFinal: boolean;
}

/** Zustand für einen Betrachter. */
export interface TradeView {
  trade: TradeStateView | null;
  /** Wie viele Tausche heute noch möglich sind. */
  left: number;
  log: TradeLogView[];
}

export interface TradeWho {
  id: string;
  name: string;
}

export interface TradeContext {
  now: number;
  /** Ist das Mitglied da (Welten-Teilnehmer, nicht ausgeblendet)? */
  present: (id: string) => boolean;
  /** Gewählter Name eines anwesenden Mitglieds. */
  nameOf: (id: string) => string;
  /** Entfernung in Blöcken zwischen zwei Mitgliedern; `null`, wenn eine Lage unbekannt ist. */
  distance: (a: string, b: string) => number | null;
}

interface Trade {
  id: string;
  a: TradeWho;
  b: TradeWho;
  stage: TradeStage;
  aLines: TradeLine[];
  bLines: TradeLine[];
  ready: { a: boolean; b: boolean };
  final: { a: boolean; b: boolean };
  at: number;
  touched: number;
}

export interface TradeSnapshot {
  grants: Record<string, ChestGrant[]>;
  counter: number;
  days: Record<string, { day: number; count: number }>;
}

export interface TradeOutcome {
  result: TradeResult;
  /** Mitglieder, deren Ansicht sich geändert hat. */
  touched: string[];
  grants: { memberId: string; grant: ChestGrant }[];
}

export const isTradeId = (v: unknown): v is string => typeof v === 'string' && /^t[a-z0-9]{1,10}$/.test(v);
export const isTradeGrantId = (v: unknown): v is string => typeof v === 'string' && /^y[a-z0-9]{1,8}$/.test(v);

const copy = (lines: readonly TradeLine[]): TradeLine[] => lines.map((l) => ({ ...l }));
const dayOf = (now: number) => Math.floor(now / DAY_MS);

export class TradeBook {
  private trades = new Map<string, Trade>();
  private byMember = new Map<string, string>();
  private grants = new Map<string, ChestGrant[]>();
  private ops = new Map<string, TradeResult>();
  private days = new Map<string, { day: number; count: number }>();
  private log: TradeLogEntry[] = [];
  private counter = 0;

  /** Läuft etwas oder muss etwas gesichert werden (für den Schnappschuss)? */
  get used(): boolean {
    return this.trades.size > 0 || this.grants.size > 0 || this.days.size > 0;
  }

  get open(): number {
    return this.trades.size;
  }

  private nextId(prefix: string): string {
    this.counter += 1;
    return `${prefix}${this.counter.toString(36)}`;
  }

  tradeOf(memberId: string): Trade | null {
    const id = this.byMember.get(memberId);
    return id ? (this.trades.get(id) ?? null) : null;
  }

  partnerOf(memberId: string): string | null {
    const t = this.tradeOf(memberId);
    return t ? (t.a.id === memberId ? t.b.id : t.a.id) : null;
  }

  private doneToday(memberId: string, now: number): number {
    const d = this.days.get(memberId);
    return d && d.day === dayOf(now) ? d.count : 0;
  }

  left(memberId: string, now: number): number {
    return Math.max(0, TRADE_DAILY_MAX - this.doneToday(memberId, now));
  }

  private remember(key: string, result: TradeResult): void {
    this.ops.set(key, result);
    while (this.ops.size > OP_CACHE_MAX) this.ops.delete(this.ops.keys().next().value as string);
  }

  private note(entry: TradeLogEntry): void {
    this.log.push(entry);
    while (this.log.length > TRADE_LOG_MAX) this.log.shift();
  }

  private giveBack(memberId: string, lines: readonly TradeLine[], out: { memberId: string; grant: ChestGrant }[]): void {
    for (const l of lines) {
      const grant: ChestGrant = { op: this.nextId('y'), item: l.item, count: l.count };
      this.grants.set(memberId, [...(this.grants.get(memberId) ?? []), grant]);
      out.push({ memberId, grant });
    }
  }

  /** Beendet einen Tausch ohne Abschluss: jede Ablage geht als Anteil zurück an den Einleger. */
  private close(t: Trade, kind: TradeLogKind, now: number, out: { memberId: string; grant: ChestGrant }[]): void {
    this.giveBack(t.a.id, t.aLines, out);
    this.giveBack(t.b.id, t.bLines, out);
    this.trades.delete(t.id);
    this.byMember.delete(t.a.id);
    this.byMember.delete(t.b.id);
    this.note({ at: now, kind, a: { ...t.a }, b: { ...t.b }, aGave: copy(t.aLines), bGave: copy(t.bLines) });
  }

  /** Einladungen und liegen gebliebene Tausche beenden; gibt die dabei entstandenen Anteile und die betroffenen Mitglieder zurück. */
  expire(now: number): { touched: string[]; grants: { memberId: string; grant: ChestGrant }[] } {
    const touched: string[] = [];
    const grants: { memberId: string; grant: ChestGrant }[] = [];
    for (const t of [...this.trades.values()]) {
      const limit = t.stage === 'invite' ? TRADE_INVITE_MS : TRADE_IDLE_MS;
      if (now - t.touched < limit) continue;
      this.close(t, 'expired', now, grants);
      touched.push(t.a.id, t.b.id);
    }
    return { touched, grants };
  }

  /** Das Mitglied ist weg (Verbindung abgebrochen, Raum verlassen, entfernt, zu weit entfernt): der Tausch endet, alles geht zurück. */
  abort(memberId: string, now: number): { touched: string[]; grants: { memberId: string; grant: ChestGrant }[] } {
    const t = this.tradeOf(memberId);
    if (!t) return { touched: [], grants: [] };
    const grants: { memberId: string; grant: ChestGrant }[] = [];
    this.close(t, 'cancelled', now, grants);
    return { touched: [t.a.id, t.b.id], grants };
  }

  /** Das Mitglied verlässt den Raum endgültig: laufender Tausch endet; was ihm noch zustand, verfällt mit ihm (nicht zustellbar). */
  removeMember(memberId: string, now: number): { touched: string[]; grants: { memberId: string; grant: ChestGrant }[] } {
    const out = this.abort(memberId, now);
    this.grants.delete(memberId);
    this.days.delete(memberId);
    const prefix = `${memberId}\u0000`;
    for (const k of this.ops.keys()) if (k.startsWith(prefix)) this.ops.delete(k);
    return { touched: out.touched, grants: out.grants.filter((g) => g.memberId !== memberId) };
  }

  /** Offene Anteile eines Mitglieds (zum erneuten Anbieten nach dem Wiedereintritt). */
  pendingGrants(memberId: string): ChestGrant[] {
    return [...(this.grants.get(memberId) ?? [])];
  }

  /** Das Mitglied hat den Anteil gutgeschrieben: erst jetzt gilt er als abgeliefert. */
  ackGrant(memberId: string, op: string): boolean {
    const list = this.grants.get(memberId);
    if (!list || !list.some((g) => g.op === op)) return false;
    const rest = list.filter((g) => g.op !== op);
    if (rest.length === 0) this.grants.delete(memberId);
    else this.grants.set(memberId, rest);
    return true;
  }

  /** Ansicht für ein Mitglied. */
  viewFor(memberId: string, now: number): TradeView {
    const t = this.tradeOf(memberId);
    let trade: TradeStateView | null = null;
    if (t) {
      const isA = t.a.id === memberId;
      const me = isA ? 'a' : 'b';
      const they = isA ? 'b' : 'a';
      trade = {
        id: t.id,
        partner: { ...(isA ? t.b : t.a) },
        stage: t.stage,
        incoming: t.stage === 'invite' && !isA,
        mine: copy(isA ? t.aLines : t.bLines),
        theirs: copy(isA ? t.bLines : t.aLines),
        myReady: t.ready[me],
        theirReady: t.ready[they],
        myFinal: t.final[me],
        theirFinal: t.final[they],
      };
    }
    const log: TradeLogView[] = [];
    for (const e of this.log) {
      const isA = e.a.id === memberId;
      if (!isA && e.b.id !== memberId) continue;
      const partner = isA ? e.b : e.a;
      const gave = isA ? e.aGave : e.bGave;
      const got = isA ? e.bGave : e.aGave;
      // Abgebrochen: nichts wurde getauscht, nur die eigenen Dinge kamen zurück.
      log.push({ at: e.at, kind: e.kind, partner: { ...partner }, gave: copy(gave), got: e.kind === 'done' ? copy(got) : [] });
    }
    return { trade, left: this.left(memberId, now), log: log.slice(-TRADE_VIEW_LOG) };
  }

  /** Ein Schritt, atomar. Dieselbe `op` desselben Mitglieds liefert die erste Antwort noch einmal (`repeat`). */
  act(op: string, who: TradeWho, action: TradeAction, ctx: TradeContext): TradeOutcome {
    const key = `${who.id}\u0000${op}`;
    const known = this.ops.get(key);
    if (known) return { result: { ...known, repeat: true }, touched: [], grants: [] };
    const grants: { memberId: string; grant: ChestGrant }[] = [];
    const finish = (result: TradeResult, touched: string[]): TradeOutcome => {
      this.remember(key, result);
      return { result, touched, grants };
    };
    const fail = (why: TradeWhy) => finish({ op, ok: false, act: action.act, why }, []);
    const ok = (touched: string[], done?: true) => finish({ op, ok: true, act: action.act, ...(done ? { done } : {}) }, touched);
    const { now } = ctx;
    const exp = this.expire(now);
    grants.push(...exp.grants);
    const extra = exp.touched;
    const t = this.tradeOf(who.id);

    switch (action.act) {
      case 'invite': {
        if (action.to === who.id) return fail('self');
        if (t || this.tradeOf(action.to)) return fail('busy');
        if (!ctx.present(action.to)) return fail('notThere');
        const d = ctx.distance(who.id, action.to);
        if (d === null || d > TRADE_RADIUS) return fail('far');
        if (this.left(who.id, now) < 1) return fail('dayLimit');
        const trade: Trade = {
          id: this.nextId('t'),
          a: { id: who.id, name: who.name },
          b: { id: action.to, name: ctx.nameOf(action.to) },
          stage: 'invite',
          aLines: [],
          bLines: [],
          ready: { a: false, b: false },
          final: { a: false, b: false },
          at: now,
          touched: now,
        };
        this.trades.set(trade.id, trade);
        this.byMember.set(who.id, trade.id);
        this.byMember.set(action.to, trade.id);
        return ok([who.id, action.to, ...extra]);
      }
      case 'accept': {
        if (!t || t.stage !== 'invite' || t.b.id !== who.id) return fail('noTrade');
        const d = ctx.distance(t.a.id, t.b.id);
        if (!ctx.present(t.a.id) || d === null || d > TRADE_RADIUS) return fail('far');
        if (this.left(who.id, now) < 1) return fail('dayLimit');
        t.stage = 'edit';
        t.touched = now;
        return ok([t.a.id, t.b.id, ...extra]);
      }
      case 'decline': {
        if (!t || t.stage !== 'invite' || t.b.id !== who.id) return fail('noTrade');
        this.close(t, 'declined', now, grants);
        return ok([t.a.id, t.b.id, ...extra]);
      }
      case 'cancel': {
        if (!t) return fail('noTrade');
        this.close(t, 'cancelled', now, grants);
        return ok([t.a.id, t.b.id, ...extra]);
      }
      case 'offer':
      case 'withdraw': {
        if (!t) return fail('noTrade');
        if (t.stage !== 'edit') return fail('stage');
        if (!isChestItem(action.item) || !isChestCount(action.count)) return fail('missing');
        const mineIsA = t.a.id === who.id;
        const lines = mineIsA ? t.aLines : t.bLines;
        const at = lines.findIndex((l) => l.item === action.item);
        if (action.act === 'offer') {
          if (at < 0 && lines.length >= TRADE_LINES_MAX) return fail('full');
          if (at >= 0 && lines[at]!.count + action.count > TRADE_STACK_MAX) return fail('full');
          if (at >= 0) lines[at]!.count += action.count;
          else lines.push({ item: action.item, count: action.count });
        } else {
          if (at < 0 || lines[at]!.count < action.count) return fail('missing');
          lines[at]!.count -= action.count;
          if (lines[at]!.count <= 0) lines.splice(at, 1);
          this.giveBack(who.id, [{ item: action.item, count: action.count }], grants);
        }
        // Jede Änderung setzt beide Bestätigungen zurück.
        t.ready = { a: false, b: false };
        t.touched = now;
        return ok([t.a.id, t.b.id, ...extra]);
      }
      case 'confirm': {
        if (!t || t.stage === 'invite') return fail('noTrade');
        if (t.aLines.length === 0 || t.bLines.length === 0) return fail('empty');
        const me = t.a.id === who.id ? 'a' : 'b';
        t.touched = now;
        if (t.stage === 'edit') {
          t.ready[me] = true;
          if (t.ready.a && t.ready.b) {
            t.stage = 'review';
            t.ready = { a: false, b: false };
            t.final = { a: false, b: false };
          }
          return ok([t.a.id, t.b.id, ...extra]);
        }
        t.final[me] = true;
        if (!(t.final.a && t.final.b)) return ok([t.a.id, t.b.id, ...extra]);
        // Beide haben zweimal bestätigt: tauschen. Tageslimit zuletzt prüfen; sonst geht alles zurück.
        if (this.left(t.a.id, now) < 1 || this.left(t.b.id, now) < 1) {
          this.close(t, 'cancelled', now, grants);
          return finish({ op, ok: false, act: 'confirm', why: 'dayLimit' }, [t.a.id, t.b.id, ...extra]);
        }
        this.giveBack(t.b.id, t.aLines, grants);
        this.giveBack(t.a.id, t.bLines, grants);
        this.trades.delete(t.id);
        this.byMember.delete(t.a.id);
        this.byMember.delete(t.b.id);
        for (const id of [t.a.id, t.b.id]) {
          const day = dayOf(now);
          const d = this.days.get(id);
          this.days.set(id, d && d.day === day ? { day, count: d.count + 1 } : { day, count: 1 });
        }
        this.note({ at: now, kind: 'done', a: { ...t.a }, b: { ...t.b }, aGave: copy(t.aLines), bGave: copy(t.bLines) });
        return ok([t.a.id, t.b.id, ...extra], true);
      }
    }
  }

  toJSON(): TradeSnapshot {
    // Laufende Tausche werden wie abgebrochen gesichert: die Ablagen stehen als Anteile für die Einleger bereit.
    const grants = new Map<string, ChestGrant[]>([...this.grants].map(([k, v]) => [k, v.map((g) => ({ ...g }))]));
    let counter = this.counter;
    for (const t of this.trades.values()) {
      for (const [id, lines] of [[t.a.id, t.aLines], [t.b.id, t.bLines]] as const) {
        for (const l of lines) {
          counter += 1;
          grants.set(id, [...(grants.get(id) ?? []), { op: `y${counter.toString(36)}`, item: l.item, count: l.count }]);
        }
      }
    }
    return { grants: Object.fromEntries(grants), counter, days: Object.fromEntries([...this.days].map(([k, v]) => [k, { ...v }])) };
  }

  static restore(raw: unknown): TradeBook {
    const book = new TradeBook();
    if (!raw || typeof raw !== 'object') return book;
    const r = raw as Partial<TradeSnapshot>;
    try {
      if (typeof r.counter === 'number' && Number.isInteger(r.counter) && r.counter >= 0) book.counter = r.counter;
      for (const [id, list] of Object.entries(r.grants ?? {})) {
        if (id.length > 40 || !Array.isArray(list)) continue;
        const clean = list.filter((g) => g && isTradeGrantId(g.op) && isChestItem(g.item) && isChestCount(g.count)).map((g) => ({ op: g.op, item: g.item, count: g.count }));
        if (clean.length > 0) book.grants.set(id, clean);
      }
      for (const [id, d] of Object.entries(r.days ?? {})) {
        if (id.length <= 40 && d && Number.isInteger(d.day) && Number.isInteger(d.count) && d.count >= 0) book.days.set(id, { day: d.day, count: d.count });
      }
    } catch {
      /* unlesbar: leeres Buch */
    }
    return book;
  }
}
