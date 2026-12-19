/*
 * Weltgegenstände (Item-System, Vorhaben #2037, Etappe A1 #2038): Beute, die nach dem Abbauen oder Finden sichtbar in der
 * Welt liegt und aufgehoben wird. Reine Logik ohne Anbieterbindung; der Raum (`room.ts`) reicht Nachrichten hierher durch
 * und verteilt die Ergebnisse. Plan und Entscheidungen: `docs/spiele/item-system.md`.
 *
 * Kleinste saubere Lösung
 * -----------------------
 * - Der Server ist die einzige Stelle, die bucht. Ein Gegenstand liegt immer an genau einer Stelle: in der Welt (diese
 *   Liste) oder im Beutel des Aufhebers. `pickup` entfernt den Eintrag und gibt die Menge genau einmal frei; wer sie danach
 *   in seinen Beutel legt (A2), tut es nur auf diese Freigabe hin. Jeder Vorgang trägt eine Kennung (`op`); wiederholt ein
 *   Gerät dieselbe Kennung (Netzwiederholung, Doppeltipp), bekommt es dieselbe Antwort, ohne dass etwas doppelt entsteht
 *   oder verschwindet (idempotent). Nach dem Verlassen des Raums entsteht nichts mehr (der Raum lässt nur Mitglieder mit
 *   Welt-Verbindung zu).
 * - Eintrag je Gegenstand: `{id, item, count, pos, ownerId, ownerGroup, ownerUntil, partyUntil, expiresAt}` (dazu `src` und
 *   `at`). Stufen der Aufhebe-Rechte, am Server gerechnet (`rightOf`): bis `at + LOCK` niemand; danach immer der Erbeuter;
 *   ab `ownerUntil` auch der ganze Kreis (`ownerGroup`: private Sitzung, Party, Klasse, Freunde); ab `partyUntil` in
 *   öffentlichen Welten auch Dritte; selbst Abgelegtes (`src: 'drop'`, Etappe B) nie für Dritte. Die Menge bleibt immer voll.
 *   Abweichung vom ersten Entwurf (5–45 s Kreis, danach Dritte): Der Kreis behält sein Vorrecht bis `partyUntil`, und das
 *   liegt auf den letzten 30 s vor dem Verfall – sonst gäbe es zwischen 45 s und 4,5 min keine klare Stufe.
 * - Verfall nach `LIFETIME` (5 min): der Eintrag verschwindet ohne Ersatz. Geprüft wird lazy bei jedem Ereignis und über den
 *   Wecker des Raums (`nextExpiry` → `Room.nextWakeup`); es gibt keinen Takt und keine Zeitgeber im Raum (sie würden das
 *   Schlafen des Durable Object verhindern). Gemeldet werden nur Erscheinen und Verschwinden, gebündelt je Ereignis.
 * - Höchstzahl je Raum `MAX_ITEMS` (400), je Erbeuter `MAX_PER_OWNER` (60): die ältesten weichen, damit niemand die Welt
 *   mit Beute überschwemmen und fremde Gegenstände verdrängen kann. Gleiche Gegenstände desselben Erbeuters im kleinen
 *   Radius verschmelzen zu einem Stapel (höchstens 99); der bestehende Eintrag behält seine Zeiten, der Verfall wird so nie
 *   verlängert. Liegende Dinge werden nie dauerhaft gespeichert (nicht im Schnappschuss des Raums).
 * - Wer meldet `spawn`? Der Client, der abgebaut oder gefunden hat (nur er kennt `dropsOf`, die Regeln der Welt liegen
 *   im Browser, `kreislauf.ts`); der Server übernimmt Erbeuter und Kreis selbst (nie vom Client), prüft Form, Entfernung zur
 *   zuletzt gemeldeten Pose, Rate und Obergrenzen und begrenzt so den Schaden eines Betrügers auf wenige Gegenstände, die
 *   nur ihm selbst gehören und verfallen. Der Server kennt keine Gegenstandslisten (wie bei Kisten: kurze Kennung, 1..99).
 *   Im Dorf (öffentlich) sind nur `mine` und `find` erlaubt; kein Ablegen, keine gemeinsame Kiste, kein Tausch.
 * - Jugendschutz: nur Kennung und Zahl, nie Freitext, nie frei beschriftbar (`docs/jugendschutz.md`).
 */

/** Woher der Gegenstand stammt: Abbau, Fund oder (Etappe B) selbst abgelegt. */
export type WorldItemSource = 'mine' | 'find' | 'drop';
export const WORLD_ITEM_SOURCES: readonly WorldItemSource[] = ['mine', 'find', 'drop'];

/** Ein Gegenstand in der Welt, wie ihn alle Welten-Teilnehmer des Raums sehen. Zeiten in Serverzeit (ms). */
export interface WorldItem {
  id: string;
  /** Kurze Kennung der Art (`^[a-z0-9][a-z0-9:,.-]{0,39}$`), nie Freitext. */
  item: string;
  /** Immer die volle Menge, 1..99. */
  count: number;
  /** Lage im Weltraum `[x, y, z]`. */
  pos: [number, number, number];
  /** Mitglied, das abgebaut oder gefunden hat (für selbst Abgelegtes: wer es abgelegt hat). */
  ownerId: string;
  /** Kreis des Erbeuters; `null`, wenn er keinen hat (öffentliche Welt ohne Party). */
  ownerGroup: string | null;
  src: WorldItemSource;
  /** Entstehungszeit. */
  at: number;
  /** Ab hier darf auch der Kreis aufheben. */
  ownerUntil: number;
  /** Ab hier dürfen in öffentlichen Welten auch Dritte aufheben (nie bei `drop`). */
  partyUntil: number;
  /** Ab hier ist der Gegenstand verschwunden. */
  expiresAt: number;
}

export type WorldItemGoneReason = 'picked' | 'expired' | 'evicted' | 'reset';

export interface WorldItemGone {
  id: string;
  why: WorldItemGoneReason;
  /** Wer es aufgehoben hat (nur bei `picked`). */
  by?: string;
}

export type WorldItemPickupWhy = 'gone' | 'locked' | 'notYours' | 'far' | 'tooFast';

/** Antwort auf einen Aufhebe-Versuch, nur an den Absender. `repeat`: dieselbe Vorgangs-Kennung, nichts doppelt gebucht. */
export type WorldItemResult =
  | { op: string; ok: true; id: string; item: string; count: number; repeat?: true }
  | { op: string; ok: false; id: string; why: WorldItemPickupWhy; repeat?: true };

export interface WorldItemConfig {
  lockMs: number;
  ownerMs: number;
  lifetimeMs: number;
  /** So lange vor dem Verfall dürfen Dritte in öffentlichen Welten aufheben. */
  thirdMs: number;
  max: number;
  maxPerOwner: number;
  mergeRadius: number;
}

export const WORLD_ITEM_DEFAULTS: WorldItemConfig = {
  lockMs: 500,
  ownerMs: 5000,
  lifetimeMs: 5 * 60_000,
  thirdMs: 30_000,
  max: 400,
  maxPerOwner: 60,
  mergeRadius: 1.5,
};

export const WORLD_ITEM_STACK_MAX = 99;
const ITEM_PATTERN = /^[a-z0-9][a-z0-9:,.-]{0,39}$/;
/** Vorgangs-Kennung: 4..32 Zeichen aus Buchstaben, Ziffern, Unter- und Bindestrich. */
export const WORLD_ITEM_OP_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;
const ID_PATTERN = /^[a-z0-9]{1,12}$/;
const OP_CACHE_MAX = 256;
const BOUNDS = { x: 1024, y: [0, 64], z: 1024 } as const;

/** Prüft eine gemeldete Lage; gibt eine auf Hundertstel gerundete Kopie zurück oder `null`. */
export function cleanWorldItemPos(v: unknown): [number, number, number] | null {
  if (!Array.isArray(v) || v.length !== 3 || !v.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [x, y, z] = v as number[];
  if (Math.abs(x) > BOUNDS.x || Math.abs(z) > BOUNDS.z || y < BOUNDS.y[0] || y > BOUNDS.y[1]) return null;
  const r = (n: number) => Math.round(n * 100) / 100;
  return [r(x), r(y), r(z)];
}

export const isWorldItemKind = (v: unknown): v is string => typeof v === 'string' && ITEM_PATTERN.test(v);
export const isWorldItemId = (v: unknown): v is string => typeof v === 'string' && ID_PATTERN.test(v);
export const isWorldItemCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= WORLD_ITEM_STACK_MAX;

/** Wer darf aufheben? `null` = niemand (gesperrt oder fremd), sonst die Stufe, die das Recht gibt. */
export type WorldItemRight = 'owner' | 'circle' | 'third';

export function rightOf(item: WorldItem, memberId: string, group: string | null, publicWorld: boolean, now: number, lockMs: number): WorldItemRight | 'locked' | null {
  if (now >= item.expiresAt) return null;
  if (now < item.at + lockMs) return 'locked';
  if (memberId === item.ownerId) return 'owner';
  if (group !== null && group === item.ownerGroup && now >= item.ownerUntil) return 'circle';
  if (publicWorld && item.src !== 'drop' && now >= item.partyUntil) return 'third';
  return null;
}

export interface WorldItemSpawn {
  item: string;
  count: number;
  pos: [number, number, number];
  ownerId: string;
  ownerGroup: string | null;
  src: WorldItemSource;
}

export interface WorldItemChange {
  /** Neuer oder in der Menge geänderter Eintrag (gleiche Kennung = Stapel gewachsen). */
  entry: WorldItem;
  gone: WorldItemGone[];
}

export class WorldItemStore {
  private items = new Map<string, WorldItem>();
  private ops = new Map<string, WorldItemResult>();
  private counter = 0;
  readonly config: WorldItemConfig;

  constructor(config: Partial<WorldItemConfig> = {}) {
    this.config = { ...WORLD_ITEM_DEFAULTS, ...config };
  }

  get size(): number {
    return this.items.size;
  }

  list(): WorldItem[] {
    return [...this.items.values()];
  }

  get(id: string): WorldItem | undefined {
    return this.items.get(id);
  }

  /** Kennung im Raum: laufende Nummer in Basis 36, kurz und nie doppelt (auch nach Verschwinden nicht). */
  private nextId(): string {
    this.counter += 1;
    return this.counter.toString(36);
  }

  /**
   * Neuer Gegenstand. Stufen: Eingaben müssen schon geprüft sein (`isWorldItemKind` usw.). Verschmilzt mit einem passenden
   * Eintrag im kleinen Radius; verdrängt bei Überschreiten der Höchstzahlen die ältesten.
   */
  spawn(req: WorldItemSpawn, now: number): WorldItemChange {
    const gone = this.expire(now);
    const c = this.config;
    for (const other of this.items.values()) {
      if (other.item !== req.item || other.ownerId !== req.ownerId || other.src !== req.src || other.ownerGroup !== req.ownerGroup) continue;
      if (other.count + req.count > WORLD_ITEM_STACK_MAX) continue;
      const d = Math.hypot(other.pos[0] - req.pos[0], other.pos[1] - req.pos[1], other.pos[2] - req.pos[2]);
      if (d > c.mergeRadius) continue;
      other.count += req.count;
      return { entry: { ...other, pos: [...other.pos] }, gone };
    }
    const mine = [...this.items.values()].filter((i) => i.ownerId === req.ownerId);
    while (mine.length >= c.maxPerOwner) this.evict(mine.shift()!, gone);
    while (this.items.size >= c.max) {
      const oldest = this.items.values().next().value as WorldItem;
      this.evict(oldest, gone);
    }
    const entry: WorldItem = {
      id: this.nextId(),
      item: req.item,
      count: req.count,
      pos: [...req.pos],
      ownerId: req.ownerId,
      ownerGroup: req.ownerGroup,
      src: req.src,
      at: now,
      ownerUntil: now + c.ownerMs,
      partyUntil: now + c.lifetimeMs - c.thirdMs,
      expiresAt: now + c.lifetimeMs,
    };
    this.items.set(entry.id, entry);
    return { entry: { ...entry, pos: [...entry.pos] }, gone };
  }

  private evict(item: WorldItem, gone: WorldItemGone[]): void {
    this.items.delete(item.id);
    gone.push({ id: item.id, why: 'evicted' });
  }

  /**
   * Aufheben, atomar: prüft die Stufe, entfernt den Eintrag und gibt die volle Menge frei. Dieselbe Kennung `op` desselben
   * Mitglieds liefert die erste Antwort noch einmal (`repeat`), ohne eine zweite Buchung. `far` meldet der Raum selbst
   * (Entfernung) über `reject`, bevor er hierher kommt.
   */
  pickup(
    req: { op: string; memberId: string; id: string; group: string | null; publicWorld: boolean },
    now: number,
  ): { result: WorldItemResult; gone: WorldItemGone[] } {
    const key = `${req.memberId}\u0000${req.op}`;
    const known = this.ops.get(key);
    if (known) return { result: { ...known, repeat: true }, gone: [] };
    const gone = this.expire(now);
    const item = this.items.get(req.id);
    let result: WorldItemResult;
    if (!item) result = { op: req.op, ok: false, id: req.id, why: 'gone' };
    else {
      const right = rightOf(item, req.memberId, req.group, req.publicWorld, now, this.config.lockMs);
      if (right === 'locked') result = { op: req.op, ok: false, id: req.id, why: 'locked' };
      else if (right === null) result = { op: req.op, ok: false, id: req.id, why: 'notYours' };
      else {
        this.items.delete(item.id);
        gone.push({ id: item.id, why: 'picked', by: req.memberId });
        result = { op: req.op, ok: true, id: item.id, item: item.item, count: item.count };
      }
    }
    this.remember(key, result);
    return { result, gone };
  }

  /** Eine abgewiesene Anfrage (z. B. zu weit weg) merken, damit eine Wiederholung dieselbe Antwort bekommt. */
  reject(req: { op: string; memberId: string; id: string }, why: WorldItemPickupWhy): WorldItemResult {
    const key = `${req.memberId}\u0000${req.op}`;
    const known = this.ops.get(key);
    if (known) return { ...known, repeat: true };
    // Abweisungen wegen Entfernung oder Rate sind kein Buchungsvorgang: nicht merken, damit ein späterer Versuch zählt.
    return { op: req.op, ok: false, id: req.id, why };
  }

  private remember(key: string, result: WorldItemResult): void {
    this.ops.set(key, result);
    while (this.ops.size > OP_CACHE_MAX) this.ops.delete(this.ops.keys().next().value as string);
  }

  /** Entfernt, was verfallen ist. */
  expire(now: number): WorldItemGone[] {
    const gone: WorldItemGone[] = [];
    for (const item of this.items.values()) {
      if (item.expiresAt > now) continue;
      this.items.delete(item.id);
      gone.push({ id: item.id, why: 'expired' });
    }
    return gone;
  }

  /** Nächster Verfall – für den Wecker des Raums; `null`, wenn nichts liegt. */
  nextExpiry(): number | null {
    let next: number | null = null;
    for (const item of this.items.values()) if (next === null || item.expiresAt < next) next = item.expiresAt;
    return next;
  }

  /** Alles weg (neue Welt). */
  clear(): WorldItemGone[] {
    const gone = [...this.items.keys()].map((id) => ({ id, why: 'reset' as const }));
    this.items.clear();
    this.ops.clear();
    return gone;
  }

  /** Ein Mitglied hat den Raum verlassen: seine Vorgangs-Kennungen entfallen; seine liegenden Gegenstände verfallen wie alle. */
  forget(memberId: string): void {
    const prefix = `${memberId}\u0000`;
    for (const key of this.ops.keys()) if (key.startsWith(prefix)) this.ops.delete(key);
  }
}
