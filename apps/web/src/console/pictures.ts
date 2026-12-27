import fehler from '../assets/leer/fehler.webp';
import keineFreunde from '../assets/leer/keine-freunde.webp';
import keineQuests from '../assets/leer/keine-quests.webp';
import nichtsGefunden from '../assets/leer/nichts-gefunden.webp';
import offline from '../assets/leer/offline.webp';
import sammelbuchLeer from '../assets/leer/sammelbuch-leer.webp';
import gemeinsam from '../assets/koepfe/gemeinsam.webp';
import ich from '../assets/koepfe/ich.webp';
import spielen from '../assets/koepfe/spielen.webp';
import start from '../assets/koepfe/start.webp';

/** Gemalte Bilder für leere Seiten (Auswahl vom 27.12.2026). */
export const EMPTY_PICTURES = { fehler, keineFreunde, keineQuests, nichtsGefunden, offline, sammelbuchLeer };

/** Kopfbild eines Hauptreiters, nur auf dessen erster Seite. */
export function headPicture(route: string, filter?: string): string | undefined {
  if (route === 'menu') return start;
  if (route === 'home' && !filter) return spielen;
  if (route === 'online') return gemeinsam;
  if (route === 'pass') return ich;
  return undefined;
}
