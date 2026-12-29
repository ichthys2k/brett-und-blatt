import { heuteKurz, ortAuskunft, type HeuteZeile, type OrtAuskunft } from './dorfMarkt';

/*
 * Orte der Stadt Mutschelbach (Refs #2161, Grundstufe), reine Logik ohne Oberfläche: Auskunft und Knöpfe zu den sechs Orten,
 * die die Bühne meldet (`rathaus`, `turniertafel`, `brett`, `spiegel`, `laden`, `graben`). Die Aktionen sind Kennungen; die Web-App
 * führt sie aus (`ConsoleWorld`). Rathaus und Turniertafel öffnen Fenster über der Stadt (`stadtFensterFuer`, Paket D1,
 * `console/stadt/StadtFenster.tsx`); wo ein Ziel eine ganze Seite braucht, merkt sich die Stadt den Rückweg.
 */

export const STADT_ORTE = ['rathaus', 'turniertafel', 'brett', 'spiegel', 'laden', 'graben'] as const;
export type StadtOrtId = (typeof STADT_ORTE)[number];

export function stadtOrtAuskunft(placeId: string, zeilen: readonly HeuteZeile[], { vr = false, graebt = false }: { vr?: boolean | undefined; graebt?: boolean } = {}): OrtAuskunft | null {
  switch (placeId) {
    case 'rathaus':
      return {
        text: 'Rathaus: Quests, Turniere, offene Tische und deine Party.',
        actions: [
          { id: 'party', label: 'Party' },
          { id: 'runden', label: 'Offene Tische' },
          { id: 'turniere', label: 'Turniere' },
          { id: 'questbuch', label: 'Questbuch' },
        ],
      };
    case 'turniertafel':
      return { text: 'Turniertafel: Hier siehst du, welche Turniere laufen und wie sie stehen.', actions: [{ id: 'turniere', label: 'Turniere ansehen' }] };
    case 'brett':
      return {
        text: `Schwarzes Brett: Gesuche nach Mitspielern. Der Ausrufer: ${heuteKurz(zeilen)}`,
        actions: [
          { id: 'gesuche', label: 'Gesuche ansehen' },
          { id: 'heute', label: 'Ausrufer' },
        ],
      };
    case 'spiegel':
      return ortAuskunft('spiegel', zeilen);
    case 'laden':
      return { text: 'Laden: Hier kaufst du mit deiner Backzeit zum festen Preis Hüte, Tiere und mehr für deine Figur (einen Tausch unter Spielern gibt es nicht).', actions: [{ id: 'laden:hut', label: 'Laden ansehen' }] };
    case 'graben':
      if (vr) return { text: 'Mit der VR-Brille kannst du noch nicht graben. Komm ohne Brille wieder, dann zeige ich dir alles.', actions: [] };
      if (graebt) return { text: 'Geh durch das Gartentor: Auf den Wiesen dahinter gräbst du.', actions: [] };
      return {
        text: 'Hallo, ich bin Mats! Hinter dem Tor kannst du graben, Bäume fällen und Werkzeug bauen. Dort bist du für dich allein, mit „Zurück“ kommst du wieder her.',
        actions: [{ id: 'graben', label: 'Zum Graben' }],
      };
    default:
      return null;
  }
}

/** Fenster über der Stadt: das Rathaus mit Abschnitten, die Turniertafel mit dem Zwischenstand. */
export type StadtFensterArt = 'rathaus' | 'turniertafel';
export type RathausAbschnitt = 'party' | 'runden' | 'turniere' | 'questbuch';

export interface StadtFensterZiel {
  art: StadtFensterArt;
  /** Nur beim Rathaus: der Abschnitt, mit dem das Fenster beginnt. */
  abschnitt?: RathausAbschnitt;
}

const RATHAUS_ABSCHNITTE: readonly string[] = ['party', 'runden', 'turniere', 'questbuch'];

/** Welches Fenster eine Aktion an einem Ort öffnet; `null`, wenn sie kein Fenster öffnet (Spiegel, Laden, Schwarzes Brett). */
export function stadtFensterFuer(placeId: string, actionId: string): StadtFensterZiel | null {
  if (placeId === 'rathaus' && RATHAUS_ABSCHNITTE.includes(actionId)) return { art: 'rathaus', abschnitt: actionId as RathausAbschnitt };
  if (placeId === 'turniertafel' && actionId === 'turniere') return { art: 'turniertafel' };
  return null;
}

/** Ankunftsort (Ort-Kennung der Bühne) nach der Rückkehr von einer ganzen Seite, die ein Fenster aufgerufen hat. */
export function stadtFensterAnkunft(art: StadtFensterArt): string {
  return art === 'rathaus' ? 'ort-rathaus' : 'ort-turniertafel';
}
