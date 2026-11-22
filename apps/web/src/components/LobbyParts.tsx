/* Bausteine der Lobby (#642): aus screens/Room.tsx herausgelöst, damit klassische Lobby und Konsole sie teilen. */
import { type CustomCardCatalog } from '@brett-und-blatt/engine';

/** Die Option `customCardCatalog` steht im Raum als JSON-Text (#270). */
export function parseCatalogOption(value: unknown): CustomCardCatalog | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    return JSON.parse(value) as CustomCardCatalog;
  } catch {
    return undefined;
  }
}
