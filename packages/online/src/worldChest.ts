/*
 * Kreiskiste (Item-System, Vorhaben #2037, Etappe B #2040): eine gemeinsame Kiste für den geschlossenen Kreis eines
 * Welt-Raums (privater Raum, Party, Klasse). Reine Logik ohne Anbieterbindung; der Raum (`room.ts`) reicht Nachrichten durch.
 * Plan und Entscheidungen: `docs/spiele/item-system.md`.
 *
 * Warum der Server und nicht die Raumleitung?
 * - Atomar und idempotent: Jeder Schritt ist ein Vorgang mit Kennung (`op`) und läuft in einem Zug im Raum (ein Thread). Die
 *   Raumleitung der Kisten als Blöcke ist ein Browser, der wegbrechen kann; hier kann niemand die Kiste durch Abbruch
 *   verdoppeln oder leeren.
 * - Verlauf, Rollen, Sperre und „gleichmäßig aufteilen“ brauchen einen Schiedsrichter, der nicht selbst mitspielt (und für
 *   Etappe C, den Tausch, hält der Server dieselbe Art Verwahrung).
 * - Der Server kennt die Beutel der Clients nicht (sie liegen im Browser): Wer einlegt, hat die Menge schon aus seinem Beutel
 *   genommen und bekommt sie bei Ablehnung zurück; wer entnimmt, bucht erst bei `ok`, genau einmal je `op`. Ein Betrüger
 *   kann so nichts erzeugen, was er nicht vorher selbst eingelegt hat – nur Dinge in der Kiste für Freunde im Kreis vermehren,
 *   was im geschlossenen Kreis ohne Folgen bleibt.
 *
 * Regeln
 * - Nur im Kreis: private Räume (Raumcode, Party, Klasse). In öffentlichen Welten und im Dorf gibt es sie nicht (Raum prüft).
 * - Leitung (Raumleitung) darf immer; sperrt sie die Kiste (`locked`, in Klassen die Lehrkraft), ruht sie für alle anderen.
 * - Rollen: `take` = einlegen und entnehmen (Standard), `put` = nur einlegen. Die Leitung ändert sie je Mitglied.
 * - Entnahmegrenze je Person und Stunde (`takeLimitPerHour`), „Einwurfkiste“ (`dropbox`: alle legen ein, nur die Leitung
 *   entnimmt) und „Neue nur einlegen“ (`newcomerPutOnly`, 5 Minuten nach dem Eintritt) sind Schalter, standardmäßig aus.
 * - Aufteilen (`split`, nur Leitung): ein Stapel geht gleichmäßig an die gerade anwesenden Mitglieder; der Rest bleibt liegen.
 *   Die Anteile liegen bis zur Bestätigung (`ackGrant`) beim Server und werden wieder angeboten; wer den Raum verlässt, dessen
 *   offene Anteile fallen zurück in die Kiste.
 * - Verlauf: nur feste Bausteine (Art des Schritts, Kennung des Gegenstands, Zahl, Mitglied), nie Freitext (`docs/jugendschutz.md`).
 */

export const CHEST_SLOTS = 18;
export const CHEST_STACK_MAX = 99;
export const CHEST_LOG_MAX = 40;
/** So lange nach dem Eintritt dürfen Neue nur einlegen, wenn der Schalter an ist. */
export const CHEST_NEWCOMER_MS = 5 * 60_000;
export const CHEST_TAKE_WINDOW_MS = 60 * 60_000;
export const CHEST_TAKE_LIMIT_MAX = 999;
const OP_CACHE_MAX = 256;
const ITEM_PATTERN = /^[a-z0-9][a-z0-9:,.-]{0,39}$/;
export const CHEST_OP_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

export type ChestRole = 'put' | 'take';
export const CHEST_ROLES: readonly ChestRole[] = ['put', 'take'];

export interface ChestSlot {
  item: string;
  count: number;
}

export interface ChestConfig {
  /** Die Leitung hat die Kiste gesperrt (alle anderen sehen nur zu). */
  locked: boolean;
  /** Rolle für alle ohne eigene Einstellung. */
  defaultRole: ChestRole;
  /** Einwurfkiste: alle legen ein, nur die Leitung entnimmt. */
  dropbox: boolean;
  /** Höchstmenge, die eine Person je Stunde entnehmen darf; `null` = keine Grenze. */
  takeLimitPerHour: number | null;
  /** Neue Mitglieder dürfen in den ersten Minuten nur einlegen. */
  newcomerPutOnly: boolean;
}

export const CHEST_DEFAULT_CONFIG: ChestConfig = { locked: false, defaultRole: 'take', dropbox: false, takeLimitPerHour: null, newcomerPutOnly: false };

export type ChestLogKind = 'put' | 'take' | 'split' | 'role' | 'lock' | 'config';

/** Ein Schritt im Verlauf; alles feste Bausteine. `by` und `target` sind Mitglieder-Kennungen, `name` der bei Eintritt gewählte Name. */
export interface ChestLogEntry {
  at: number;
  kind: ChestLogKind;
  by: string;
  name: string;
  item?: string;
  count?: number;
  /** Bei `role`: betroffenes Mitglied und neue Rolle; bei `lock`/`config`: neuer Wert. */
  target?: string;
  role?: ChestRole;
  on?: boolean;
}

export type ChestWhy =
  | 'locked'
  | 'role'
  | 'dropbox'
  | 'newcomer'
  | 'limit'
  | 'full'
  | 'empty'
  | 'missing'
  | 'notHost'
  | 'tooFew'
  | 'tooFast'
  | 'notThere';

export type ChestResult =
  | { op: string; ok: true; act: 'put' | 'take' | 'split' | 'role' | 'config' | 'sync'; item?: string; count?: number; repeat?: true }
  | { op: string; ok: false; act: 'put' | 'take' | 'split' | 'role' | 'config' | 'sync'; why: ChestWhy; repeat?: true };

/** Ein Anteil aus dem Aufteilen, der dem Mitglied noch gutzuschreiben ist (bis `ackGrant`). */
export interface ChestGrant {
  op: string;
  item: string;
  count: number;
}

export type ChestAction =
  | { act: 'put'; item: string; count: number }
  | { act: 'take'; slot: number; count: number }
  | { act: 'split'; slot: number }
  | { act: 'role'; member: string; role: ChestRole }
  | { act: 'config'; config: Partial<ChestConfig> };

export interface ChestWho {
  id: string;
  name: string;
  host: boolean;
  joinedAt: number | undefined;
}

export interface ChestSnapshot {
  slots: (ChestSlot | null)[];
  config: ChestConfig;
  roles: Record<string, ChestRole>;
  log: ChestLogEntry[];
  grants: Record<string, ChestGrant[]>;
  counter: number;
}

export const isChestItem = (v: unknown): v is string => typeof v === 'string' && ITEM_PATTERN.test(v);
export const isChestCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= CHEST_STACK_MAX;

export function cleanChestConfig(v: unknown): Partial<ChestConfig> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const r = v as Record<string, unknown>;
  const out: Partial<ChestConfig> = {};
  for (const key of Object.keys(r)) {
    if (key === 'locked' || key === 'dropbox' || key === 'newcomerPutOnly') {
      if (typeof r[key] !== 'boolean') return null;
      out[key] = r[key] as boolean;
    } else if (key === 'defaultRole') {
      if (!(CHEST_ROLES as readonly unknown[]).includes(r[key])) return null;
      out.defaultRole = r[key] as ChestRole;
    } else if (key === 'takeLimitPerHour') {
      const n = r[key];
      if (n === null) out.takeLimitPerHour = null;
      else if (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= CHEST_TAKE_LIMIT_MAX) out.takeLimitPerHour = n;
      else return null;
    } else return null;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export class CircleChest {
  slots: (ChestSlot | null)[] = Array.from({ length: CHEST_SLOTS }, () => null);
  config: ChestConfig = { ...CHEST_DEFAULT_CONFIG };
  roles = new Map<string, ChestRole>();
  log: ChestLogEntry[] = [];
  private grants = new Map<string, ChestGrant[]>();
  private ops = new Map<string, ChestResult>();
  private takes = new Map<string, { at: number; count: number }[]>();
  private counter = 0;

  /** Enthält die Kiste etwas oder wartet noch ein Anteil (für den Schnappschuss)? */
  get used(): boolean {
    return this.slots.some((s) => s !== null) || this.grants.size > 0 || this.log.length > 0 || this.roles.size > 0 || JSON.stringify(this.config) !== JSON.stringify(CHEST_DEFAULT_CONFIG);
  }

  roleOf(memberId: string): ChestRole {
    return this.roles.get(memberId) ?? this.config.defaultRole;
  }

  /** Darf der Betrachter einlegen und entnehmen? (Anzeige; entschieden wird bei jedem Schritt neu.) */
  rightsOf(who: ChestWho, now: number): { put: boolean; take: boolean; host: boolean } {
    if (who.host) return { put: true, take: true, host: true };
    if (this.config.locked) return { put: false, take: false, host: false };
    const newcomer = this.config.newcomerPutOnly && who.joinedAt !== undefined && now - who.joinedAt < CHEST_NEWCOMER_MS;
    return { put: true, take: this.roleOf(who.id) === 'take' && !this.config.dropbox && !newcomer, host: false };
  }

  private takenInWindow(memberId: string, now: number): number {
    const list = (this.takes.get(memberId) ?? []).filter((t) => now - t.at < CHEST_TAKE_WINDOW_MS);
    if (list.length === 0) this.takes.delete(memberId);
    else this.takes.set(memberId, list);
    return list.reduce((sum, t) => sum + t.count, 0);
  }

  private room(item: string): number {
    let free = 0;
    for (const s of this.slots) free += s === null ? CHEST_STACK_MAX : s.item === item ? CHEST_STACK_MAX - s.count : 0;
    return free;
  }

  private insert(item: string, count: number): boolean {
    if (this.room(item) < count) return false;
    let left = count;
    for (const s of this.slots) {
      if (left <= 0) break;
      if (s && s.item === item && s.count < CHEST_STACK_MAX) {
        const n = Math.min(left, CHEST_STACK_MAX - s.count);
        s.count += n;
        left -= n;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i += 1) {
      if (this.slots[i] === null) {
        const n = Math.min(left, CHEST_STACK_MAX);
        this.slots[i] = { item, count: n };
        left -= n;
      }
    }
    return true;
  }

  private note(entry: ChestLogEntry): void {
    this.log.push(entry);
    while (this.log.length > CHEST_LOG_MAX) this.log.shift();
  }

  private remember(key: string, result: ChestResult): void {
    this.ops.set(key, result);
    while (this.ops.size > OP_CACHE_MAX) this.ops.delete(this.ops.keys().next().value as string);
  }

  /**
   * Ein Schritt, atomar. Dieselbe `op` desselben Mitglieds liefert die erste Antwort noch einmal (`repeat`), ohne zweite Buchung.
   * `present` sind die anwesenden Mitglieder (Kennung, Name) für das Aufteilen. `grants` sind die dabei entstandenen Anteile.
   */
  act(
    op: string,
    who: ChestWho,
    action: ChestAction,
    now: number,
    present: readonly { id: string; name: string }[] = [],
    memberKnown: (id: string) => boolean = () => true,
  ): { result: ChestResult; changed: boolean; grants: { memberId: string; grant: ChestGrant }[] } {
    const key = `${who.id}\u0000${op}`;
    const known = this.ops.get(key);
    if (known) return { result: { ...known, repeat: true }, changed: false, grants: [] };
    const fail = (why: ChestWhy) => {
      const result: ChestResult = { op, ok: false, act: action.act, why };
      this.remember(key, result);
      return { result, changed: false, grants: [] as { memberId: string; grant: ChestGrant }[] };
    };
    const rights = this.rightsOf(who, now);
    switch (action.act) {
      case 'put': {
        if (!rights.put) return fail('locked');
        if (!isChestItem(action.item) || !isChestCount(action.count)) return fail('missing');
        if (!this.insert(action.item, action.count)) return fail('full');
        this.note({ at: now, kind: 'put', by: who.id, name: who.name, item: action.item, count: action.count });
        const result: ChestResult = { op, ok: true, act: 'put', item: action.item, count: action.count };
        this.remember(key, result);
        return { result, changed: true, grants: [] };
      }
      case 'take': {
        if (!rights.take) return fail(this.config.locked ? 'locked' : this.config.dropbox ? 'dropbox' : this.config.newcomerPutOnly && this.roleOf(who.id) === 'take' ? 'newcomer' : 'role');
        const slot = Number.isInteger(action.slot) ? this.slots[action.slot] : undefined;
        if (slot === undefined) return fail('missing');
        if (slot === null) return fail('empty');
        if (!isChestCount(action.count) || action.count > slot.count) return fail('missing');
        const limit = this.config.takeLimitPerHour;
        if (!who.host && limit !== null && this.takenInWindow(who.id, now) + action.count > limit) return fail('limit');
        const item = slot.item;
        slot.count -= action.count;
        if (slot.count <= 0) this.slots[action.slot] = null;
        if (!who.host) this.takes.set(who.id, [...(this.takes.get(who.id) ?? []), { at: now, count: action.count }]);
        this.note({ at: now, kind: 'take', by: who.id, name: who.name, item, count: action.count });
        const result: ChestResult = { op, ok: true, act: 'take', item, count: action.count };
        this.remember(key, result);
        return { result, changed: true, grants: [] };
      }
      case 'split': {
        if (!who.host) return fail('notHost');
        const slot = Number.isInteger(action.slot) ? this.slots[action.slot] : undefined;
        if (slot === undefined) return fail('missing');
        if (slot === null) return fail('empty');
        const group = present.filter((p) => memberKnown(p.id));
        const share = group.length >= 2 ? Math.floor(slot.count / group.length) : 0;
        if (share < 1) return fail('tooFew');
        const item = slot.item;
        slot.count -= share * group.length;
        if (slot.count <= 0) this.slots[action.slot] = null;
        const out: { memberId: string; grant: ChestGrant }[] = [];
        for (const p of group) {
          this.counter += 1;
          const grant: ChestGrant = { op: `g${this.counter.toString(36)}`, item, count: share };
          this.grants.set(p.id, [...(this.grants.get(p.id) ?? []), grant]);
          out.push({ memberId: p.id, grant });
        }
        this.note({ at: now, kind: 'split', by: who.id, name: who.name, item, count: share * group.length });
        const result: ChestResult = { op, ok: true, act: 'split', item, count: share };
        this.remember(key, result);
        return { result, changed: true, grants: out };
      }
      case 'role': {
        if (!who.host) return fail('notHost');
        if (!(CHEST_ROLES as readonly unknown[]).includes(action.role) || !memberKnown(action.member)) return fail('notThere');
        if (this.roles.get(action.member) === action.role || (!this.roles.has(action.member) && this.config.defaultRole === action.role)) {
          const result: ChestResult = { op, ok: true, act: 'role' };
          this.remember(key, result);
          return { result, changed: false, grants: [] };
        }
        this.roles.set(action.member, action.role);
        this.note({ at: now, kind: 'role', by: who.id, name: who.name, target: action.member, role: action.role });
        const result: ChestResult = { op, ok: true, act: 'role' };
        this.remember(key, result);
        return { result, changed: true, grants: [] };
      }
      case 'config': {
        if (!who.host) return fail('notHost');
        const before = this.config;
        const next: ChestConfig = { ...before, ...action.config };
        const changedKeys = (Object.keys(next) as (keyof ChestConfig)[]).filter((k) => next[k] !== before[k]);
        this.config = next;
        for (const k of changedKeys) {
          if (k === 'locked') this.note({ at: now, kind: 'lock', by: who.id, name: who.name, on: next.locked });
          else this.note({ at: now, kind: 'config', by: who.id, name: who.name, ...(typeof next[k] === 'boolean' ? { on: next[k] as boolean } : {}) });
        }
        const result: ChestResult = { op, ok: true, act: 'config' };
        this.remember(key, result);
        return { result, changed: changedKeys.length > 0, grants: [] };
      }
    }
  }

  /** Offene Anteile eines Mitglieds (zum erneuten Anbieten nach dem Wiedereintritt). */
  pendingGrants(memberId: string): ChestGrant[] {
    return [...(this.grants.get(memberId) ?? [])];
  }

  /** Das Mitglied hat den Anteil gutgeschrieben: erst jetzt gilt er als abgeliefert. `false`, wenn er nicht (mehr) offen war. */
  ackGrant(memberId: string, op: string): boolean {
    const list = this.grants.get(memberId);
    if (!list || !list.some((g) => g.op === op)) return false;
    const rest = list.filter((g) => g.op !== op);
    if (rest.length === 0) this.grants.delete(memberId);
    else this.grants.set(memberId, rest);
    return true;
  }

  /**
   * Das Mitglied hat den Raum verlassen oder wurde entfernt: Rolle und Zähler entfallen, offene Anteile fallen zurück in die
   * Kiste (nichts geht verloren). `true`, wenn sich der Inhalt geändert hat.
   */
  removeMember(memberId: string): boolean {
    this.roles.delete(memberId);
    this.takes.delete(memberId);
    const pending = this.grants.get(memberId) ?? [];
    this.grants.delete(memberId);
    const prefix = `${memberId}\u0000`;
    for (const k of this.ops.keys()) if (k.startsWith(prefix)) this.ops.delete(k);
    let changed = false;
    for (const g of pending) if (this.insert(g.item, g.count)) changed = true;
    return changed;
  }

  toJSON(): ChestSnapshot {
    return {
      slots: this.slots.map((s) => (s ? { ...s } : null)),
      config: { ...this.config },
      roles: Object.fromEntries(this.roles),
      log: this.log.map((l) => ({ ...l })),
      grants: Object.fromEntries([...this.grants].map(([k, v]) => [k, v.map((g) => ({ ...g }))])),
      counter: this.counter,
    };
  }

  /** Aus einem Schnappschuss; Unlesbares ergibt eine leere Kiste (nie ein Absturz). */
  static restore(raw: unknown): CircleChest {
    const chest = new CircleChest();
    if (!raw || typeof raw !== 'object') return chest;
    const r = raw as Partial<ChestSnapshot>;
    try {
      if (Array.isArray(r.slots)) {
        r.slots.slice(0, CHEST_SLOTS).forEach((s, i) => {
          if (s && isChestItem(s.item) && isChestCount(s.count)) chest.slots[i] = { item: s.item, count: s.count };
        });
      }
      const config = cleanChestConfig(r.config);
      if (config) chest.config = { ...CHEST_DEFAULT_CONFIG, ...config };
      for (const [id, role] of Object.entries(r.roles ?? {})) if ((CHEST_ROLES as readonly unknown[]).includes(role) && id.length <= 40) chest.roles.set(id, role);
      for (const l of Array.isArray(r.log) ? r.log.slice(-CHEST_LOG_MAX) : []) {
        if (l && typeof l.at === 'number' && typeof l.by === 'string' && typeof l.name === 'string' && ['put', 'take', 'split', 'role', 'lock', 'config'].includes(l.kind)) {
          chest.log.push({ ...l, name: l.name.slice(0, 40) });
        }
      }
      for (const [id, list] of Object.entries(r.grants ?? {})) {
        const clean = (Array.isArray(list) ? list : []).filter((g) => g && typeof g.op === 'string' && /^g[a-z0-9]{1,8}$/.test(g.op) && isChestItem(g.item) && isChestCount(g.count));
        if (clean.length > 0) chest.grants.set(id, clean.map((g) => ({ op: g.op, item: g.item, count: g.count })));
      }
      if (typeof r.counter === 'number' && Number.isInteger(r.counter) && r.counter >= 0) chest.counter = r.counter;
    } catch {
      return new CircleChest();
    }
    return chest;
  }
}
