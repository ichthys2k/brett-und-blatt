import type { Job } from '../types';

export const CHAPTER_2: readonly Job[] = [
  {
    id: 'duck-pond', chapter: 2, title: 'Der Ententeich', giver: 'Frau Ente', place: 'In der Senke',
    task: 'Meine Küken wollen schwimmen lernen, aber im Bach ist es ihnen zu wild. Ein kleiner Teich wäre genau richtig.',
    hints: [
      'Wasser bleibt nur stehen, wo der Rand ringsum hoch genug ist.',
      'Achte auf die Seite, die bergab liegt. Dort läuft es zuerst hinaus. Schütte den Rand höher oder grab tiefer.',
    ],
    done: 'Platsch! Alle sieben sind schon drin.',
    leaves: 'Teich mit Schilf',
    size: [11, 11], fall: 8,
    needs: [
      { kind: 'pool', at: [5, 5], depth: 70, cells: 10 },
    ],
  },
  {
    id: 'threshing-floor', chapter: 2, title: 'Die Tenne', giver: 'Müller Dachs', place: 'Beim Kornfeld',
    task: 'Zum Dreschen brauche ich einen glatten, festen Boden. Lehm wird hart wie Stein, wenn er trocknet. Machst du mir so eine Tenne?',
    hints: [
      'Erst eben machen, dann den Lehm darauf.',
      'Wenn der Platz eben ist, verteil den Lehm in einer dünnen Lage, sonst wird er wieder krumm.',
    ],
    done: 'Wunderbar glatt! Da geht kein Korn verloren.',
    leaves: 'Tenne aus Lehm mit Dach',
    size: [11, 10], fall: 18,
    needs: [
      { kind: 'flat', area: [[2, 2], [8, 7]], slack: 20 },
      { kind: 'cover', area: [[2, 2], [8, 7]], material: 'clay' },
    ],
  },
  {
    id: 'sand-box', chapter: 2, title: 'Die Sandkuhle', giver: 'Spatz Sprosse', place: 'Am Dorfrand',
    task: 'Wir Kleinen wollen auch buddeln! Aber richtig, mit Sand. Gräbst du uns eine flache Kuhle und machst sie voll Sand?',
    hints: [
      'Sand bleibt nur in der Kuhle, wenn die Kuhle zuerst da ist.',
      'Grab die ganze Fläche etwas tiefer. Dann kommt überall eine Lage Flusssand darauf.',
    ],
    done: 'Juhu! Ich baue eine Burg, und du darfst mitmachen.',
    leaves: 'Sandkuhle mit Burg',
    size: [9, 9], fall: 5,
    needs: [
      { kind: 'pit', area: [[2, 2], [6, 6]], depth: 50, cells: 16 },
      { kind: 'cover', area: [[2, 2], [6, 6]], material: 'river-sand' },
    ],
  },
  {
    id: 'cart-track', chapter: 2, title: 'Der Karrenweg', giver: 'Herr Igel', place: 'Am steilen Hang',
    task: 'Meine Bienenkörbe stehen oben am Hang. Mit dem Karren komme ich da nicht hoch, es ist viel zu steil. Kannst du mir einen Weg bauen?',
    hints: [
      'Ein Weg muss nicht geradeaus gehen.',
      'Führ den Weg schräg am Hang entlang. Grab ihn an der Bergseite hinein und schütte ihn an der Talseite auf.',
    ],
    done: 'Schau, ich schiebe mit einer Hand! Oben gibt es Honig.',
    leaves: 'Karrenweg mit Geländer',
    size: [20, 14], fall: 55,
    needs: [
      { kind: 'way', from: [2, 12], to: [17, 2], step: 30 },
    ],
  },
  {
    id: 'pancake-feast', chapter: 2, title: 'Pfannkuchen für alle', giver: 'Bäckerin Gans', place: 'Auf dem Dorfplatz',
    task: 'Heute backe ich Pfannkuchen fürs ganze Dorf! Ich brauche einen ebenen Platz für die lange Tafel, und natürlich Eier, Milch und Mehl.',
    hints: [
      'Eier und Milch kommen von deinen Tieren.',
      'Mach erst den Platz eben. Mehl bekommst du aus der Mühle, Eier aus dem Hühnerhof, Milch von Ziegen oder Kühen.',
    ],
    done: 'Der erste ist für dich. Vorsicht, heiß!',
    leaves: 'lange Tafel mit Bänken',
    size: [12, 8], fall: 16,
    needs: [
      { kind: 'flat', area: [[1, 2], [10, 5]], slack: 20 },
      { kind: 'goods', goods: { eggs: 12, milk: 8, flour: 10 } },
    ],
  },
  {
    id: 'wind-hedge', chapter: 2, title: 'Bäume gegen den Wind', giver: 'Schäfer Igel', place: 'Am Rand der Weide',
    task: 'Hier pfeift der Wind so sehr, dass meine Schafe schief stehen. Eine Reihe Fichten würde ihn bremsen.',
    hints: [
      'Fichten sind die Bäume mit den Nadeln.',
      'Pflanz sie dicht in zwei Reihen. Durch eine Lücke pfeift der Wind wieder durch.',
    ],
    done: 'Merkst du es? Ganz still. Die Schafe stehen wieder gerade.',
    leaves: 'Reihe junger Fichten',
    size: [20, 7], fall: 6,
    needs: [
      { kind: 'trees', area: [[1, 1], [18, 5]], count: 14, species: 'spruce' },
    ],
  },
];
