import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/** Steckbrief des Ameisenbaus (Prototyp, #2259). Frei von three, React und DOM; Konzept: docs/spiele/ameisenbau.md. */
export const meta: WorldInfo = {
  id: 'ameisenbau',
  name: 'Ameisenbau',
  description: 'Prototyp: Grabe Gänge, richte Kammern ein und lass deine Ameisen Krümel für den Winter sammeln, bevor es das andere Volk tut.',
  genre: 'strategy',
  players: { min: 1, max: 1 },
  cameras: ['topdown'],
  vrCamera: 'vrDiorama',
  hud: true,
  // Prototyp: nur über das Schrumpftor in Mutschelbach und die direkte Adresse #/welt/ameisenbau, nicht in Bibliothek und Start.
  draft: true,
  howToPlay: [
    'Ziel: Welches Volk lagert zuerst genug Krümel für den Winter ein? Läuft die Zeit ab, gewinnt der größere Vorrat. Ausgegebene Krümel zählen trotzdem.',
    'Sammeln: Wähle Arbeiterinnen und schick sie zu einem Krümelhaufen oder einer Beere (Rechtsklick, am Handy antippen). Sie tragen von allein weiter.',
    'Graben: Wähle einen Erdblock am Rand eines Gangs und drücke „Graben“. Aus dem Block wird ein freier Raum, manchmal liegt ein Samen darin.',
    'Kammern: Ein freier Raum wird zur Kinderstube (mehr Plätze), Vorratskammer (kürzere Wege), zum Pilzgarten (eigene Krümel) oder zur Wachstube.',
    'Wächterinnen spritzen Tautropfen. Wer nass ist, läuft heim, trocknet und macht weiter. Im eigenen Bau bleiben alle trocken.',
  ],
};
