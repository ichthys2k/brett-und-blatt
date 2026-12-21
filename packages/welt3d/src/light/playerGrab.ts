/*
 * Greifen zwischen Spielern (Movement-Reste #2064, Vorhaben #1758). Rein und ohne three.js.
 *
 * Grundregel (Cornelius): nur unter Freunden bzw. in privaten Sitzungen, nie in öffentlichen Welten (Dorf, Taverne,
 * offene Räume). Dazu gewaltfrei und freiwillig:
 * - Einladung und Zustimmung: A bietet B die Hand an („Mitnehmen“), B muss annehmen. Ohne Zustimmung geschieht nichts.
 * - Das Gegriffene geht nur an die Hand: B bleibt an der Seite von A (festes Maß, `grabHandPose`). Kein Werfen, kein
 *   Schleudern, kein Schaden, kein Festhalten gegen den Willen.
 * - Jeder von beiden kann jederzeit loslassen (`release`), sofort und ohne Abklingzeit für den Loslassenden.
 * - Reißt die Verbindung ab (zu weit, Ablauf, Pause, Ausstieg, Wechsel in eine öffentliche Welt), endet das Greifen von selbst.
 * - Keine Ketten: Wer hält oder gehalten wird, nimmt niemand weiteren; ein Spieler hält höchstens einen.
 *
 * Wer das Greifen im Raum zulässt (privat, Kreis), entscheidet die Welt über `GrabContext`; die Spielleitung (Host) führt
 * `GrabHost`, der Client zeigt nur an. Keine Texte, nur feste Bausteine.
 */

/** Höchstens so weit auseinander darf eine Einladung angenommen werden (Blöcke). */
export const GRAB_REACH = 2.5;
/** Weiter als das reißt die Hand ab. */
export const GRAB_BREAK_DISTANCE = 5;
/** Wie lange eine Einladung offen bleibt. */
export const GRAB_INVITE_MS = 10_000;
/** Höchstdauer eines Griffs, danach muss neu eingeladen werden (Pausen für beide, kein Dauerzustand). */
export const GRAB_MAX_MS = 60_000;
/** Nach einer abgelehnten Einladung lädt der Einladende dieselbe Person erst nach dieser Pause wieder ein. */
export const GRAB_DECLINE_COOLDOWN_MS = 5_000;
/** Abstand des Gegriffenen seitlich vom Halter (Blöcke). */
export const GRAB_HAND_OFFSET = 0.9;

/** Wer greift hier? Aus Raum und Kreis, nie aus Eingaben des Gegenübers. */
export interface GrabContext {
  /** Öffentliche Welt (Dorf, Taverne, offene Räume): Greifen ist dort immer aus. */
  publicWorld: boolean;
  /** Kennung des Kreises (Party, Klasse, Raumcode) für beide Seiten; `null` ohne. */
  groupOf: (memberId: string) => string | null;
  /** Befreundet im Sinne der Welt (z. B. aus der Freundesliste); optional, Kreis genügt sonst. */
  areFriends?: (a: string, b: string) => boolean;
}

export type GrabWhy = 'public' | 'notFriends' | 'self' | 'busy' | 'far' | 'noInvite' | 'cooldown' | 'noGrab' | 'off';

export type GrabResult = { ok: true } | { ok: false; why: GrabWhy };

/** Darf `a` überhaupt `b` zum Mitnehmen einladen? (Nur die Zulassung, noch ohne Abstand.) */
export function grabAllowed(ctx: GrabContext, a: string, b: string): GrabResult {
  if (a === b) return { ok: false, why: 'self' };
  if (ctx.publicWorld) return { ok: false, why: 'public' };
  const ga = ctx.groupOf(a);
  const gb = ctx.groupOf(b);
  const sameCircle = ga !== null && ga === gb;
  const friends = ctx.areFriends?.(a, b) === true;
  return sameCircle || friends ? { ok: true } : { ok: false, why: 'notFriends' };
}

interface Invite {
  from: string;
  to: string;
  at: number;
}

interface Grip {
  holder: string;
  held: string;
  since: number;
}

export type GrabEndReason = 'release' | 'far' | 'expired' | 'left' | 'public' | 'declined' | 'timeout';

export interface GrabEvent {
  kind: 'invited' | 'started' | 'ended';
  holder: string;
  held: string;
  reason?: GrabEndReason;
}

type Pos = readonly [number, number, number];

const dist2d = (a: Pos, b: Pos) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Zustand des Greifens in einem Raum; wird von der Spielleitung geführt, der Client bekommt `grips()` als Anzeige. */
export class GrabHost {
  private invites: Invite[] = [];
  private gripList: Grip[] = [];
  private declined = new Map<string, number>();
  private events: GrabEvent[] = [];

  constructor(private readonly ctx: () => GrabContext) {}

  /** Ereignisse seit dem letzten Abholen (für Anzeige und Ton). */
  drain(): GrabEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  grips(): readonly Readonly<Grip>[] {
    return this.gripList;
  }

  /** Wer hält diesen Spieler gerade, oder `null`. */
  holderOf(held: string): string | null {
    return this.gripList.find((g) => g.held === held)?.holder ?? null;
  }

  /** Hält oder wird dieser Spieler gerade gehalten? */
  isBusy(id: string): boolean {
    return this.gripList.some((g) => g.holder === id || g.held === id);
  }

  invite(from: string, to: string, pos: (id: string) => Pos | null, now: number): GrabResult {
    const allowed = grabAllowed(this.ctx(), from, to);
    if (!allowed.ok) return allowed;
    if (this.isBusy(from) || this.isBusy(to)) return { ok: false, why: 'busy' };
    const a = pos(from);
    const b = pos(to);
    if (!a || !b || dist2d(a, b) > GRAB_REACH) return { ok: false, why: 'far' };
    const wait = this.declined.get(`${from}>${to}`);
    if (wait !== undefined && now < wait) return { ok: false, why: 'cooldown' };
    this.invites = this.invites.filter((i) => !(i.from === from && i.to === to));
    this.invites.push({ from, to, at: now });
    this.events.push({ kind: 'invited', holder: from, held: to });
    return { ok: true };
  }

  /** `to` nimmt die Einladung von `from` an; erst jetzt entsteht der Griff. */
  accept(to: string, from: string, pos: (id: string) => Pos | null, now: number): GrabResult {
    const idx = this.invites.findIndex((i) => i.from === from && i.to === to && now - i.at <= GRAB_INVITE_MS);
    if (idx < 0) return { ok: false, why: 'noInvite' };
    const allowed = grabAllowed(this.ctx(), from, to);
    if (!allowed.ok) {
      this.invites.splice(idx, 1);
      return allowed;
    }
    if (this.isBusy(from) || this.isBusy(to)) return { ok: false, why: 'busy' };
    const a = pos(from);
    const b = pos(to);
    if (!a || !b || dist2d(a, b) > GRAB_REACH) return { ok: false, why: 'far' };
    this.invites = this.invites.filter((i) => i.from !== from && i.to !== to && i.from !== to && i.to !== from);
    this.gripList.push({ holder: from, held: to, since: now });
    this.events.push({ kind: 'started', holder: from, held: to });
    return { ok: true };
  }

  decline(to: string, from: string, now: number): GrabResult {
    const idx = this.invites.findIndex((i) => i.from === from && i.to === to);
    if (idx < 0) return { ok: false, why: 'noInvite' };
    this.invites.splice(idx, 1);
    this.declined.set(`${from}>${to}`, now + GRAB_DECLINE_COOLDOWN_MS);
    return { ok: true };
  }

  /** Jeder der beiden darf jederzeit loslassen; es gibt dafür keine Bedingung. */
  release(by: string): GrabResult {
    const idx = this.gripList.findIndex((g) => g.holder === by || g.held === by);
    if (idx < 0) return { ok: false, why: 'noGrab' };
    this.end(idx, 'release');
    return { ok: true };
  }

  /** Spieler hat den Raum verlassen: Einladungen und Griffe enden. */
  leave(id: string): void {
    this.invites = this.invites.filter((i) => i.from !== id && i.to !== id);
    for (let i = this.gripList.length - 1; i >= 0; i--) {
      const g = this.gripList[i]!;
      if (g.holder === id || g.held === id) this.end(i, 'left');
    }
  }

  /** Regelmäßig aufrufen (Spielleitungs-Takt): Ablauf, Abstand und Wechsel in eine öffentliche Welt. */
  tick(pos: (id: string) => Pos | null, now: number): void {
    this.invites = this.invites.filter((i) => now - i.at <= GRAB_INVITE_MS);
    for (const [k, until] of this.declined) if (now >= until) this.declined.delete(k);
    const ctx = this.ctx();
    for (let i = this.gripList.length - 1; i >= 0; i--) {
      const g = this.gripList[i]!;
      const a = pos(g.holder);
      const b = pos(g.held);
      if (ctx.publicWorld || !grabAllowed(ctx, g.holder, g.held).ok) this.end(i, 'public');
      else if (!a || !b) this.end(i, 'left');
      else if (dist2d(a, b) > GRAB_BREAK_DISTANCE) this.end(i, 'far');
      else if (now - g.since >= GRAB_MAX_MS) this.end(i, 'timeout');
    }
  }

  private end(idx: number, reason: GrabEndReason): void {
    const [g] = this.gripList.splice(idx, 1);
    if (g) this.events.push({ kind: 'ended', holder: g.holder, held: g.held, reason });
  }
}

/**
 * Platz des Gegriffenen neben dem Halter: seitlich rechts (aus Sicht des Halters), gleiche Höhe und Blickrichtung. Rein
 * Anzeige und Folgeposition; Kollision regelt die Bewegung des Gegriffenen weiter wie sonst.
 */
export function grabHandPose(holderPos: Pos, holderYaw: number): { pos: [number, number, number]; yaw: number } {
  const rx = Math.cos(holderYaw);
  const rz = -Math.sin(holderYaw);
  return { pos: [holderPos[0] + rx * GRAB_HAND_OFFSET, holderPos[1], holderPos[2] + rz * GRAB_HAND_OFFSET], yaw: holderYaw };
}
