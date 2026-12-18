import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/**
 * Steckbrief der 2.5D/3D-Jump'n'Run-Welt „Gipfelhüpfer“ (#1611, W6 #1618).
 * Strikt frei von `three`, `@react-three/*`, Rapier und DOM-APIs.
 */
export const meta: WorldInfo = {
  id: 'gipfelhuepfer',
  name: 'Gipfelhüpfer',
  description:
    '2.5D- und 3D-Jump\'n\'Run über vier Brezelbacher Kurse mit Geist-Bestzeit, Koop-Schaltern, optionalen Rätseltoren und VR-Diorama.',
  genre: 'jump-and-run',
  players: { min: 1, max: 8 },
  cameras: ['side25d', 'third', 'vrDiorama'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Laufe mit A/D oder Pfeiltasten (im 3D-Verfolger auch W/S) bzw. mit dem linken Stick über die Plattformen zum Gipfelziel.',
    'Drücke Leertaste oder A bzw. den Sprungknopf für Sprünge – kurzes Antippen hüpft flach, Halten springt hoch.',
    'Aktiviere grüne Fahnen als Checkpoints, nutze rote Sprungfedern für hohe Bögen und sammle unterwegs goldene Sterne.',
    'Kinderregel ohne Verlust: Wer abrutscht, springt sanft zum letzten Checkpoint zurück. Im Solo jagst du deinen Bestzeit-Geist.',
    'Optional öffnen Lern-Rätseltore (Taste E oder Aktionsknopf) schnelle Abkürzungen; im Online-Raum öffnen blaue Schalter Koop-Brücken.',
  ],
  draft: false,
  hud: true,
};
