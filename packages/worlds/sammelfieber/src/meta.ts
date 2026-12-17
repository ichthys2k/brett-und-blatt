import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/**
 * Steckbrief der Team-Welt „Sammelfieber“ (#1690, Vorhaben #1611).
 * Strikt frei von `three`, `@react-three/*`, Rapier und DOM-APIs.
 * `draft: true`, bis Cornelius die Welt freigibt (dann `draft` entfernen und `releaseDates.json` ergänzen).
 */
export const meta: WorldInfo = {
  id: 'sammelfieber',
  name: 'Sammelfieber',
  description:
    'Drei Minuten Teamspiel auf einer Wiesen-Insel: Brezeln und goldene Brezeln einsammeln, zum Korb tragen und gemeinsam den Vorrat füllen – mit Bots oder online mit bis zu 8 Spielern.',
  genre: 'adventure',
  players: { min: 1, max: 8 },
  cameras: ['topdown', 'third', 'vrDiorama'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Lauf mit WASD oder den Pfeiltasten bzw. dem linken Stick über die Wiese und sammle Brezeln ein; goldene Brezeln zählen dreifach.',
    'Du trägst höchstens vier Brezeln. Bring sie zum Korb in der Mitte, dann landen sie im gemeinsamen Vorrat des Teams.',
    'Die Leertaste oder der Sprungknopf hüpft über den Weg; E oder der Aktionsknopf winkt deinem Team zu.',
    'Nach drei Minuten zählt der gemeinsame Vorrat: Je mehr, desto mehr Sterne gibt es für alle.',
    'Allein oder mit wenigen Leuten helfen dir Bots beim Sammeln; online spielt ihr zu zweit bis zu acht im selben Raum.',
  ],
  draft: true,
};
