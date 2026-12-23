/*
 * Ein Codefeld für alles (#/online „Mit Code beitreten“): Raum, Party und Turnier. Raum- und Party-Codes sind beide vier
 * Emojis aus getrennten Namensräumen; gibt es keinen Raum, wird nach einer Party gesucht. Rein, die Nachfragen beim
 * Server kommen als Parameter.
 */
import { TOURNAMENT_CODE_PATTERN, parseRoomCode } from '@brett-und-blatt/online';
import { roomCodeFromInput } from './roomCodeInput';

export interface CodeTarget {
  kind: 'room' | 'party' | 'tournament';
  code: string;
}

/** Eingabe gelesen: Ein Link nennt sein Ziel selbst (`linked`), ein bloßer Code muss erst nachgeschlagen werden. */
export interface ReadCode extends CodeTarget {
  linked: boolean;
}

function fromLink(input: string, page: 'party' | 'turnier'): string | null {
  const found = new RegExp(`#/${page}/([^/?#\\s]+)`).exec(input)?.[1];
  if (!found) return null;
  try {
    return decodeURIComponent(found);
  } catch {
    return null;
  }
}

/** Raum-, Party- oder Turniercode aus einer Eingabe (Code oder ganzer Link); `null`, wenn es nichts davon ist. */
export function readCode(input: string): ReadCode | null {
  const partyLink = fromLink(input, 'party');
  if (partyLink !== null) {
    const code = parseRoomCode(partyLink);
    return code ? { kind: 'party', code, linked: true } : null;
  }
  const tournament = (fromLink(input, 'turnier') ?? input.trim()).toUpperCase();
  if (TOURNAMENT_CODE_PATTERN.test(tournament)) return { kind: 'tournament', code: tournament, linked: input.includes('#/') };
  const room = roomCodeFromInput(input);
  return room ? { kind: 'room', code: room, linked: input.includes('#/') } : null;
}

/** Gibt es das Gelesene? Für vier Emojis ohne Raum zählt auch eine Party mit diesem Code. */
export async function findCodeTarget(read: ReadCode, exists: Record<CodeTarget['kind'], (code: string) => Promise<boolean>>): Promise<CodeTarget | null> {
  if (await exists[read.kind](read.code)) return { kind: read.kind, code: read.code };
  if (read.kind === 'room' && !read.linked && (await exists.party(read.code))) return { kind: 'party', code: read.code };
  return null;
}
