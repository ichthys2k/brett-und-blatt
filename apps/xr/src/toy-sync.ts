/**
 * Gemeinsame Spielsachen (#1121, nach VR-Taverne T10 #917): Wer ein Spielzeug wirft oder anschubst,
 * rechnet es selbst und schickt seine Lage etwa zehnmal je Sekunde an die anderen im Raum; dort
 * folgt es nur (ohne eigene Physik), bis es liegt. Die letzte Lage („liegt“) kommt sicher an,
 * damit alle dieselbe Augenzahl sehen. Aufräumen gilt für alle.
 *
 * Hier nur Nachrichten, Prüfung und Regeln, ohne three.js und ohne Netz: reine Rechnung zum Testen.
 * Gesendet wird über den verlässlichen Kanal „ereignis“ von `RtcMesh` (`packages/rtc`).
 */
import { TOYS, toyRestCenter, toyStore } from './toys';
import type { Vec3 } from './world';

export type Quat = [number, number, number, number];

/** Lage eines Spielzeugs; `rest`: es liegt (letzte Lage dieses Wurfs). */
export interface ToyPose {
  id: string;
  p: Vec3;
  q: Quat;
  rest: boolean;
}

export type ToyMessage = { kind: 'poses'; poses: ToyPose[] } | { kind: 'tidy' };

/** So oft schickt der Werfende die Lage seiner bewegten Spielsachen (ms). */
export const SEND_EVERY_MS = 100;
/** Kommt so lange nichts vom Werfenden (Verbindung weg), bleibt das Spielzeug, wo es ist (ms). */
export const FOLLOW_TIMEOUT_MS = 2000;
/** Spätestens nach dieser Zeit gilt ein Wurf als beendet, auch wenn die Physik noch wackelt (ms). */
export const MAX_THROW_MS = 8000;
/** Ab dieser Geschwindigkeit (m/s) gilt ein liegendes Spielzeug als angeschubst. */
export const PUSH_SPEED = 0.15;
/** Weiter als so viele Meter von seinem Platz kann ein Spielzeug nicht sein (Prüfung fremder Lagen). */
const MAX_FROM_HOME = 6;

const ids = new Set(TOYS.map((t) => t.id));
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r4 = (n: number) => Math.round(n * 10000) / 10000;

export function encodeToyMessage(m: ToyMessage): string {
  if (m.kind === 'tidy') return JSON.stringify({ t: 'a' });
  return JSON.stringify({ t: 'z', s: m.poses.map((s) => [s.id, s.p.map(r3), s.q.map(r4), s.rest ? 1 : 0]) });
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Prüft eine fremde Nachricht; Unbrauchbares wird verworfen (unbekannte Spielsachen, wilde Lagen). */
export function decodeToyMessage(text: string): ToyMessage | null {
  let data: { t?: unknown; s?: unknown };
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  if (data.t === 'a') return { kind: 'tidy' };
  if (data.t !== 'z' || !Array.isArray(data.s) || data.s.length === 0 || data.s.length > TOYS.length) return null;
  const poses: ToyPose[] = [];
  for (const entry of data.s) {
    if (!Array.isArray(entry) || entry.length !== 4) return null;
    const [id, p, q, rest] = entry as unknown[];
    if (typeof id !== 'string' || !ids.has(id) || poses.some((s) => s.id === id)) return null;
    if (!Array.isArray(p) || p.length !== 3 || !p.every(finite)) return null;
    if (!Array.isArray(q) || q.length !== 4 || !q.every(finite)) return null;
    if (rest !== 0 && rest !== 1) return null;
    const home = toyRestCenter(TOYS.find((t) => t.id === id)!);
    if (Math.hypot(p[0] - home[0], p[1] - home[1], p[2] - home[2]) > MAX_FROM_HOME) return null;
    const len = Math.hypot(q[0], q[1], q[2], q[3]);
    if (len < 0.5 || len > 1.5) return null;
    poses.push({ id, p: [p[0], p[1], p[2]], q: [q[0] / len, q[1] / len, q[2] / len, q[3] / len], rest: rest === 1 });
  }
  return { kind: 'poses', poses };
}

/**
 * Werfen zwei Personen dasselbe Spielzeug fast gleichzeitig, rechnen beide und senden. Damit es
 * nicht zwei Wahrheiten gibt, gewinnt auf beiden Seiten dieselbe: die kleinere Mitglieds-Kennung.
 * `true`: Die fremde Lage gilt (ich gebe ab).
 */
export function remoteWins(me: string, from: string, iOwnIt: boolean): boolean {
  return !iOwnIt || from < me;
}

/** Ratenbremse je Absender (öffentliche Taverne): höchstens `perSecond` Nachrichten, kurz auch mehr. */
export class MessageBudget {
  private tokens = new Map<string, { left: number; at: number }>();
  constructor(
    private readonly perSecond = 30,
    private readonly burst = 40,
  ) {}

  take(from: string, now: number): boolean {
    const t = this.tokens.get(from) ?? { left: this.burst, at: now };
    t.left = Math.min(this.burst, t.left + ((now - t.at) / 1000) * this.perSecond);
    t.at = now;
    this.tokens.set(from, t);
    if (t.left < 1) return false;
    t.left -= 1;
    return true;
  }

  forget(from: string): void {
    this.tokens.delete(from);
  }
}

/** Schritt der Nachführung: Anteil des Weges zum Ziel in diesem Bild (weich, aber ohne Nachhinken). */
export function followStep(dtSeconds: number): number {
  return Math.min(1, Math.max(0, dtSeconds) * 12);
}

interface Follow {
  from: string;
  p: Vec3;
  q: Quat;
  rest: boolean;
  /** Ortszeit des Eingangs. */
  at: number;
}

/**
 * Abgleich der Spielsachen zwischen den Geräten eines Raums. `peers.ts` verbindet ihn mit dem
 * Datenkanal, `scene/Toys.tsx` fragt je Bild, wer ein Spielzeug gerade rechnet.
 */
export class ToySync {
  me = '';
  private send: ((text: string, to?: string) => void) | null = null;
  /** Wer ein Spielzeug gerade rechnet (ich oder jemand anderes); fehlt, wenn es liegt. */
  readonly owner = new Map<string, string>();
  /** Wer es zuletzt bewegt hat (schickt Nachzüglern die Lage). */
  readonly lastOwner = new Map<string, string>();
  /** Letzte Ruhelage, wenn sie nicht der Platz ist. */
  readonly rest = new Map<string, { p: Vec3; q: Quat }>();
  /** Fremde Lage, der das Spielzeug hier folgt. */
  readonly follow = new Map<string, Follow>();
  /** Lage der Körper in diesem Bild (für Messungen und Probe im Browser, `__xrSpielsachenAbgleich`). */
  readonly seen = new Map<string, { p: Vec3; q: Quat }>();
  private budget = new MessageBudget();
  private pending = new Map<string, ToyPose>();
  private flushQueued = false;

  /** Mit dem Datenkanal verbinden (`send` schickt verlässlich, an eine Brille oder an alle). */
  connect(me: string, send: (text: string, to?: string) => void): void {
    this.me = me;
    this.send = send;
  }

  /** Verbindung lösen – nur, wenn es noch diese ist (ein neuer Raum hat sich womöglich schon verbunden). */
  disconnect(send: (text: string, to?: string) => void): void {
    if (this.send !== send) return;
    this.send = null;
    this.follow.clear();
    for (const [id, who] of this.owner) if (who !== this.me) this.owner.delete(id);
  }

  isMine(id: string): boolean {
    return this.owner.get(id) === this.me;
  }

  /** Ich werfe oder schubse es an: ab jetzt rechne ich es und sende. */
  claim(id: string): void {
    this.owner.set(id, this.me);
    this.follow.delete(id);
  }

  /** Eigene Lage melden (gebündelt: alle Spielsachen eines Bildes in einer Nachricht). */
  report(pose: ToyPose): void {
    if (!this.isMine(pose.id)) return;
    if (pose.rest) {
      this.owner.delete(pose.id);
      this.lastOwner.set(pose.id, this.me);
      this.rest.set(pose.id, { p: pose.p, q: pose.q });
    }
    this.pending.set(pose.id, pose);
    if (this.flushQueued) return;
    this.flushQueued = true;
    queueMicrotask(() => this.flush());
  }

  private flush(): void {
    this.flushQueued = false;
    const poses = [...this.pending.values()];
    this.pending.clear();
    if (poses.length > 0) this.send?.(encodeToyMessage({ kind: 'poses', poses }));
  }

  /** Aufräumen hier am Gerät: alles vergessen und den anderen sagen. */
  tidyLocal(): void {
    this.forgetAll();
    this.send?.(encodeToyMessage({ kind: 'tidy' }));
  }

  private forgetAll(): void {
    this.owner.clear();
    this.lastOwner.clear();
    this.rest.clear();
    this.follow.clear();
    this.pending.clear();
  }

  /**
   * Nachricht einer anderen Brille. Rückgabe: was die Szene tun muss – `tidy` (alles zurücklegen)
   * oder `load` (Physik laden, damit das Spielzeug sich bewegen kann).
   */
  receive(from: string, text: string, now: number): 'tidy' | 'load' | null {
    if (!this.budget.take(from, now)) return null;
    const message = decodeToyMessage(text);
    if (!message) return null;
    if (message.kind === 'tidy') {
      this.forgetAll();
      return 'tidy';
    }
    let any = false;
    for (const pose of message.poses) {
      if (!remoteWins(this.me, from, this.isMine(pose.id))) continue;
      any = true;
      if (pose.rest) {
        this.owner.delete(pose.id);
        this.rest.set(pose.id, { p: pose.p, q: pose.q });
      } else this.owner.set(pose.id, from);
      this.lastOwner.set(pose.id, from);
      this.follow.set(pose.id, { from, p: pose.p, q: pose.q, rest: pose.rest, at: now });
    }
    return any ? 'load' : null;
  }

  /** Eine Brille ist neu verbunden: Ihr fehlt, wo meine zuletzt geworfenen Spielsachen liegen. */
  greet(peer: string): void {
    const poses: ToyPose[] = [];
    for (const [id, who] of this.lastOwner) {
      const at = this.rest.get(id);
      if (who === this.me && at && !this.owner.has(id)) poses.push({ id, p: at.p, q: at.q, rest: true });
    }
    if (poses.length > 0) this.send?.(encodeToyMessage({ kind: 'poses', poses }), peer);
  }

  /** Die Nachführung ist am Ziel bzw. der Werfende schweigt: das Spielzeug gehört wieder der eigenen Physik. */
  release(id: string): void {
    const f = this.follow.get(id);
    this.follow.delete(id);
    if (f && this.owner.get(id) === f.from) this.owner.delete(id);
  }
}

export const toySync = new ToySync();

// Aufräumen am eigenen Gerät gilt für alle im Raum.
toyStore.afterLocalTidy = () => toySync.tidyLocal();

// Für Probe und Messung im Browser lesbar (keine Geheimnisse, nur Lagen der Spielsachen).
if (typeof window !== 'undefined') (window as unknown as { __xrSpielsachenAbgleich?: ToySync }).__xrSpielsachenAbgleich = toySync;
