/*
 * Klassenchat (Vorhaben #1865): Zuordnung der festen Chat-Symbole (`packages/online/src/chatBlocks.ts`) zu den Symbolen
 * des Icon-Moduls. Gezeichnet wird nur über `<Icon>`, nie als Unicode-Emoji (`tests/emoji-frei.test.ts`).
 */
import type { IconName } from '@brett-und-blatt/ui';

export const CHAT_SYMBOL_ICON: Readonly<Record<string, IconName>> = {
  herz: 'herz',
  daumen: 'daumen-hoch',
  stern: 'stern',
  frage: 'fragezeichen',
  ausruf: 'warnung',
  haken: 'haken',
  lachen: 'lachen',
  hilfe: 'notruf',
  uhr: 'uhr',
  buch: 'buch',
  lampe: 'gluehbirne',
  hand: 'hand-hoch',
};

/** Symbol für eine Chat-Symbol-Kennung; unbekannte Kennungen zeigt die Oberfläche gar nicht. */
export function chatSymbolIcon(id: string | undefined): IconName | null {
  return id !== undefined && Object.hasOwn(CHAT_SYMBOL_ICON, id) ? CHAT_SYMBOL_ICON[id] : null;
}
