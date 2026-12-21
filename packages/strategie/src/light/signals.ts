/*
 * Verständigung im Spiel: nur feste Bausteine (docs/jugendschutz.md, Leitplanke 1). Zeichen auf der Karte und kurze Sätze
 * gehen nur ans eigene Team; Freitext gibt es nicht. Der Host bremst je Person.
 */
export const PING_KINDS = ['hierhin', 'achtung', 'hilfe', 'danke'] as const;
export type PingKind = (typeof PING_KINDS)[number];
export const PING_LABELS: Readonly<Record<PingKind, string>> = { hierhin: 'Hierhin', achtung: 'Achtung', hilfe: 'Hilfe bitte', danke: 'Danke' };

export const TEAM_PHRASES = ['Ich komme!', 'Bleibt zusammen!', 'Gut gemacht!', 'Ich brauche Hilfe.', 'Wir färben die Mitte!', 'Kurz zurück!'] as const;

export interface Ping {
  /** Fortlaufende Nummer der Runde. */
  n: number;
  kind: PingKind;
  x: number;
  z: number;
  by: string;
  /** Spielzeit in Sekunden. */
  at: number;
}

export const PING_SECONDS = 5;
/** Höchstens so viele Zeichen je Person in `PING_WINDOW` Sekunden. */
export const PING_LIMIT = 4;
export const PING_WINDOW = 10;
