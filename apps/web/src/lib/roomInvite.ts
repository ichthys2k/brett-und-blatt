import { isRoomInvite, parseRoomCode } from '@brett-und-blatt/online';

/*
 * Einladungsschlüssel privater Räume: Der Server lässt Neue in private Räume nur mit Schlüssel (steht im Einladungslink als
 * `?einladung=…`) oder nach dem Anklopfen herein. Dieses Gerät merkt sich die Schlüssel der Räume, die es angelegt hat, in denen
 * es ist oder zu denen es einen Link bekam – nur für diese Sitzung des Browser-Tabs.
 */

const KEY = 'brett-und-blatt:raum-einladungen';
const MAX = 20;
const PARAM = 'einladung';
let memory: Record<string, string> | null = null;
/** Schon übernommene Schlüssel aus der Adresse: Danach geht der gemerkte vor, denn er folgt dem Raum. */
const adopted = new Map<string, string>();

function load(): Record<string, string> {
  if (memory) return memory;
  try {
    const saved = JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? '{}') as Record<string, unknown>;
    memory = Object.fromEntries(Object.entries(saved).filter((e): e is [string, string] => isRoomInvite(e[1])));
  } catch {
    memory = {};
  }
  return memory;
}

/** Schlüssel eines Raums merken (jüngste zuerst). */
export function rememberInvite(code: string, invite: string | null | undefined): void {
  if (!isRoomInvite(invite)) return;
  const all = load();
  if (all[code] === invite) return;
  const { [code]: _, ...others } = all;
  memory = Object.fromEntries([[code, invite] as const, ...Object.entries(others)].slice(0, MAX));
  try {
    globalThis.sessionStorage?.setItem(KEY, JSON.stringify(memory));
  } catch {
    /* ohne Speicher gilt der Schlüssel bis zum Neuladen */
  }
}

/** Raumcode und Schlüssel aus einem Einladungslink (Raum, Tisch-Bildschirm, Welt, Rumpelpfad, Spielwiese, Minigolf). */
export function inviteFromText(text: string): { code: string; invite: string } | null {
  const hash = /#\/([^\s]+)/.exec(text)?.[1];
  if (!hash) return null;
  const [path = '', query = ''] = hash.split('?');
  const invite = new URLSearchParams(query).get(PARAM);
  try {
    const code = parseRoomCode(decodeURIComponent(path.split('/').filter(Boolean).at(-1) ?? ''));
    return code && isRoomInvite(invite) ? { code, invite } : null;
  } catch {
    return null;
  }
}

/** Eingefügter oder gescannter Link: den Schlüssel merken, bevor nur noch der Raumcode weitergereicht wird. */
export function rememberInviteFromText(text: string): void {
  const found = inviteFromText(text);
  if (found) rememberInvite(found.code, found.invite);
}

/** Schlüssel für diesen Raum: aus der Adresse, sonst der gemerkte. */
export function inviteFor(code: string): string | null {
  const here = typeof window === 'undefined' ? null : inviteFromText(window.location.hash);
  if (here?.code === code && adopted.get(code) !== here.invite) {
    adopted.set(code, here.invite);
    rememberInvite(code, here.invite);
  }
  return load()[code] ?? null;
}

/** Hängt den Schlüssel an eine Adresse an, die auf diesen Raum zeigt; ohne Schlüssel bleibt sie, wie sie ist. */
export function withInvite(href: string, code: string, invite: string | null = inviteFor(code)): string {
  return invite ? `${href}${href.includes('?') ? '&' : '?'}${PARAM}=${invite}` : href;
}

/** Nachweis der eigenen Party (Code und Schlüssel aus `lib/party.ts`): Räume der Party lassen ihre Mitglieder direkt herein. */
export function partyProof(): { code: string; key: string } | null {
  try {
    const code = parseRoomCode(globalThis.localStorage?.getItem('brett-und-blatt:party') ?? '');
    const key = globalThis.localStorage?.getItem('brett-und-blatt:party-schluessel');
    return code && key ? { code, key } : null;
  } catch {
    return null;
  }
}
