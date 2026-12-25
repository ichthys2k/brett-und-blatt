import {
  OFEN_RECIPES,
  applyOfenAction,
  emptyOfenStand,
  oefenFromWire,
  oefenToWire,
  ofenCost,
  type ClientMessage,
  type OfenAction,
  type OfenArt,
  type OfenClientAction,
  type OfenJob,
  type OfenRezept,
  type OfenStack,
  type OfenStand,
  type OfenWhy,
  type ServerMessage,
} from '@brett-und-blatt/online';
import type { CraftQueue, RecipeDef } from '@brett-und-blatt/hud/light';
import { BLOCK_BACKOFEN, BLOCK_BRENNOFEN } from '@brett-und-blatt/welt3d/light';
import { countOf, receiveIntoBeutel, withBeutel, type ItemKey, type KreislaufState } from './kreislauf';

/*
 * Öfen und Werkbankstufen auf der Client-Seite (Etappe 5, #1802). Die Rechnung liegt in `packages/online/src/worldOfen.ts`:
 * - Allein steht der Stand im Welt-Dokument und wird mit der Uhr des Geräts gebucht (`ofenLocal`).
 * - Im Raum bucht der Server (`OfenClient`): Zutaten gehen zuerst aus dem Beutel, bei Ablehnung zurück; ohne Antwort wird
 *   dieselbe Kennung erneut geschickt, beim Verlassen des Raums kommen unbeantwortete Zutaten zurück. Gutschriften werden
 *   genau einmal je Kennung gebucht und bestätigt.
 */

export const OFEN_RESEND_MS = 1500;
export const OFEN_PENDING_MAX = 8;
const GRANT_LOG_MAX = 64;
export const OFEN_NOTICE_FULL = 'Erst ausräumen – im Ofen ist noch etwas.';
export const WERKBANK_NOTICE_FULL = 'Erst den Ausbau zurücknehmen – sonst ginge sein Material verloren.';

export const OFEN_NAMES: Readonly<Record<OfenArt, string>> = { brennofen: 'Brennofen', backofen: 'Backofen' };
export const ofenArtOfBlock = (block: number): OfenArt | null => (block === BLOCK_BRENNOFEN ? 'brennofen' : block === BLOCK_BACKOFEN ? 'backofen' : null);

/** Hinweise zu Ablehnungen, in Worten. */
export const OFEN_REFUSALS: Readonly<Record<OfenWhy, string>> = {
  full: 'Der Ofen ist voll belegt.',
  missing: 'Das geht so nicht.',
  done: 'Das ist schon erledigt.',
  empty: 'Da liegt nichts mehr.',
  notReady: 'Der Stand der Welt kommt noch – gleich noch einmal.',
  forbidden: 'Du darfst hier gerade nur zuschauen.',
  tooFast: 'Etwas langsamer, bitte.',
  seeded: '',
};

export function ofenOpId(rand: () => number = Math.random): string {
  return `o${Math.floor(rand() * 36 ** 6).toString(36).padStart(6, '0')}${Math.floor(rand() * 36 ** 6).toString(36).padStart(6, '0')}`;
}

/** Nimmt alle Stücke aus dem Beutel, alles oder nichts; `null`, wenn etwas fehlt. */
export function debitOfen(state: KreislaufState, cost: readonly OfenStack[]): KreislaufState | null {
  const beutel = { ...state.beutel };
  for (const s of cost) {
    const have = countOf(beutel, s.item as ItemKey);
    if (have < s.count) return null;
    beutel[s.item as ItemKey] = have - s.count;
  }
  return cost.length > 0 ? withBeutel(state, beutel) : state;
}

export type OfenLocal = { ok: true; stand: OfenStand; state: KreislaufState; gain: OfenStack[] } | { ok: false; why: OfenWhy };

/** Ein Vorgang allein: Beutel und Stand zusammen, alles oder nichts. */
export function ofenLocal(stand: OfenStand, state: KreislaufState, action: OfenAction, op: string, now: number): OfenLocal {
  const paid = debitOfen(state, ofenCost(action));
  if (!paid) return { ok: false, why: 'missing' };
  const out = applyOfenAction(stand, action, op, now);
  if (!out.ok) return out;
  return { ok: true, stand: out.stand, state: receiveIntoBeutel(paid, out.gain), gain: out.gain };
}

export type OfenMessage = Extract<ServerMessage, { type: 'worldOfen' }>;

export interface OfenClientHooks {
  send: (message: ClientMessage) => void;
  /** Gutschrift in den Beutel; `false`, wenn es gerade keinen gibt (dann bleibt der Anteil beim Server liegen). */
  credit: (stacks: readonly OfenStack[]) => boolean;
  notice?: (text: string) => void;
  grantLog?: { load(): string[]; save(list: string[]): void };
  /** Uhr des Geräts in ms. */
  now?: () => number;
}

interface Pending {
  action: OfenClientAction;
  cost: readonly OfenStack[];
  sentAt: number;
}

export class OfenClient {
  /** Stand der Welt in der Uhr dieses Geräts; `null`, solange der Server nichts geschickt hat. */
  stand: OfenStand | null = null;
  seeded = false;
  private pending = new Map<string, Pending>();
  private booked: string[];
  private readonly hooks: OfenClientHooks;
  private readonly now: () => number;

  constructor(hooks: OfenClientHooks) {
    this.hooks = hooks;
    this.now = hooks.now ?? (() => Date.now());
    this.booked = hooks.grantLog?.load() ?? [];
  }

  canSubmit(): boolean {
    return this.pending.size < OFEN_PENDING_MAX;
  }

  /** Die Zutaten (`ofenCost`) hat der Aufrufer schon aus dem Beutel genommen. */
  submit(action: OfenAction, op = ofenOpId()): boolean {
    if (!this.canSubmit()) return false;
    this.pending.set(op, { action, cost: ofenCost(action), sentAt: this.now() });
    this.hooks.send({ type: 'worldOfen', op, action });
    return true;
  }

  /** Raumleitung: den Stand der mitgebrachten Welt melden. */
  seed(stand: OfenStand): void {
    const op = ofenOpId();
    const action: OfenClientAction = { act: 'seed', oefen: oefenToWire(stand.oefen, this.now()), werkbaenke: { ...stand.werkbaenke } };
    this.hooks.send({ type: 'worldOfen', op, action });
  }

  receive(msg: OfenMessage): void {
    if (msg.view) {
      this.seeded = msg.view.seeded;
      this.stand = { oefen: oefenFromWire(msg.view.oefen, this.now()), werkbaenke: { ...emptyOfenStand().werkbaenke, ...msg.view.werkbaenke } };
    }
    const r = msg.result;
    if (r) {
      const p = this.pending.get(r.op);
      // Nur eigene, noch offene Vorgänge zählen.
      if (p) {
        this.pending.delete(r.op);
        if (!r.ok) {
          if (p.cost.length > 0) this.hooks.credit(p.cost);
          const text = r.why ? OFEN_REFUSALS[r.why] : '';
          if (text) this.hooks.notice?.(text);
        }
      }
    }
    for (const g of msg.grants ?? []) {
      if (!this.booked.includes(g.op)) {
        if (!this.hooks.credit(g.stacks)) continue;
        this.booked = [...this.booked, g.op].slice(-GRANT_LOG_MAX);
        this.hooks.grantLog?.save(this.booked);
      }
      this.hooks.send({ type: 'worldOfen', op: ofenOpId(), action: { act: 'ack', grant: g.op } });
    }
  }

  tick(): void {
    const now = this.now();
    for (const [op, p] of this.pending) {
      if (now - p.sentAt < OFEN_RESEND_MS) continue;
      p.sentAt = now;
      this.hooks.send({ type: 'worldOfen', op, action: p.action });
    }
  }

  /** Raum verlassen: unbeantwortete Zutaten gehen zurück in den Beutel. */
  dispose(): void {
    for (const p of this.pending.values()) if (p.cost.length > 0) this.hooks.credit(p.cost);
    this.pending.clear();
  }
}

export const ofenRecipesOf = (art: OfenArt): readonly OfenRezept[] => OFEN_RECIPES.filter((r) => r.art === art);
export const ofenRecipeDef = (r: OfenRezept): RecipeDef => ({ id: r.id, name: r.name, needs: r.needs, makes: [r.makes], seconds: r.seconds });

export interface OfenAnzeige {
  /** Laufende und wartende Aufträge für das Rezeptbuch; `id` ist die Stelle in `ids` (ab 1). */
  queue: CraftQueue;
  ids: readonly string[];
  /** Fertig zum Abholen, je Gegenstand zusammengezählt. */
  fertig: readonly OfenStack[];
}

export function ofenAnzeige(jobs: readonly OfenJob[], now: number): OfenAnzeige {
  const ids: string[] = [];
  const open: CraftQueue['jobs'][number][] = [];
  const done = new Map<string, number>();
  for (const job of jobs) {
    const recipe = OFEN_RECIPES.find((r) => r.id === job.r);
    if (!recipe) continue;
    if (job.ready <= now) {
      done.set(recipe.makes.item, (done.get(recipe.makes.item) ?? 0) + recipe.makes.count * job.n);
      continue;
    }
    const total = recipe.seconds * job.n;
    ids.push(job.id);
    open.push({ id: ids.length, recipe: job.r, times: job.n, from: [], to: '', total, left: Math.min(total, (job.ready - now) / 1000) });
  }
  return { queue: { jobs: open, next: open.length + 1 }, ids, fertig: [...done].map(([item, count]) => ({ item, count })) };
}
