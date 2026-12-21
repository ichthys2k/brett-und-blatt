/*
 * Greifen zwischen Freunden im Raum (Movement-Reste #2064, Vorhaben #1758). Rein und ohne three.js, React und Netz.
 *
 * `GrabLink` verbindet die Regeln aus `playerGrab.ts` (`GrabHost`) mit den Ereignissen im Raum. Jeder Client führt
 * seinen eigenen Link; es gibt keine zentrale Leitung, der Server prüft nur Form, Umkreis, Rate und dass es nie in einer
 * öffentlichen Welt durchgeht (`packages/online/src/grab.ts`). Vertrauen schafft die Zustimmung, nicht der Absender:
 * - Wer eingeladen wird, folgt nur, wenn er selbst angenommen hat (`accept`). Ein fremdes „ja“ oder „los“ zwingt nichts.
 * - Wer einlädt, hält erst, wenn die Antwort „ja“ zu einer eigenen offenen Einladung kommt.
 * - Beide Seiten prüfen die Regeln (`grabAllowed`: nur privat, nur gleicher Kreis oder befreundet) mit ihrer eigenen
 *   Sicht des Raums; jede Seite kann jederzeit loslassen (`release`), ohne Bedingung und Wartezeit.
 * - Endet der Griff (Abstand, Ablauf, Ausstieg, öffentliche Welt), meldet jede Seite es der anderen mit „los“.
 * Alles an Anzeige sind feste Bausteine (`grabNoticeText`), nie Text von anderen.
 */
import { GRAB_INVITE_MS, GrabHost, grabHandPose, type GrabContext, type GrabEndReason, type GrabWhy } from './playerGrab';

type Pos = readonly [number, number, number];

/** Draht-Ereignis; Form und Prüfung am Server in `packages/online/src/grab.ts`. */
export interface GrabWire {
  type: 'grab';
  op: 'invite' | 'ja' | 'nein' | 'los';
  by: string;
  to: string;
}

/** Höchstens so viele offene Einladungen an mich gleichzeitig. */
export const GRAB_MAX_INCOMING = 3;

/** Umgebung bei jedem Aufruf: wer ich bin, wo die anderen sind, wen ich ausgeblendet habe. */
export interface GrabEnv {
  now: number;
  own: string;
  pos: (id: string) => Pos | null;
  yaw: (id: string) => number | null;
  /** Für mich ausgeblendet (lokal, gemeldet oder vom Server): Einladungen von dort entfallen. */
  hidden?: (id: string) => boolean;
  /** Ruhemodus: Einladungen von anderen werden nicht gezeigt. */
  calm?: boolean;
}

export type GrabNotice = 'invited' | 'sent' | 'started' | 'declined' | 'ended' | 'tooFar' | 'timeout' | 'public';

export type GrabEffect = { kind: 'send'; event: GrabWire } | { kind: 'notice'; key: GrabNotice; who: string };

export type GrabInviteResult = { ok: true; effects: GrabEffect[] } | { ok: false; why: GrabWhy };

/** Feste Hinweistexte; `name` ist der selbst gewählte Anzeigename aus dem Raum. */
export function grabNoticeText(key: GrabNotice, name: string): string {
  switch (key) {
    case 'invited':
      return `${name} möchte dich an der Hand mitnehmen.`;
    case 'sent':
      return `${name} wurde gefragt.`;
    case 'started':
      return `Du gehst mit ${name} an der Hand.`;
    case 'declined':
      return `${name} möchte gerade nicht.`;
    case 'ended':
      return 'Die Hand ist wieder los.';
    case 'tooFar':
      return 'Ihr seid zu weit auseinander, die Hand ist los.';
    case 'timeout':
      return 'Das war eine lange Strecke: Die Hand ist los, ihr könnt neu fragen.';
    case 'public':
      return 'Hier geht das Mitnehmen nicht.';
  }
}

/** Feste Gründe, warum eine Einladung nicht geht. */
export function grabWhyText(why: GrabWhy): string {
  switch (why) {
    case 'public':
      return 'In dieser Welt geht Mitnehmen nicht, nur in privaten Räumen.';
    case 'notFriends':
      return 'Mitnehmen geht nur unter Freunden im selben privaten Raum.';
    case 'self':
      return 'Das geht nur mit anderen.';
    case 'busy':
      return 'Ihr haltet schon jemanden oder werdet gehalten.';
    case 'far':
      return 'Geh näher heran, dann kannst du fragen.';
    case 'noInvite':
      return 'Die Einladung ist nicht mehr da.';
    case 'cooldown':
      return 'Gerade nicht, warte einen Augenblick.';
    case 'noGrab':
      return 'Da ist niemand an der Hand.';
    case 'off':
      return 'Mitnehmen ist ausgeschaltet.';
  }
}

const endNotice = (reason: GrabEndReason | undefined): GrabNotice => {
  if (reason === 'far') return 'tooFar';
  if (reason === 'timeout') return 'timeout';
  if (reason === 'public') return 'public';
  return 'ended';
};

export class GrabLink {
  private readonly host: GrabHost;
  /** Einladungen an mich: Absender → Zeitpunkt. */
  private readonly incomingAt = new Map<string, number>();
  /** Einladungen von mir: Ziel → Zeitpunkt. */
  private readonly outgoingAt = new Map<string, number>();
  private revision = 0;

  constructor(ctx: () => GrabContext) {
    this.host = new GrabHost(ctx);
  }

  /** Zählt bei jeder Änderung hoch; die Oberfläche zeichnet damit neu. */
  get version(): number {
    return this.revision;
  }

  /** Offene Einladungen an mich (Absender-Kennungen). */
  incoming(): string[] {
    return [...this.incomingAt.keys()];
  }

  /** Wem habe ich eine Einladung geschickt und warte noch? */
  outgoing(): string[] {
    return [...this.outgoingAt.keys()];
  }

  /** Mein Griff: wer hält, wer wird gehalten; `null` ohne. */
  grip(own: string): { holder: string; held: string; role: 'holder' | 'held'; partner: string } | null {
    const g = this.host.grips().find((x) => x.holder === own || x.held === own);
    if (!g) return null;
    return { holder: g.holder, held: g.held, role: g.holder === own ? 'holder' : 'held', partner: g.holder === own ? g.held : g.holder };
  }

  /** Wo ich hingehöre, wenn ich gehalten werde (neben dem Halter); sonst `null`. */
  followPose(env: GrabEnv): { pos: [number, number, number]; yaw: number } | null {
    const g = this.grip(env.own);
    if (!g || g.role !== 'held') return null;
    const p = env.pos(g.holder);
    const yaw = env.yaw(g.holder);
    return p && yaw !== null ? grabHandPose(p, yaw) : null;
  }

  /** Ich lade jemanden zum Mitnehmen ein (die Person muss annehmen). */
  invite(to: string, env: GrabEnv): GrabInviteResult {
    const r = this.host.invite(env.own, to, env.pos, env.now);
    if (!r.ok) return r;
    this.outgoingAt.set(to, env.now);
    this.touch();
    return {
      ok: true,
      effects: [
        { kind: 'send', event: { type: 'grab', op: 'invite', by: env.own, to } },
        { kind: 'notice', key: 'sent', who: to },
      ],
    };
  }

  /** Ich nehme eine Einladung an: erst jetzt folge ich. */
  accept(from: string, env: GrabEnv): GrabInviteResult {
    const r = this.host.accept(env.own, from, env.pos, env.now);
    if (!r.ok) {
      if (r.why === 'noInvite' || r.why === 'public' || r.why === 'notFriends') this.incomingAt.delete(from);
      this.touch();
      return r;
    }
    this.incomingAt.delete(from);
    this.touch();
    return {
      ok: true,
      effects: [
        { kind: 'send', event: { type: 'grab', op: 'ja', by: env.own, to: from } },
        { kind: 'notice', key: 'started', who: from },
      ],
    };
  }

  decline(from: string, env: GrabEnv): GrabEffect[] {
    if (!this.incomingAt.delete(from)) return [];
    this.host.decline(env.own, from, env.now);
    this.touch();
    return [{ kind: 'send', event: { type: 'grab', op: 'nein', by: env.own, to: from } }];
  }

  /** Loslassen: jederzeit, von beiden Seiten, ohne Bedingung. Auch offene Einladungen von mir werden zurückgenommen. */
  release(env: GrabEnv): GrabEffect[] {
    const out: GrabEffect[] = [];
    const g = this.grip(env.own);
    if (g) {
      this.host.release(env.own);
      this.host.drain();
      out.push({ kind: 'send', event: { type: 'grab', op: 'los', by: env.own, to: g.partner } });
      out.push({ kind: 'notice', key: 'ended', who: g.partner });
    }
    for (const to of this.outgoingAt.keys()) out.push({ kind: 'send', event: { type: 'grab', op: 'los', by: env.own, to } });
    this.outgoingAt.clear();
    this.touch();
    return out;
  }

  /** Ereignis eines anderen; der Absender (`from`) kommt vom Transport und ist nicht fälschbar. */
  receive(from: string, ev: unknown, env: GrabEnv): GrabEffect[] {
    if (!ev || typeof ev !== 'object') return [];
    const w = ev as Partial<GrabWire>;
    if (w.type !== 'grab' || w.by !== from || w.to !== env.own || from === env.own) return [];
    switch (w.op) {
      case 'invite': {
        if (env.calm || env.hidden?.(from) || this.incomingAt.size >= GRAB_MAX_INCOMING) return [];
        // Die eigene Sicht prüft Raum, Kreis, Abstand und Pausen; was nicht passt, wird still verworfen.
        if (!this.host.invite(from, env.own, env.pos, env.now).ok) return [];
        this.incomingAt.set(from, env.now);
        this.touch();
        return [{ kind: 'notice', key: 'invited', who: from }];
      }
      case 'ja': {
        if (!this.outgoingAt.has(from)) return [];
        this.outgoingAt.delete(from);
        const r = this.host.accept(from, env.own, env.pos, env.now);
        this.touch();
        // Passt es bei mir nicht mehr (zu weit, öffentlich), gebe ich die Hand wieder frei.
        if (!r.ok) return [{ kind: 'send', event: { type: 'grab', op: 'los', by: env.own, to: from } }];
        return [{ kind: 'notice', key: 'started', who: from }];
      }
      case 'nein': {
        if (!this.outgoingAt.delete(from)) return [];
        this.host.decline(from, env.own, env.now);
        this.touch();
        return [{ kind: 'notice', key: 'declined', who: from }];
      }
      case 'los': {
        const had = this.incomingAt.delete(from) || this.outgoingAt.delete(from);
        const g = this.grip(env.own);
        if (g && g.partner === from) {
          this.host.release(env.own);
          this.host.drain();
          this.touch();
          return [{ kind: 'notice', key: 'ended', who: from }];
        }
        if (had) this.touch();
        return [];
      }
      default:
        return [];
    }
  }

  /** Jemand ist gegangen: Einladungen und Griffe mit ihm enden ohne Nachricht (er ist nicht mehr da). */
  leave(id: string): GrabEffect[] {
    this.incomingAt.delete(id);
    this.outgoingAt.delete(id);
    this.host.leave(id);
    const gone = this.host.drain().filter((e) => e.kind === 'ended');
    this.touch();
    return gone.length > 0 ? [{ kind: 'notice', key: 'ended', who: id }] : [];
  }

  /** Regelmäßig aufrufen (etwa 5-mal je Sekunde): Ablauf, Abstand, Wechsel in eine öffentliche Welt. */
  tick(env: GrabEnv): GrabEffect[] {
    const out: GrabEffect[] = [];
    let changed = false;
    for (const map of [this.incomingAt, this.outgoingAt]) {
      for (const [id, at] of map) {
        if (env.now - at > GRAB_INVITE_MS) {
          map.delete(id);
          changed = true;
        }
      }
    }
    this.host.tick(env.pos, env.now);
    for (const e of this.host.drain()) {
      if (e.kind !== 'ended') continue;
      changed = true;
      const partner = e.holder === env.own ? e.held : e.holder;
      out.push({ kind: 'send', event: { type: 'grab', op: 'los', by: env.own, to: partner } });
      out.push({ kind: 'notice', key: endNotice(e.reason), who: partner });
    }
    if (changed) this.touch();
    return out;
  }

  private touch(): void {
    this.revision += 1;
  }
}
