import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/**
 * Steckbrief der Mini-Voxel-Welt „Klötzchenland“ (#1611, W8 #1620).
 * Strikt frei von `three`, `@react-three/*` und DOM-APIs.
 */
export const meta: WorldInfo = {
  id: 'kloetzchenland',
  name: 'Klötzchenland',
  description:
    'Bunte Voxel-Bauwelt mit Hügeln, Bäumen, Seen und Höhlen: in Ego- oder 3rd-Person-Sicht erkunden, frei bauen und gemeinsam mit bis zu 8 Spielern gestalten.',
  genre: 'voxel',
  players: { min: 1, max: 8 },
  cameras: ['first', 'third', 'vrDiorama'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Laufe mit WASD oder den Pfeiltasten über Hügel, springe mit Leertaste und schwimme im blauen Wasser.',
    'Wähle mit den Tasten 1–9 oder über die Bauliste unten einen Blocktyp aus Gras, Erde, Stein, Holz, Pflaster, Fachwerk, Ziegel, Wasser, Laub, Sand, Schnee, Planken, Backstein, Glas oder Erz.',
    'Linksklick (oder F) baut den anvisierten Block ab; Rechtsklick (oder R) setzt deinen gewählten Block direkt an die freie Seite; Q/E oder Rechtsziehen drehen den Blick. B öffnet den Beutel, C wechselt zwischen Laufen und Bauen, V dreht eine Bauvorlage, G öffnet die Reaktionen.',
    'Wechsle jederzeit zwischen Ego-Ansicht, 3rd-Person mit Figur samt Passtier und VR-Ansicht (mit optionalem VR-Ego-Komfort via 30°-Drehung und Vignette).',
    'Im Online-Raum entscheidet die Raumleitung live, ob Gäste mitbauen dürfen – alle Blockänderungen werden kompakt als Chunks-Deltas synchronisiert.',
  ],
  draft: false,
  requiresServerSaveFeature: true,
  hud: true,
};
