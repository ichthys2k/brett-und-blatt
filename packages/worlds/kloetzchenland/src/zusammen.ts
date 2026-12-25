/*
 * Highfive und Gruppen in Klötzchenland (Vorhaben #1865, L3 #1870 und L4 #1871).
 * Reine Logik ohne three, React und DOM: ein Zustandsautomat, der Ereignisse annimmt und Wirkungen zurückgibt
 * (`Effect`: senden, Geste spielen, Hinweis). Der Server prüft nur Form, Absender, Umkreis und Rate
 * (`packages/online/src/social.ts`); Einladung, Zustimmung und Gruppenstand führen die Clients im Ereignisstrom.
 *
 * Jugendschutz (`docs/jugendschutz.md`): Nichts davon trägt Freitext. Gruppen haben nur eine Farbe und ein Symbol aus
 * festen Listen, nie einen Namen. Ausgeblendete Personen können nicht einladen, ihre Einladungen werden nicht gezeigt;
 * im Ruhemodus werden Einladungen von Fremden nicht gezeigt. Einladungen laufen von selbst ab.
 */
import {
  isRoomInvite,
  GROUP_COLORS,
  GROUP_INVITE_RADIUS,
  GROUP_INVITE_TTL_MS,
  GROUP_MAX,
  GROUP_SYMBOLS,
  HIGHFIVE_RADIUS,
  HIGHFIVE_TTL_MS,
  SOCIAL_RANGE_SLACK,
  isGroupColor,
  isGroupSymbol,
  parseRoomCode,
  type GroupColor,
  type GroupSymbol,
} from '@brett-und-blatt/online';

/** Aktion der Figur beim gemeinsamen Highfive (siehe `resolveWorldActionClip`). */
export const HIGHFIVE_ACTION = 'klatschen';
/** So lange spielt die Figur die Highfive-Geste (Millisekunden). */
export const HIGHFIVE_ANIM_MS = 1200;
/** Eine Raumeinladung der Gruppe bleibt so lange offen (Millisekunden). */
export const ROOM_OFFER_TTL_MS = 120_000;
/** Wie lange wartet, wer zugestimmt hat, auf den Gruppenstand der Leitung (Millisekunden). */
export const JOIN_WAIT_MS = 10_000;
/** Höchstens so viele offene Einladungen gleichzeitig, damit niemand zugeschüttet wird. */
export const MAX_OPEN_INVITES = 3;

export type SocialEvent =
  | { type: 'highfive'; to: string; by: string }
  | { type: 'highfive-ja'; to: string; by: string }
  | { type: 'group-invite'; to: string; by: string }
  | { type: 'group-ja'; to: string; by: string }
  | { type: 'group'; to: string; by: string; color: GroupColor; symbol: GroupSymbol; members: string[] }
  | { type: 'group-leave'; to: string; by: string }
  | { type: 'group-room'; to: string; by: string; code: string; key?: string };


export interface Group {
  color: GroupColor;
  symbol: GroupSymbol;
  /** Die Leitung steht vorn; geht sie, rückt die nächste Person nach. */
  members: string[];
}

export type Effect =
  | { kind: 'send'; event: SocialEvent }
  | { kind: 'gesture'; action: string; ms: number }
  | { kind: 'notice'; text: string };

/** Umgebung beim Aufruf: wer ist wer, wer ist weg, wie weit ist jemand entfernt. */
export interface SocialCtx {
  now: number;
  /** Eigene Kennung. */
  own: string;
  /** Für mich ausgeblendet (lokal, gemeldet oder vom Server vorübergehend). */
  hidden: (id: string) => boolean;
  /** Ruhemodus an? */
  calm: boolean;
  /** Abstand in Blöcken (x/z) oder `null`, wenn die Person nicht in der Welt ist. */
  distance: (id: string) => number | null;
  /** Anzeigename aus dem Raum (nie aus einem Ereignis). */
  name: (id: string) => string;
}

export type InviteResult = { ok: true; effects: Effect[] } | { ok: false; reason: string };

/** Farbe und Symbol einer neuen Gruppe, fest aus der Kennung der Leitung abgeleitet (keine Wahl, kein Text). */
export function groupLook(leaderId: string): { color: GroupColor; symbol: GroupSymbol } {
  let h = 2166136261;
  for (let i = 0; i < leaderId.length; i += 1) h = Math.imul(h ^ leaderId.charCodeAt(i), 16777619) >>> 0;
  return { color: GROUP_COLORS[h % GROUP_COLORS.length]!, symbol: GROUP_SYMBOLS[(h >>> 8) % GROUP_SYMBOLS.length]! };
}

/** Anzeigenamen und Farbwerte des Namensbands (nur feste Listen). */
export const GROUP_COLOR_LOOK: Readonly<Record<GroupColor, { label: string; bg: string; fg: string }>> = {
  rot: { label: 'Rot', bg: '#c0392b', fg: '#ffffff' },
  blau: { label: 'Blau', bg: '#2e6fd0', fg: '#ffffff' },
  gruen: { label: 'Grün', bg: '#2f8f4e', fg: '#ffffff' },
  gelb: { label: 'Gelb', bg: '#f1c40f', fg: '#1b2631' },
  lila: { label: 'Lila', bg: '#7d3cb5', fg: '#ffffff' },
  orange: { label: 'Orange', bg: '#e67e22', fg: '#1b2631' },
  tuerkis: { label: 'Türkis', bg: '#1ba5a5', fg: '#1b2631' },
  rosa: { label: 'Rosa', bg: '#ec7fb0', fg: '#1b2631' },
};
export const GROUP_SYMBOL_LOOK: Readonly<Record<GroupSymbol, { label: string; glyph: string }>> = {
  kreis: { label: 'Kreis', glyph: '●' },
  raute: { label: 'Raute', glyph: '◆' },
  dreieck: { label: 'Dreieck', glyph: '▲' },
  quadrat: { label: 'Quadrat', glyph: '■' },
  ring: { label: 'Ring', glyph: '○' },
  sechseck: { label: 'Sechseck', glyph: '⬢' },
  halbkreis: { label: 'Halbkreis', glyph: '◐' },
  pfeil: { label: 'Pfeil', glyph: '▶' },
};

/** Text auf dem Namensband: Symbol und Farbname aus den festen Listen, zum Beispiel „▲ Gruppe Blau“. */
export function bandText(g: Pick<Group, 'color' | 'symbol'>): string {
  return `${GROUP_SYMBOL_LOOK[g.symbol].glyph} Gruppe ${GROUP_COLOR_LOOK[g.color].label}`;
}

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 48;

/**
 * Zustand von Highfive und Gruppe einer Person. Alle Methoden nehmen die Zeit mit und geben Wirkungen zurück;
 * `version` wächst bei jeder Änderung, damit die Oberfläche neu zeichnet.
 */
export class Zusammen {
  version = 0;
  /** Meine offene Highfive-Einladung. */
  highfiveOut: { to: string; until: number } | null = null;
  /** Einladungen zum Highfive an mich, nach Absender. */
  highfiveIn = new Map<string, number>();
  group: Group | null = null;
  /** Gruppeneinladungen, die ich als Leitung verschickt habe (Ziel → Ablauf). */
  groupOut = new Map<string, number>();
  /** Gruppeneinladungen an mich (Leitung → Ablauf). */
  groupIn = new Map<string, number>();
  /** Zugestimmt, warte auf den Gruppenstand (Leitung → Ablauf). */
  joining = new Map<string, number>();
  /** Raumeinladung der Gruppe (der Code wird nie angezeigt). */
  roomOffer: { from: string; code: string; key?: string; until: number } | null = null;

  private bump(): void {
    this.version += 1;
  }

  /** Abgelaufenes aufräumen; `true`, wenn sich etwas geändert hat. */
  expire(now: number): boolean {
    let changed = false;
    if (this.highfiveOut && now >= this.highfiveOut.until) {
      this.highfiveOut = null;
      changed = true;
    }
    if (this.roomOffer && now >= this.roomOffer.until) {
      this.roomOffer = null;
      changed = true;
    }
    for (const m of [this.highfiveIn, this.groupOut, this.groupIn, this.joining]) {
      for (const [k, until] of m) {
        if (now >= until) {
          m.delete(k);
          changed = true;
        }
      }
    }
    if (changed) this.bump();
    return changed;
  }

  /** Bin ich die Leitung meiner Gruppe? */
  isLeader(own: string): boolean {
    return this.group !== null && this.group.members[0] === own;
  }

  // -- Highfive ------------------------------------------------------------------------------------------------

  /** Ich lade `to` zum Highfive ein (Abstand höchstens `HIGHFIVE_RADIUS`). */
  inviteHighfive(to: string, ctx: SocialCtx): InviteResult {
    this.expire(ctx.now);
    if (to === ctx.own || ctx.hidden(to)) return { ok: false, reason: 'Diese Person ist ausgeblendet.' };
    const d = ctx.distance(to);
    if (d === null || d > HIGHFIVE_RADIUS) return { ok: false, reason: 'Geh näher zu der Person hin (3 Schritte).' };
    if (this.highfiveOut) return { ok: false, reason: 'Du hast schon ein Highfive angeboten. Warte kurz.' };
    this.highfiveOut = { to, until: ctx.now + HIGHFIVE_TTL_MS };
    this.bump();
    return {
      ok: true,
      effects: [
        { kind: 'send', event: { type: 'highfive', to, by: ctx.own } },
        { kind: 'notice', text: `Highfive an ${ctx.name(to)} angeboten.` },
      ],
    };
  }

  /** Die nächste sichtbare Person im Highfive-Umkreis (für den Schnellweg im Rad) oder `null`. */
  nearest(ids: readonly string[], ctx: SocialCtx): string | null {
    let best: { id: string; d: number } | null = null;
    for (const id of ids) {
      if (id === ctx.own || ctx.hidden(id)) continue;
      const d = ctx.distance(id);
      if (d !== null && d <= HIGHFIVE_RADIUS && (!best || d < best.d)) best = { id, d };
    }
    return best?.id ?? null;
  }

  /** Ich stimme einem Highfive zu: beide spielen die Geste. */
  acceptHighfive(from: string, ctx: SocialCtx): Effect[] {
    this.expire(ctx.now);
    const until = this.highfiveIn.get(from);
    if (until === undefined || ctx.hidden(from)) return [];
    const d = ctx.distance(from);
    this.highfiveIn.delete(from);
    this.bump();
    if (d === null || d > HIGHFIVE_RADIUS + SOCIAL_RANGE_SLACK) return [{ kind: 'notice', text: 'Ihr seid zu weit auseinander.' }];
    return [
      { kind: 'send', event: { type: 'highfive-ja', to: from, by: ctx.own } },
      { kind: 'gesture', action: HIGHFIVE_ACTION, ms: HIGHFIVE_ANIM_MS },
      { kind: 'notice', text: `Highfive mit ${ctx.name(from)}!` },
    ];
  }

  declineHighfive(from: string): void {
    if (this.highfiveIn.delete(from)) this.bump();
  }

  // -- Gruppe --------------------------------------------------------------------------------------------------

  /** Nur die Leitung (oder wer noch keine Gruppe hat) lädt ein; höchstens `GROUP_MAX` Mitglieder samt offener Einladungen. */
  inviteGroup(to: string, ctx: SocialCtx): InviteResult {
    this.expire(ctx.now);
    if (to === ctx.own || ctx.hidden(to)) return { ok: false, reason: 'Diese Person ist ausgeblendet.' };
    if (this.group && !this.isLeader(ctx.own)) return { ok: false, reason: 'Nur die Leitung der Gruppe lädt ein.' };
    if (this.group?.members.includes(to)) return { ok: false, reason: 'Diese Person ist schon in deiner Gruppe.' };
    const d = ctx.distance(to);
    if (d === null || d > GROUP_INVITE_RADIUS) return { ok: false, reason: 'Die Person ist zu weit weg. Geh näher hin.' };
    const size = (this.group?.members.length ?? 1) + this.groupOut.size;
    if (size >= GROUP_MAX) return { ok: false, reason: `Eine Gruppe hat höchstens ${GROUP_MAX} Personen.` };
    if (this.groupOut.has(to)) return { ok: false, reason: 'Die Einladung ist schon unterwegs.' };
    this.groupOut.set(to, ctx.now + GROUP_INVITE_TTL_MS);
    this.bump();
    return {
      ok: true,
      effects: [
        { kind: 'send', event: { type: 'group-invite', to, by: ctx.own } },
        { kind: 'notice', text: `Einladung an ${ctx.name(to)} geschickt.` },
      ],
    };
  }

  /** Ich stimme einer Gruppeneinladung zu (nur ohne eigene Gruppe). */
  acceptGroup(from: string, ctx: SocialCtx): Effect[] {
    this.expire(ctx.now);
    if (!this.groupIn.has(from) || ctx.hidden(from) || this.group) return [];
    this.groupIn.clear();
    this.joining.set(from, ctx.now + JOIN_WAIT_MS);
    this.bump();
    return [{ kind: 'send', event: { type: 'group-ja', to: from, by: ctx.own } }];
  }

  declineGroup(from: string): void {
    if (this.groupIn.delete(from)) this.bump();
  }

  /** Ich verlasse die Gruppe (jederzeit): alle anderen erfahren es, die Gruppe löst sich bei nur einer Person auf. */
  leaveGroup(ctx: SocialCtx): Effect[] {
    const g = this.group;
    this.groupOut.clear();
    this.joining.clear();
    this.group = null;
    this.bump();
    if (!g) return [];
    return [
      ...g.members.filter((m) => m !== ctx.own).map((m): Effect => ({ kind: 'send', event: { type: 'group-leave', to: m, by: ctx.own } })),
      { kind: 'notice', text: 'Du hast die Gruppe verlassen.' },
    ];
  }

  /** Raumeinladung an alle anderen Mitglieder; der Code geht nur gerichtet an sie. Ungültige Codes gehen nie raus. */
  offerRoom(code: string, ctx: SocialCtx, key?: string): Effect[] {
    const clean = parseRoomCode(code);
    if (!this.group || !clean) return [];
    return this.group.members
      .filter((m) => m !== ctx.own && !ctx.hidden(m))
      .map((m): Effect => ({ kind: 'send', event: { type: 'group-room', to: m, by: ctx.own, code: clean, ...(isRoomInvite(key) ? { key } : {}) } }));
  }

  /** Das Angebot ist angenommen oder weggeklickt. */
  clearRoomOffer(): void {
    if (this.roomOffer) {
      this.roomOffer = null;
      this.bump();
    }
  }

  /** Nach einem Raumwechsel: Mitglieder, die nicht mehr verbunden sind, scheiden aus. `present` = Kennungen im Raum. */
  sync(present: ReadonlySet<string>, ctx: SocialCtx): Effect[] {
    if (!this.group) return [];
    const before = this.group.members.length;
    const leaderBefore = this.group.members[0];
    const members = this.group.members.filter((m) => m === ctx.own || present.has(m));
    if (members.length === before) return [];
    return this.setMembers(members, leaderBefore, ctx);
  }

  private setMembers(members: string[], leaderBefore: string | undefined, ctx: SocialCtx): Effect[] {
    this.bump();
    if (members.length < 2) {
      this.group = null;
      this.groupOut.clear();
      return [{ kind: 'notice', text: 'Die Gruppe hat sich aufgelöst.' }];
    }
    this.group = { ...this.group!, members };
    if (members[0] !== leaderBefore && members[0] === ctx.own) return [{ kind: 'notice', text: 'Du leitest jetzt die Gruppe.' }];
    return [];
  }

  // -- Empfang -------------------------------------------------------------------------------------------------

  /** Ein soziales Ereignis von `from` (vom Transport beglaubigt) kommt an. Falsche Formen und Fremdes werden ignoriert. */
  receive(from: string, ev: unknown, ctx: SocialCtx): Effect[] {
    this.expire(ctx.now);
    if (!ev || typeof ev !== 'object' || Array.isArray(ev) || !isId(from) || from === ctx.own) return [];
    const e = ev as Record<string, unknown>;
    if (e.by !== from || e.to !== ctx.own) return [];
    switch (e.type) {
      case 'highfive':
        return this.onHighfive(from, ctx);
      case 'highfive-ja':
        return this.onHighfiveYes(from, ctx);
      case 'group-invite':
        return this.onGroupInvite(from, ctx);
      case 'group-ja':
        return this.onGroupYes(from, ctx);
      case 'group':
        return this.onGroupState(from, e, ctx);
      case 'group-leave':
        return this.onGroupLeave(from, ctx);
      case 'group-room':
        return this.onGroupRoom(from, e, ctx);
      default:
        return [];
    }
  }

  private onHighfive(from: string, ctx: SocialCtx): Effect[] {
    // Ausgeblendete Personen und der Ruhemodus: nichts anzeigen, nichts merken.
    if (ctx.hidden(from) || ctx.calm) return [];
    const d = ctx.distance(from);
    if (d === null || d > HIGHFIVE_RADIUS + SOCIAL_RANGE_SLACK) return [];
    if (!this.highfiveIn.has(from) && this.highfiveIn.size >= MAX_OPEN_INVITES) return [];
    this.highfiveIn.set(from, ctx.now + HIGHFIVE_TTL_MS);
    this.bump();
    return [{ kind: 'notice', text: `${ctx.name(from)} möchte Highfive.` }];
  }

  private onHighfiveYes(from: string, ctx: SocialCtx): Effect[] {
    const out = this.highfiveOut;
    if (!out || out.to !== from || ctx.now >= out.until || ctx.hidden(from)) return [];
    this.highfiveOut = null;
    this.bump();
    return [
      { kind: 'gesture', action: HIGHFIVE_ACTION, ms: HIGHFIVE_ANIM_MS },
      { kind: 'notice', text: `Highfive mit ${ctx.name(from)}!` },
    ];
  }

  private onGroupInvite(from: string, ctx: SocialCtx): Effect[] {
    if (ctx.hidden(from) || ctx.calm || this.group) return [];
    const d = ctx.distance(from);
    if (d === null || d > GROUP_INVITE_RADIUS + SOCIAL_RANGE_SLACK) return [];
    if (!this.groupIn.has(from) && this.groupIn.size >= MAX_OPEN_INVITES) return [];
    this.groupIn.set(from, ctx.now + GROUP_INVITE_TTL_MS);
    this.bump();
    return [{ kind: 'notice', text: `${ctx.name(from)} lädt dich zum Zusammenspielen ein.` }];
  }

  private onGroupYes(from: string, ctx: SocialCtx): Effect[] {
    const until = this.groupOut.get(from);
    if (until === undefined || ctx.now >= until || ctx.hidden(from)) return [];
    this.groupOut.delete(from);
    if (this.group && !this.isLeader(ctx.own)) return [];
    const size = this.group?.members.length ?? 1;
    if (size >= GROUP_MAX) return [];
    const members = [...(this.group?.members ?? [ctx.own]), from];
    this.group = { ...(this.group ?? groupLook(ctx.own)), members };
    this.bump();
    return [
      ...this.stateEffects(ctx),
      { kind: 'notice', text: `${ctx.name(from)} ist jetzt in deiner Gruppe.` },
    ];
  }

  /** Die Leitung schickt den Stand an alle anderen Mitglieder. */
  private stateEffects(ctx: SocialCtx): Effect[] {
    const g = this.group;
    if (!g) return [];
    return g.members
      .filter((m) => m !== ctx.own)
      .map((m): Effect => ({ kind: 'send', event: { type: 'group', to: m, by: ctx.own, color: g.color, symbol: g.symbol, members: [...g.members] } }));
  }

  private onGroupState(from: string, e: Record<string, unknown>, ctx: SocialCtx): Effect[] {
    const members = e.members;
    if (!isGroupColor(e.color) || !isGroupSymbol(e.symbol) || !Array.isArray(members)) return [];
    if (members.length < 2 || members.length > GROUP_MAX || !members.every(isId) || new Set(members).size !== members.length) return [];
    if (members[0] !== from || !members.includes(ctx.own)) return [];
    const list = members as string[];
    const cur = this.group;
    if (cur) {
      // Die Leitung darf alles ändern. Ein anderes Mitglied darf nur Personen entfernen oder die Leitung weiterreichen.
      const fromLeader = cur.members[0] === from;
      const onlyShrinks = cur.members.includes(from) && list.every((m) => cur.members.includes(m));
      if (!fromLeader && !onlyShrinks) return [];
      this.group = { color: e.color, symbol: e.symbol, members: list };
      this.bump();
      return [];
    }
    // Noch keine Gruppe: nur nach meiner Zustimmung zur Einladung dieser Leitung.
    if (!this.joining.has(from)) return [];
    this.joining.clear();
    this.groupIn.clear();
    this.group = { color: e.color, symbol: e.symbol, members: list };
    this.bump();
    return [{ kind: 'notice', text: `Du bist jetzt in der Gruppe von ${ctx.name(from)}.` }];
  }

  private onGroupLeave(from: string, ctx: SocialCtx): Effect[] {
    const g = this.group;
    if (!g || !g.members.includes(from)) return [];
    const effects = this.setMembers(g.members.filter((m) => m !== from), g.members[0], ctx);
    if (this.group) effects.unshift({ kind: 'notice', text: `${ctx.name(from)} hat die Gruppe verlassen.` });
    return effects;
  }

  private onGroupRoom(from: string, e: Record<string, unknown>, ctx: SocialCtx): Effect[] {
    // Nur Mitglieder meiner Gruppe; der Code muss ein echter Raumcode sein und wird nie angezeigt.
    if (!this.group?.members.includes(from) || ctx.hidden(from)) return [];
    const code = typeof e.code === 'string' ? parseRoomCode(e.code) : null;
    if (!code) return [];
    this.roomOffer = { from, code, ...(isRoomInvite(e.key) ? { key: e.key } : {}), until: ctx.now + ROOM_OFFER_TTL_MS };
    this.bump();
    return [{ kind: 'notice', text: `${ctx.name(from)} hat einen Tisch für die Gruppe eröffnet.` }];
  }
}
