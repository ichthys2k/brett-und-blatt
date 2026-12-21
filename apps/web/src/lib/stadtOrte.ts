import { heuteKurz, ortAuskunft, type HeuteZeile, type OrtAuskunft } from './dorfMarkt';

/*
 * Orte der Stadt Mutschelbach (Refs #2161, Grundstufe), reine Logik ohne Oberfläche: Auskunft und Knöpfe zu den fünf Orten,
 * die die Bühne meldet (`rathaus`, `turniertafel`, `brett`, `spiegel`, `laden`). Die Aktionen sind Kennungen; die Web-App
 * führt sie aus (`ConsoleWorld`). Heute wechselt sie dafür die Seite; ein späteres Paket öffnet stattdessen Fenster in der
 * Stadt, ohne diese Tabelle zu ändern.
 */

export const STADT_ORTE = ['rathaus', 'turniertafel', 'brett', 'spiegel', 'laden'] as const;
export type StadtOrtId = (typeof STADT_ORTE)[number];

export function stadtOrtAuskunft(placeId: string, zeilen: readonly HeuteZeile[]): OrtAuskunft | null {
  switch (placeId) {
    case 'rathaus':
      return {
        text: 'Rathaus: Quests, Turniere, offene Runden und deine Party.',
        actions: [
          { id: 'questbuch', label: 'Questbuch' },
          { id: 'turniere', label: 'Turniere' },
          { id: 'runden', label: 'Offene Runden' },
          { id: 'party', label: 'Party' },
        ],
      };
    case 'turniertafel':
      return { text: 'Turniertafel: Hier siehst du, welche Turniere laufen und wie sie stehen.', actions: [{ id: 'turniere', label: 'Turniere ansehen' }] };
    case 'brett':
      return { text: `Schwarzes Brett: ${heuteKurz(zeilen)}`, actions: [{ id: 'heute', label: 'Heute lesen' }] };
    case 'spiegel':
      return ortAuskunft('spiegel', zeilen);
    case 'laden':
      return { text: 'Laden: Hier kaufst du mit deiner Backzeit zum festen Preis Hüte, Tiere und mehr für deine Figur (einen Tausch unter Spielern gibt es nicht).', actions: [{ id: 'laden:hut', label: 'Laden ansehen' }] };
    default:
      return null;
  }
}
