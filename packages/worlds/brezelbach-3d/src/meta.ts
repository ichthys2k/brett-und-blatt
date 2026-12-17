import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/**
 * Steckbrief des 3D-Aufbauspiels „Brezelbach 3D“ (#1611, W7 #1619).
 * Strikt frei von `three`, `@react-three/*`, Rapier und DOM-APIs.
 */
export const meta: WorldInfo = {
  id: 'brezelbach-3d',
  name: 'Brezelbach 3D',
  description:
    'Ruhiges 3D-Aufbauspiel für eine eigene Brezelbacher Dorfinsel: Bauen aus der Vogelperspektive, Spazieren durch die Straßen und Drehen auf dem VR-Dioramatisch.',
  genre: 'builder',
  players: { min: 1, max: 8 },
  cameras: ['topdown', 'third', 'vrDiorama'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Wähle in der Bauansicht (Vogelperspektive) ein Gebäude oder einen Weg aus der Palette und tippe auf ein freies Inselfeld.',
    'Nutze die Werkzeuge Bauen, Drehen (Q/E in 90°-Schritten), Versetzen und Abreißen.',
    'Schalte jederzeit in den 3D-Spaziergang, um als eigene Figur samt Passtier durch dein Dorf zu laufen, oder ins VR-Diorama.',
    'Im Kreativ-Modus baust du frei; im Baukasse-Modus sammelst du Sterne durch Dorfaufgaben und 2D-Brezelbach-Freischaltungen.',
    'Im Online-Raum kann die Raumleitung entscheiden, ob Gäste mitbauen dürfen – der komplette Dorfstand wird live synchronisiert.',
  ],
  draft: false,
  requiresServerSaveFeature: true,
};
