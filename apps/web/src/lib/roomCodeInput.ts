import { parseRoomCode } from '@brett-und-blatt/online';

/** Den Raumcode aus einer Eingabe lesen: Emoji-Code oder ganzer Einladungslink (Code hinter „#/raum/“). */
export function roomCodeFromInput(input: string): string | null {
  const fromLink = /#\/raum\/([^/?#\s]+)/.exec(input)?.[1];
  return parseRoomCode(fromLink ? decodeURIComponent(fromLink) : input);
}
