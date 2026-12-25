/** Was an einer Verbindung der Turnierseite hängt und das Schlafen übersteht. */
export interface TournamentAttachment {
  token: string | null;
  name?: string;
  avatar?: string;
  /** Absender für die Bremse bei Einmalcodes; fehlt bei älteren Verbindungen. */
  sender?: string;
}

/**
 * Anhang nach der Anmeldung: Kennung, Name und Avatar kommen aus der Anmeldung, der beim Verbindungsaufbau gemerkte
 * Absender bleibt stehen – an ihm hängt die Bremse für Einmalcodes.
 */
export function tournamentHelloAttachment(previous: unknown, hello: { token: string; name: string; avatar: string }): TournamentAttachment {
  const sender = previous && typeof previous === 'object' && typeof (previous as TournamentAttachment).sender === 'string' ? (previous as TournamentAttachment).sender : undefined;
  return { token: hello.token, name: hello.name, avatar: hello.avatar, ...(sender !== undefined ? { sender } : {}) };
}

/** Gemeinsame Baustelle: Verbindungen insgesamt und je Absender (eine Schulklasse hinter einer Adresse passt hinein). */
export const BUILD_SITE_MAX_SOCKETS = 400;
export const BUILD_SITE_MAX_PER_SENDER = 48;

/** Darf noch eine Verbindung dazukommen? `fromSender` zählt die offenen Verbindungen desselben Absenders. */
export function buildSiteAccepts(total: number, fromSender: number): boolean {
  return total < BUILD_SITE_MAX_SOCKETS && fromSender < BUILD_SITE_MAX_PER_SENDER;
}

/** Ohne Einladung sendet eine Verbindung nur `hallo`; mehr Zeichen als diese werden nicht gelesen. */
export const BUILD_SITE_GUEST_MESSAGE_MAX = 4096;

/** Zusehende lassen `reserved` Plätze für Bauende frei. */
export function buildSiteWatcherAccepts(watchers: number, reserved: number): boolean {
  return watchers < BUILD_SITE_MAX_SOCKETS - reserved;
}

/**
 * Wird ein `hallo` beantwortet? Das erste einer Verbindung immer; danach nur noch der Wechsel vom Zusehen zum Bauen
 * mit gültiger Einladung. Der ganze Stand geht so je Verbindung höchstens zweimal hinaus.
 */
export function buildSiteHello(state: { greeted: boolean; builder: boolean }, invited: boolean): boolean {
  return !state.greeted || (!state.builder && invited);
}

/** Pfadteil entschlüsseln. Fehlerhaft kodierte Teile ergeben den leeren Text, den kein Code-Leser annimmt (statt eines Absturzes). */
export function decodePath(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return '';
  }
}

/** Liste der offenen Runden: Verbindungen insgesamt und je Absender (eine Schulklasse hinter einer Adresse passt hinein). */
export const OPEN_LIST_MAX_SOCKETS = 2000;
export const OPEN_LIST_MAX_PER_SENDER = 64;

export function openListAccepts(total: number, fromSender: number): boolean {
  return total < OPEN_LIST_MAX_SOCKETS && fromSender < OPEN_LIST_MAX_PER_SENDER;
}

/** Verbindungen je Party: ihre Plätze doppelt (zweites Gerät, Neuladen) und ein wenig Spielraum. */
export function partyAccepts(total: number, maxMembers: number): boolean {
  return total < maxMembers * 2 + 4;
}
