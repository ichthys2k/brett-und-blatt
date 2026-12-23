import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/**
 * Steckbrief des 3D-Aufbauspiels „Brezelbach 3D“ (#1611, W7 #1619).
 * Strikt frei von `three`, `@react-three/*`, Rapier und DOM-APIs.
 */
export const meta: WorldInfo = {
  id: 'brezelbach-3d',
  name: 'Mutschelland 3D',
  description:
    'Ruhiges 3D-Aufbauspiel für eine eigene Mutschelbacher Dorfinsel: Bauen aus der Vogelperspektive, Spazieren durch die Straßen und Drehen auf dem VR-Dioramatisch. Experiment: unfertig, kann wackeln.',
  genre: 'builder',
  players: { min: 1, max: 8 },
  cameras: ['topdown', 'third', 'vrDiorama'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Wähle in der Bauansicht (Vogelperspektive) ein Gebäude oder einen Weg aus der Palette und tippe auf ein freies Inselfeld.',
    'Nutze die Werkzeuge Bauen, Drehen (Q/E in 90°-Schritten), Versetzen und Abreißen.',
    'Schalte jederzeit in den 3D-Spaziergang, um als eigene Figur samt Passtier durch dein Dorf zu laufen, oder ins VR-Diorama.',
    'Im Kreativ-Modus baust du frei; im Baukasse-Modus sammelst du Sterne durch Dorfaufgaben und 2D-Mutschelland-Freischaltungen.',
    'Im Online-Tisch kann die Tischleitung entscheiden, ob Gäste mitbauen dürfen – der komplette Dorfstand wird live synchronisiert.',
    'Im 3D-Spaziergang laufen Pfeiltasten oder WASD (Shift = rennen), Leertaste springt, X oder C ist der Hecht (am Gamepad X, am Handy der Knopf „Hecht“); an Kante oder Leiter lässt er los.',
    'Südlich der Insel liegt die Mutschelwiese, ein Spielplatz ohne Schaden und ohne Bauplätze: Eisteich, Bäckerei-Band, Teigkissen, Windmühle mit Aufwind und Mehlkahn, Mutschelturm mit Kanten und Leiter und ein Wandsprung-Schacht. Wer herunterfällt, landet wieder am Rastplatz.',
    'Der Mutschel-Lieferlauf misst deine Zeit über vier Haltepunkte bis zur Aussicht auf dem Turm; die Bestzeit bleibt auf deinem Gerät. Im Online-Tisch kannst du andere mit dem Hecht sanft anschubsen – sie stolpern kurz, mehr passiert nicht.',
  ],
  // Zeichnet sein HUD mit `@brett-und-blatt/hud`; die Web-App blendet den eigenen Reaktionsknopf aus (G4 #1969).
  hud: true,
  draft: false,
  experiment: true,
  requiresServerSaveFeature: true,
};
