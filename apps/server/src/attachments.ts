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

/** Pfadteil entschlüsseln. Fehlerhaft kodierte Teile ergeben den leeren Text, den kein Code-Leser annimmt (statt eines Absturzes). */
export function decodePath(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return '';
  }
}
