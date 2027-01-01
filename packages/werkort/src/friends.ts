/**
 * Private Welt mit Freunden (Schalter `freundeswelt`): wer dazugehört, wer leitet, Einladung und Fristen. Gebaut wird darin wie in einer
 * Klassenstadt (`live/city.ts`). Rein; Speicher, Uhr und Prüfwerte gibt der Spieleserver herein.
 *
 * Wer dazugehört, weist sich mit einem Schlüssel aus, den nur der eigene Pass kennt; gespeichert ist sein Prüfwert. Fremde erfahren
 * nicht einmal, ob es die Welt gibt.
 */
const DAY_MS = 86_400_000;
export const FRIENDS_MAX = 8;
/** Ein Einladungslink gilt für alle, die noch hineinpassen, bis er abläuft oder ersetzt wird. */
export const FRIEND_INVITE_MS = DAY_MS;
/** Kommt so lange niemand, wird die Welt gelöscht. */
export const FRIENDS_TTL_MS = 400 * DAY_MS;

export const FRIENDS_ID = /^[0-9a-f]{32}$/;
/** Schlüssel eines Mitglieds und Einladung. */
export const FRIEND_KEY = /^[0-9a-f]{32}$/;

export const FRIEND_ACTIONS: ReadonlySet<string> = new Set(['view', 'join', 'leave', 'remove', 'invite', 'lead', 'rename', 'meet']);
/** Gehen auch bei ausgeschaltetem Schalter: Niemand soll auf seinen Daten sitzen bleiben. */
export const friendActionAlwaysAllowed = (action: unknown): boolean => action === 'leave';

export interface FriendMember {
  /** Kennung in Stand und Protokoll: der Anfang des Prüfwerts. Mitglieder sehen stattdessen `memberNumber`. */
  who: string;
  name: string;
  proof: string;
}

export interface FriendCircle {
  lead: string;
  /** In der Reihenfolge des Beitritts: Geht die Leitung, übernimmt, wer am längsten dabei ist. */
  members: FriendMember[];
  invite: { proof: string; until: number } | null;
  /** Letzter Besuch, höchstens einmal am Tag erneuert. */
  usedAt: number;
}

/** `you`, `lead` und `who` sind Nummern aus `memberNumber`; mit ihnen nennt die Leitung auch, wen sie meint. */
export interface FriendView {
  you: string;
  lead: string;
  members: { who: string; name: string }[];
  /** Nur für die Leitung: bis wann der laufende Einladungslink gilt. */
  inviteUntil: number | null;
}

/** Raum in der Stadt, in dem sich gerade alle sehen. Liegt nur im Arbeitsspeicher. */
export interface FriendMeeting {
  code: string;
  invite: string;
}

export interface FriendDeps {
  now: number;
  /** Prüfwert in dieser Welt: Derselbe Schlüssel ergibt in einer anderen einen anderen. */
  proof(text: string): Promise<string>;
  /** Zufällige Hexadezimalzahl aus 16 Bytes. */
  random(): string;
  cleanName(raw: string): string | null;
  meeting: { get(): FriendMeeting | null; set(place: FriendMeeting): void };
}

export interface FriendStep {
  status: number;
  value: Record<string, unknown>;
  /** Neuer Kreis zum Sichern; `null`: Niemand ist mehr da, die Welt verschwindet. Fehlt er, ändert sich nichts. */
  circle?: FriendCircle | null;
  /** Gehört nicht mehr dazu: Beutel und Werkzeug verschwinden. */
  gone?: string;
}

/**
 * Nummer in der Mitgliederliste, aus einem anderen Stück des Prüfwerts als die Kennung: Beide lassen sich nicht ineinander umrechnen,
 * und in Stand und Reihe kommt sie nicht vor.
 */
export const memberNumber = ({ proof }: Pick<FriendMember, 'proof'>): string => proof.slice(8, 16);

const refuse = (status: number, error: string): FriendStep => ({ status, value: { error } });
const DENIED = refuse(403, 'denied');

export function friendView(circle: FriendCircle, you: string, now: number): FriendView {
  const number = (who: string): string => {
    const member = circle.members.find((m) => m.who === who);
    return member ? memberNumber(member) : '';
  };
  return {
    you: number(you), lead: number(circle.lead),
    members: circle.members.map((m) => ({ who: memberNumber(m), name: m.name })),
    inviteUntil: circle.lead === you && circle.invite && circle.invite.until > now ? circle.invite.until : null,
  };
}

const nameOf = (raw: unknown, deps: FriendDeps): string | null => (typeof raw === 'string' && raw.length <= 80 ? deps.cleanName(raw) : null);

async function newcomer(body: Record<string, unknown>, deps: FriendDeps): Promise<FriendMember | null> {
  const name = nameOf(body.name, deps);
  if (!name || typeof body.key !== 'string' || !FRIEND_KEY.test(body.key)) return null;
  const proof = await deps.proof(body.key);
  return { who: proof.slice(0, 8), name, proof };
}

export const friendExpired = (circle: FriendCircle, now: number): boolean => circle.usedAt + FRIENDS_TTL_MS <= now;

/** Vermerkt den Besuch; `null`, wenn er heute schon vermerkt ist. */
export const friendVisit = (circle: FriendCircle, now: number): FriendCircle | null => (now - circle.usedAt >= DAY_MS ? { ...circle, usedAt: now } : null);

/** Zählt der ganze Prüfwert, nicht nur das Kürzel: Dazu ließe sich ein passender Schlüssel ausrechnen. */
export const friendSeat = (circle: FriendCircle, proof: string): FriendMember | null => circle.members.find((m) => m.proof === proof) ?? null;

export async function friendCreate(body: Record<string, unknown>, deps: FriendDeps): Promise<FriendStep> {
  const person = await newcomer(body, deps);
  if (!person) return refuse(400, 'body');
  const circle: FriendCircle = { lead: person.who, members: [person], invite: null, usedAt: deps.now };
  return { status: 201, value: { circle: friendView(circle, person.who, deps.now) }, circle };
}

/** Den Schalter prüft der Aufrufer vorher. */
export async function friendAct(circle: FriendCircle, body: Record<string, unknown>, deps: FriendDeps): Promise<FriendStep> {
  const { now } = deps;
  if (typeof body.key !== 'string' || !FRIEND_KEY.test(body.key)) return DENIED;
  const you = friendSeat(circle, await deps.proof(body.key));
  if (body.action === 'join') return join(circle, you, body, deps);
  if (!you) return DENIED;
  const leads = circle.lead === you.who;
  const other = circle.members.find((m) => memberNumber(m) === body.who && m !== you);
  const done = (next: FriendCircle, value: Record<string, unknown> = {}, gone?: string): FriendStep => ({
    status: 200, value: { ...value, circle: friendView(next, you.who, now) }, circle: next, ...(gone ? { gone } : {}),
  });
  switch (body.action) {
    case 'view':
      return { status: 200, value: { circle: friendView(circle, you.who, now) } };
    case 'rename': {
      const name = nameOf(body.name, deps);
      return name ? done({ ...circle, members: circle.members.map((m) => (m === you ? { ...m, name } : m)) }) : refuse(400, 'name');
    }
    case 'invite': {
      if (!leads) return refuse(403, 'lead');
      const invite = deps.random();
      return done({ ...circle, invite: { proof: await deps.proof(`einladung|${invite}`), until: now + FRIEND_INVITE_MS } }, { invite });
    }
    // Einladen darf nur die Leitung: Wechselt sie oder geht jemand, gilt der alte Link nicht weiter.
    case 'lead':
      if (!leads) return refuse(403, 'lead');
      return other ? done({ ...circle, lead: other.who, invite: null }) : refuse(404, 'member');
    case 'remove':
      if (!leads) return refuse(403, 'lead');
      return other ? done({ ...circle, members: circle.members.filter((m) => m !== other), invite: null }, {}, other.who) : refuse(404, 'member');
    case 'leave': {
      const members = circle.members.filter((m) => m !== you);
      if (members.length === 0) return { status: 200, value: { left: true }, circle: null };
      return { status: 200, value: { left: true }, circle: { ...circle, members, ...(leads ? { lead: members[0]!.who, invite: null } : {}) }, gone: you.who };
    }
    case 'meet': {
      // `room` ist ein neuer Raum und gilt nur anstelle von `instead`: Von zweien, die zugleich einen anlegen, gewinnt der erste.
      const place = meetingPlace(body.room);
      const known = deps.meeting.get();
      if (place && (known === null || known.code === body.instead)) deps.meeting.set(place);
      return { status: 200, value: { room: deps.meeting.get() } };
    }
    default:
      return refuse(400, 'action');
  }
}

function meetingPlace(v: unknown): FriendMeeting | null {
  const { code, invite } = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  return typeof code === 'string' && code.length > 0 && code.length <= 60 && typeof invite === 'string' && /^[a-z0-9]{16}$/.test(invite) ? { code, invite } : null;
}

async function join(circle: FriendCircle, known: FriendMember | null, body: Record<string, unknown>, deps: FriendDeps): Promise<FriendStep> {
  const { now } = deps;
  if (known) return { status: 200, value: { circle: friendView(circle, known.who, now) } };
  const { invite } = circle;
  if (!invite || invite.until <= now || typeof body.invite !== 'string' || !FRIEND_KEY.test(body.invite) || (await deps.proof(`einladung|${body.invite}`)) !== invite.proof) return DENIED;
  if (circle.members.length >= FRIENDS_MAX) return refuse(409, 'full');
  const person = await newcomer(body, deps);
  if (!person) return refuse(400, 'body');
  if (circle.members.some((m) => m.who === person.who || memberNumber(m) === memberNumber(person))) return refuse(409, 'again');
  const next: FriendCircle = { ...circle, members: [...circle.members, person], usedAt: now };
  return { status: 200, value: { circle: friendView(next, person.who, now) }, circle: next };
}
