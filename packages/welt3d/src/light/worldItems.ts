import {
  rightOf,
  WORLD_ITEM_DEFAULTS,
  type WorldItem,
  type WorldItemGone,
  type WorldItemPickupWhy,
  type WorldItemResult,
  type WorldItemRight,
} from '@brett-und-blatt/online';

/*
 * Weltgegenstände auf der Client-Seite (Item-System, Etappe A2 #2039, Plan `docs/spiele/item-system.md`).
 * Rein und ohne three.js: Zustand aus den `worldItems`-Nachrichten des Servers, Aufheben in der Nähe, einfacher Fall bis zur
 * festen Zelle, Stufen-Anzeige und Stapelkopien. Gebucht wird allein am Server; der Client zeigt nur an, schlägt
 * Aufheben vor (`worldItemPickup` mit frischer `op`) und schreibt erst bei `result.ok` in den Beutel gut.
 * Drehen, Wippen und Blinken sind reine Anzeige (aus Uhr und Phase, nie im Zustand).
 *
 * Kleinste saubere Lösung:
 * - Aufgehoben wird beim Darüberlaufen (`ITEM_WALK_RADIUS`) oder gezielt (`aimAt`, `grab`), und nur, was die eigene Stufe
 *   ohnehin aufheben darf (`rightOf` mit denselben Zeiten wie der Server); alles andere liegt blass da. Entschieden wird
 *   trotzdem am Server; allein spielt ihn der Browser (`beute.ts` in Klötzchenland).
 * - Ein Gegenstand fliegt sichtbar (320 ms) zum Spieler, dann geht genau eine Anfrage hinaus. Antwort `locked` (0,5 s
 *   Sperre) versucht es kurz darauf noch einmal, `notYours`/`far` pausiert den Gegenstand für diese Runde.
 * - Pro Anfrage eine frische `op`; eine Antwort mit unbekannter `op` oder `repeat: true` bucht nichts.
 */

/** So nah (waagerecht, in Blöcken) hebt man beim Darüberlaufen auf; der Server nimmt bis 5 Blöcke an (`WORLD_ITEM_PICKUP_RADIUS`). */
export const ITEM_WALK_RADIUS = 1.25;
/** Höhe über den Füßen, in der beim Darüberlaufen aufgehoben wird. */
const ITEM_WALK_HEIGHT = [-1, 2] as const;
/** Frühestens so lange nach dem Erscheinen, damit man die Beute fallen sieht. */
export const ITEM_WALK_DELAY_MS = 800;
/** Gezieltes Aufheben (Taste, Antippen, Hand in der Brille): Reichweite ab der Brust. */
export const ITEM_AIM_REACH = 3;
/** So weit darf der Blickstrahl an der Mitte vorbeigehen. */
const ITEM_AIM_SLACK = 0.35;
/** Kleiner Sprung beim Erscheinen (Blöcke je Sekunde). */
const ITEM_POP_SPEED = 2.6;
/** Dauer des sichtbaren Fluges zum Spieler in Millisekunden. */
export const ITEM_FLIGHT_MS = 320;
/** Pause nach `locked` bzw. nach einer Ablehnung, bevor es wieder versucht wird. */
export const ITEM_RETRY_LOCKED_MS = 600;
export const ITEM_RETRY_DENIED_MS = 4000;
/** In den letzten Millisekunden vor dem Verfall blinkt der Gegenstand (kein Zähler, kein Druck). */
export const ITEM_BLINK_MS = 2000;
/** Abstand zwischen zwei Aufhebe-Anfragen (der Server erlaubt 10 Ereignisse je Sekunde). */
export const ITEM_PICKUP_GAP_MS = 150;
/** So lange wartet ein Vorgang auf seine Antwort. */
export const ITEM_ANSWER_MS = 5000;
/** Höchstens so viele Anfragen gleichzeitig unterwegs. */
export const ITEM_PENDING_MAX = 4;
/** Fallbeschleunigung der Anzeige in Blöcken je Sekunde². */
export const ITEM_GRAVITY = 18;
/** Höhe, auf der ein ruhender Gegenstand über der festen Zelle schwebt (Mitte des kleinen Würfels). */
export const ITEM_REST_HEIGHT = 0.22;
/** Eigene Würfe nimmt der Werfer erst nach dieser Sperre und erst wieder auf, wenn er den Radius verlassen hat (Valheim-Muster). */
export const ITEM_THROW_LOCK_MS = 2000;
const SETTLE_CHECK_MS = 500;
const FALL_SEARCH_MAX = 64;

/** Wer schaut: eigene Kennung, Kreis (`null` ohne) und ob die Welt öffentlich ist (Dorf, Taverne). */
export interface ItemViewer {
  id: string;
  group: string | null;
  publicWorld: boolean;
}

/** Wie ein Gegenstand heute für diesen Betrachter aussieht. */
export interface ItemLook {
  right: WorldItemRight | 'locked' | null;
  /** Darf der Betrachter ihn jetzt aufheben (Stufe Erbeuter, Kreis oder Dritte)? */
  collectable: boolean;
  /** Ring: Erbeuter-Stufe in der Farbe des Erbeuters, Kreis neutral, offen für alle (letzte 30 s) ohne Ring. */
  ring: 'owner' | 'circle' | 'open';
  /** Gehört der Gegenstand dem Betrachter selbst (hell, in der eigenen Farbe)? */
  mine: boolean;
  /** Blasser darstellen: der Betrachter darf ihn (noch) nicht aufheben. */
  faded: boolean;
  /** Letzte Sekunden vor dem Verfall: Phase des Blinkens (`true` = gerade unsichtbar). */
  blinkHidden: boolean;
}

/** Stapelgröße als Kopien: 1; 2–16 → 2; 17–32 → 3; 33–48 → 4; 49 und mehr → 5. */
export function copiesOf(count: number): 1 | 2 | 3 | 4 | 5 {
  if (count <= 1) return 1;
  if (count <= 16) return 2;
  if (count <= 32) return 3;
  if (count <= 48) return 4;
  return 5;
}

/** Stufe, Ring, Blässe und Blinken eines Gegenstands zur Serverzeit `serverNow`. */
export function lookOf(item: WorldItem, viewer: ItemViewer, serverNow: number): ItemLook {
  const right = rightOf(item, viewer.id, viewer.group, viewer.publicWorld, serverNow, WORLD_ITEM_DEFAULTS.lockMs);
  const collectable = right === 'owner' || right === 'circle' || right === 'third';
  const ring: ItemLook['ring'] = serverNow < item.ownerUntil ? 'owner' : serverNow < item.partyUntil ? 'circle' : 'open';
  const left = item.expiresAt - serverNow;
  const blinkHidden = left > 0 && left <= ITEM_BLINK_MS && Math.floor(serverNow / 140) % 2 === 1;
  return { right, collectable, ring, mine: item.ownerId === viewer.id, faded: !collectable && right !== 'locked', blinkHidden };
}

/** Zufallsphase in [0, 1) aus der Kennung (für Drehung und Wippen, nur Anzeige). */
export function phaseOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return (h >>> 0) / 4294967296;
}

/** Drehung (rad) und Wippen (Blöcke) zur Uhr `ms`; Drehen etwa 1 rad/s. */
export function bobOf(id: string, ms: number): { yaw: number; lift: number } {
  const p = phaseOf(id);
  const t = ms / 1000;
  return { yaw: p * Math.PI * 2 + t * 1, lift: Math.sin(t * 2 + p * Math.PI * 2) * 0.05 + 0.05 };
}

/** Feste Zelle? `(x, y, z)` sind ganze Zellkoordinaten. */
export type SolidAt = (x: number, y: number, z: number) => boolean;

/**
 * Unterkante, auf der ein Gegenstand an `(x, y, z)` ruht: Er fällt in seiner Spalte bis zur nächsten festen Zelle und liegt
 * auf ihr. Steckt er in einer festen Zelle, steigt er nach oben heraus (höchstens 8 Zellen). Ohne Boden bis 64 Zellen
 * unterhalb bleibt er, wo er ist.
 */
export function settleY(x: number, y: number, z: number, solid: SolidAt): number {
  const cx = Math.floor(x);
  const cz = Math.floor(z);
  let cy = Math.floor(y);
  for (let up = 0; solid(cx, cy, cz) && up < 8; up += 1) cy += 1;
  for (let down = 0; down < FALL_SEARCH_MAX; down += 1) {
    if (solid(cx, cy - 1, cz)) return cy;
    cy -= 1;
  }
  return Math.floor(y);
}

export interface ItemEntry {
  data: WorldItem;
  /** Angezeigte Höhe der Mitte (fällt zur Ruhehöhe). */
  y: number;
  vy: number;
  /** Ruhehöhe (Unterkante der freien Zelle über dem Boden). */
  rest: number;
  nextSettleAt: number;
  /** Flug zum Spieler: Beginn (Uhr des Clients) und Startpunkt. */
  flight: { at: number; from: [number, number, number]; sent: boolean } | null;
  /** Frühester Zeitpunkt für den nächsten Versuch. */
  retryAt: number;
  /** Eigener Wurf (`src: 'drop'` des Betrachters): Aufheben beim Darüberlaufen erst ab diesem Zeitpunkt (Uhr des Clients) ... */
  throwUntil: number;
  /** ... und erst, nachdem der Werfer den Umkreis einmal verlassen hat. */
  mustLeave: boolean;
}

export interface PickupRequest {
  id: string;
  op: string;
}

export interface ItemBooking {
  id: string;
  item: string;
  count: number;
}

export interface ItemsReceive {
  /** Genau einmal in den Beutel buchen. */
  booked: ItemBooking[];
  /** Abgewiesene Versuche (für leise Hinweise, nie für Zähler). */
  denied: { id: string; why: WorldItemPickupWhy }[];
}

/** Server-Nachricht `worldItems`, wie sie in `ServerMessage` steht. */
export interface WorldItemsMessage {
  now: number;
  full?: true;
  appear?: WorldItem[];
  gone?: WorldItemGone[];
  result?: WorldItemResult;
}

export interface ItemsUpdateInput {
  /** Uhr des Clients in Millisekunden. */
  now: number;
  dt: number;
  viewer: ItemViewer;
  /** Fuß des Spielers; Ziel des Flugs ist die Brust (`+ 0.9`). */
  player: readonly [number, number, number];
  solid: SolidAt;
}

/** Zufällige Vorgangs-Kennung (4..32 Zeichen); `rand` nur für Tests. */
export function makeItemOp(counter: number, rand: () => number = Math.random): string {
  return `p${counter.toString(36)}${Math.floor(rand() * 36 ** 6).toString(36).padStart(6, '0')}`;
}

export class WorldItemsView {
  private entries = new Map<string, ItemEntry>();
  /** Offene Vorgänge: Kennung → Gegenstand und Zeitpunkt der Anfrage. */
  private pending = new Map<string, { id: string; at: number }>();
  private offset = 0;
  private haveOffset = false;
  private opCounter = 0;
  private lastRequestAt = -Infinity;
  private version = 0;
  private readonly rand: () => number;
  /** Eigene Kennung im Raum: erkennt eigene Würfe (`src: 'drop'`) beim Eintreffen. */
  selfId: string | null = null;
  /** Reduzierte Bewegung: Beute springt beim Erscheinen nicht hoch. */
  calm = false;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
  }

  get size(): number {
    return this.entries.size;
  }

  /** Zählt bei jeder Änderung der Liste hoch (zum Neuaufbau der Darstellung). */
  get revision(): number {
    return this.version;
  }

  list(): ItemEntry[] {
    return [...this.entries.values()];
  }

  get(id: string): ItemEntry | undefined {
    return this.entries.get(id);
  }

  get pendingCount(): number {
    return this.pending.size;
  }

  /** Serverzeit zur Uhr des Clients. */
  serverNow(clientNow: number): number {
    return clientNow + this.offset;
  }

  /** Nachricht des Servers einarbeiten; `clientNow` ist die Uhr des Clients bei Ankunft. */
  receive(msg: WorldItemsMessage, clientNow: number): ItemsReceive {
    const out: ItemsReceive = { booked: [], denied: [] };
    // Verzögerung macht `msg.now - clientNow` kleiner; das größte beobachtete ist der Wahrheit am nächsten.
    const observed = msg.now - clientNow;
    if (!this.haveOffset) {
      this.offset = observed;
      this.haveOffset = true;
    } else this.offset = observed > this.offset ? observed : this.offset + (observed - this.offset) * 0.05;
    if (msg.full) this.entries.clear();
    for (const g of msg.gone ?? []) this.drop(g.id);
    for (const it of msg.appear ?? []) {
      const known = this.entries.get(it.id);
      if (known) {
        known.data = it;
        continue;
      }
      const thrown = it.src === 'drop' && this.selfId !== null && it.ownerId === this.selfId;
      this.entries.set(it.id, { data: it, y: it.pos[1], vy: msg.full || this.calm ? 0 : -ITEM_POP_SPEED, rest: it.pos[1], nextSettleAt: 0, flight: null, retryAt: 0, throwUntil: thrown ? clientNow + ITEM_THROW_LOCK_MS : 0, mustLeave: thrown });
    }
    if (msg.full || (msg.appear?.length ?? 0) > 0 || (msg.gone?.length ?? 0) > 0) this.version += 1;
    const r = msg.result;
    if (r) {
      const id = this.pending.get(r.op)?.id;
      // Nur eigene, noch offene Vorgänge zählen: eine fremde oder doppelte Antwort bucht nichts.
      if (id !== undefined) {
        this.pending.delete(r.op);
        if (r.ok) {
          if (!r.repeat) out.booked.push({ id: r.id, item: r.item, count: r.count });
          this.drop(r.id);
        } else {
          out.denied.push({ id: r.id, why: r.why });
          const e = this.entries.get(r.id);
          if (e) {
            e.flight = null;
            e.retryAt = clientNow + (r.why === 'locked' ? ITEM_RETRY_LOCKED_MS : ITEM_RETRY_DENIED_MS);
          }
          if (r.why === 'gone') this.drop(r.id);
        }
      }
    }
    return out;
  }

  /** Nimmt den Gegenstand weg. Ein offener Vorgang bleibt: Der Server meldet erst allen das Verschwinden, dann dem Aufheber sein `ok`. */
  private drop(id: string): void {
    if (this.entries.delete(id)) this.version += 1;
  }

  /** Alles vergessen (Raum verlassen, Welt neu). */
  clear(): void {
    this.entries.clear();
    this.pending.clear();
    this.version += 1;
  }

  /**
   * Ein Bild: Fall, Aufheben beim Darüberlaufen und Flug. Gibt die Aufhebe-Anfragen zurück, die jetzt hinausgehen sollen (höchstens eine je
   * `ITEM_PICKUP_GAP_MS`, höchstens `ITEM_PENDING_MAX` offene).
   */
  update(input: ItemsUpdateInput): PickupRequest[] {
    const { now, dt, viewer, player, solid } = input;
    const sNow = this.serverNow(now);
    const requests: PickupRequest[] = [];
    // Antwort blieb aus (Verbindung weg): den Vorgang vergessen.
    for (const [op, p] of this.pending) if (now - p.at > ITEM_ANSWER_MS) this.pending.delete(op);
    for (const e of [...this.entries.values()]) {
      const d = e.data;
      if (sNow > d.expiresAt + 1500) {
        this.drop(d.id);
        continue;
      }
      if (now >= e.nextSettleAt) {
        e.rest = settleY(d.pos[0], d.pos[1], d.pos[2], solid) + ITEM_REST_HEIGHT;
        e.nextSettleAt = now + SETTLE_CHECK_MS;
      }
      if (e.y > e.rest) {
        e.vy += ITEM_GRAVITY * dt;
        e.y = Math.max(e.rest, e.y - e.vy * dt);
        if (e.y === e.rest) e.vy = 0;
      } else if (e.y < e.rest) {
        e.y = e.rest;
        e.vy = 0;
      }
      if (e.flight) {
        if (!e.flight.sent && now - e.flight.at >= ITEM_FLIGHT_MS) {
          if (now - this.lastRequestAt >= ITEM_PICKUP_GAP_MS && this.pending.size < ITEM_PENDING_MAX) {
            const op = makeItemOp(++this.opCounter, this.rand);
            this.pending.set(op, { id: d.id, at: now });
            this.lastRequestAt = now;
            e.flight.sent = true;
            requests.push({ id: d.id, op });
          }
        } else if (e.flight.sent && now - e.flight.at > ITEM_ANSWER_MS + ITEM_FLIGHT_MS) {
          // Flug beenden, später neu versuchen.
          e.flight = null;
          e.retryAt = now + ITEM_RETRY_DENIED_MS;
        }
        continue;
      }
      if (now < e.retryAt || this.pending.size >= ITEM_PENDING_MAX) continue;
      if (!lookOf(d, viewer, sNow).collectable) continue;
      const up = e.y - player[1];
      const near = Math.hypot(d.pos[0] - player[0], d.pos[2] - player[2]) <= ITEM_WALK_RADIUS && up >= ITEM_WALK_HEIGHT[0] && up <= ITEM_WALK_HEIGHT[1];
      if (e.mustLeave) {
        // Eigener Wurf: erst nach der Sperre, und erst wieder, wenn der Werfer weggegangen ist – er fliegt nicht zurück.
        if (now < e.throwUntil) continue;
        if (!near) e.mustLeave = false;
        continue;
      }
      if (!near || sNow < d.at + ITEM_WALK_DELAY_MS) continue;
      e.flight = { at: now, from: [d.pos[0], e.y, d.pos[2]], sent: false };
    }
    return requests;
  }

  /**
   * Der Gegenstand im Strahl (`dir` normiert), den dieser Betrachter jetzt aufheben darf; `far` ist der Abstand bis zum
   * nächsten Block, damit man nicht durch Wände greift. `null`, wenn keiner in Reichweite liegt.
   */
  aimAt(input: { now: number; viewer: ItemViewer; player: readonly [number, number, number]; origin: readonly [number, number, number]; dir: readonly [number, number, number]; far: number }): ItemEntry | null {
    const { player, origin: o, dir } = input;
    const sNow = this.serverNow(input.now);
    let best: ItemEntry | null = null;
    let bestT = input.far + ITEM_AIM_SLACK;
    for (const e of this.entries.values()) {
      const p = e.data.pos;
      if (e.flight || !this.inReach(e, player)) continue;
      const v = [p[0] - o[0], e.y - o[1], p[2] - o[2]] as const;
      const t = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2];
      if (t < 0 || t >= bestT) continue;
      if (Math.hypot(v[0] - dir[0] * t, v[1] - dir[1] * t, v[2] - dir[2] * t) > ITEM_AIM_SLACK) continue;
      if (!lookOf(e.data, input.viewer, sNow).collectable) continue;
      best = e;
      bestT = t;
    }
    return best;
  }

  private inReach(e: ItemEntry, player: readonly [number, number, number]): boolean {
    return Math.hypot(e.data.pos[0] - player[0], e.y - player[1] - 0.9, e.data.pos[2] - player[2]) <= ITEM_AIM_REACH;
  }

  /** Gezielt aufheben: startet den Flug, die Anfrage geht wie beim Darüberlaufen hinaus. `false`, wenn es gerade nicht geht. */
  grab(id: string, input: { now: number; viewer: ItemViewer; player: readonly [number, number, number] }): boolean {
    const e = this.entries.get(id);
    if (!e || e.flight || !this.inReach(e, input.player)) return false;
    if (!lookOf(e.data, input.viewer, this.serverNow(input.now)).collectable) return false;
    e.flight = { at: input.now, from: [e.data.pos[0], e.y, e.data.pos[2]], sent: false };
    e.mustLeave = false;
    return true;
  }

  /** Angezeigter Ort eines Gegenstands (im Flug unterwegs zur Brust des Spielers). */
  displayPos(e: ItemEntry, now: number, player: readonly [number, number, number]): [number, number, number] {
    if (!e.flight) return [e.data.pos[0], e.y, e.data.pos[2]];
    const t = Math.min(1, Math.max(0, (now - e.flight.at) / ITEM_FLIGHT_MS));
    const k = t * t * (3 - 2 * t);
    const to: [number, number, number] = [player[0], player[1] + 0.9, player[2]];
    const f = e.flight.from;
    return [f[0] + (to[0] - f[0]) * k, f[1] + (to[1] - f[1]) * k, f[2] + (to[2] - f[2]) * k];
  }
}
