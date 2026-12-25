/*
 * Gerichtete soziale Ereignisse in Welt-Räumen (Vorhaben #1865, L3 #1870 und L4 #1871): Highfive und Gruppen.
 * Reine Prüfung ohne Anbieterbindung; der Raum (`room.ts`) ruft sie in `worldEventAllowed` und beim Verteilen auf.
 *
 * Grundsätze (`docs/jugendschutz.md`): nur feste Bausteine (Kennungen, Farben und Symbole aus Listen, Raumcodes
 * aus dem Bilder-Alphabet), nie Freitext. Alle Ereignisse sind an genau eine Person gerichtet, der Absender muss
 * stimmen, Einladungen gehen nur an Personen in der Nähe. Die Gruppe selbst führen die Clients im Ereignisstrom
 * (siehe `docs/spiele/lobby-sozial.md`); der Server hält keinen Gruppenzustand.
 */
import { isRoomInvite, parseRoomCode } from './codes';

/** Highfive: Höchstabstand der Einladung (Blöcke). */
export const HIGHFIVE_RADIUS = 3;
/** Highfive: so lange gilt eine Einladung (ms). */
export const HIGHFIVE_TTL_MS = 6000;
/** Gruppe: Höchstabstand der Einladung (Blöcke). */
export const GROUP_INVITE_RADIUS = 10;
/** Gruppe: so lange gilt eine Einladung (ms). */
export const GROUP_INVITE_TTL_MS = 30_000;
/** Gruppe: höchstens so viele Mitglieder. */
export const GROUP_MAX = 8;
/** Der Server lässt etwas mehr Abstand zu als der Client, weil Posen verzögert eintreffen. */
export const SOCIAL_RANGE_SLACK = 2;

/** Feste Farben einer Gruppe (Namensband); die Oberfläche ordnet ihnen Farbwerte und Namen zu. */
export const GROUP_COLORS = ['rot', 'blau', 'gruen', 'gelb', 'lila', 'orange', 'tuerkis', 'rosa'] as const;
/** Feste Symbole einer Gruppe (Namensband). */
export const GROUP_SYMBOLS = ['kreis', 'raute', 'dreieck', 'quadrat', 'ring', 'sechseck', 'halbkreis', 'pfeil'] as const;
export type GroupColor = (typeof GROUP_COLORS)[number];
export type GroupSymbol = (typeof GROUP_SYMBOLS)[number];

export const isGroupColor = (v: unknown): v is GroupColor => typeof v === 'string' && (GROUP_COLORS as readonly string[]).includes(v);
export const isGroupSymbol = (v: unknown): v is GroupSymbol => typeof v === 'string' && (GROUP_SYMBOLS as readonly string[]).includes(v);

/** Arten gerichteter sozialer Ereignisse. */
export const SOCIAL_EVENT_TYPES = ['highfive', 'highfive-ja', 'group-invite', 'group-ja', 'group', 'group-leave', 'group-room'] as const;
export type SocialEventType = (typeof SOCIAL_EVENT_TYPES)[number];
/** Einladungen (lösen Meldungen beim Gegenüber aus) werden schärfer begrenzt als Antworten. */
export const SOCIAL_INVITE_TYPES: readonly string[] = ['highfive', 'group-invite'];

export const isSocialType = (v: unknown): v is SocialEventType => typeof v === 'string' && (SOCIAL_EVENT_TYPES as readonly string[]).includes(v);

const isMemberId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 48;

/**
 * Form eines sozialen Ereignisses `e` (schon als Objekt gelesen). `directed` = wurde an genau eine Person geschickt.
 * Gibt `false` bei falschem Absender, falschem Ziel, nicht gerichtetem Versand oder falscher Form.
 */
export function socialEventValid(e: Record<string, unknown>, senderId: string, directed: boolean): boolean {
  if (!isSocialType(e.type)) return false;
  if (!directed || e.by !== senderId || !isMemberId(e.to) || e.to === senderId) return false;
  switch (e.type) {
    case 'highfive':
    case 'highfive-ja':
    case 'group-invite':
    case 'group-ja':
    case 'group-leave':
      return true;
    case 'group-room':
      return typeof e.code === 'string' && parseRoomCode(e.code) !== null && (e.key === undefined || isRoomInvite(e.key));
    case 'group': {
      const members = e.members;
      return (
        isGroupColor(e.color) &&
        isGroupSymbol(e.symbol) &&
        Array.isArray(members) &&
        members.length >= 2 &&
        members.length <= GROUP_MAX &&
        members.every(isMemberId) &&
        new Set(members).size === members.length &&
        members[0] === senderId &&
        members.includes(e.to)
      );
    }
  }
}

/** Welche soziale Art hat die Nachricht? Liest den Draht (`{k:'e', p:{type}}`); `null` bei allem anderen. */
export function socialKindOf(payload: string): SocialEventType | null {
  try {
    const wire = JSON.parse(payload) as { k?: unknown; p?: { type?: unknown } } | null;
    if (!wire || wire.k !== 'e' || !wire.p || typeof wire.p !== 'object') return null;
    return isSocialType(wire.p.type) ? wire.p.type : null;
  } catch {
    return null;
  }
}

/** Radius, in dem eine Einladung dieser Art gilt; andere Arten kennen keinen Umkreis. */
export function socialRadius(type: SocialEventType): number | null {
  if (type === 'highfive') return HIGHFIVE_RADIUS;
  if (type === 'group-invite') return GROUP_INVITE_RADIUS;
  return null;
}

/** Ist der Abstand (Blöcke, Lage x/z) im Umkreis? Fehlt eine Lage, entscheidet der Empfänger (`true`). */
export function inSocialRange(here: readonly [number, number] | undefined, there: readonly [number, number] | undefined, radius: number): boolean {
  if (!here || !there) return true;
  return Math.hypot(here[0] - there[0], here[1] - there[1]) <= radius + SOCIAL_RANGE_SLACK;
}

/**
 * Ratenbegrenzung je Absender mit Fenster. `times` gehört dem Aufrufer (eine Liste je Verbindung). `true`, wenn das
 * Ereignis durchgehen darf; es wird dann vorgemerkt.
 */
export function windowTake(times: number[], now: number, minGapMs: number, max: number, windowMs: number): boolean {
  while (times.length > 0 && now - times[0]! >= windowMs) times.shift();
  const last = times[times.length - 1];
  if (last !== undefined && now - last < minGapMs) return false;
  if (times.length >= max) return false;
  times.push(now);
  return true;
}

/** Einladungen: frühestens 1 s Abstand, höchstens 10 in 30 s. */
export const socialInviteTake = (times: number[], now: number): boolean => windowTake(times, now, 1000, 10, 30_000);
/** Antworten, Gruppenstand, Verlassen, Raumcode: höchstens 40 in 10 s (eine Gruppe von 8 braucht je Änderung bis zu 7). */
export const socialReplyTake = (times: number[], now: number): boolean => windowTake(times, now, 0, 40, 10_000);
