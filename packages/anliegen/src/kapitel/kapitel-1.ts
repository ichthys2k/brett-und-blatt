import type { Job } from '../types';

export const CHAPTER_1: readonly Job[] = [
  {
    id: 'first-hut', chapter: 1, title: 'Platz für die erste Hütte', giver: 'Baumeister Biber', place: 'Am sanften Hang',
    task: 'Hier soll unsere erste Hütte stehen. Aber der Boden ist schief, da rollt mir jeder Apfel aus der Tür. Machst du mir den Platz eben und bringst Holz für die Wände?',
    hints: [
      'Du musst nicht alles abtragen. Was oben zu viel ist, fehlt unten.',
      'Grab an der hohen Seite und schütte die Erde an der niedrigen Seite wieder hin.',
    ],
    done: 'Schau, der Apfel bleibt liegen! Jetzt kann die Hütte stehen.',
    leaves: 'kleine Holzhütte',
    size: [9, 9], fall: 18,
    needs: [
      { kind: 'flat', area: [[2, 2], [6, 6]], slack: 15 },
      { kind: 'goods', goods: { wood: 10 } },
    ],
  },
  {
    id: 'village-well', chapter: 1, title: 'Der Brunnen', giver: 'Frau Ente', place: 'Auf der Wiese',
    task: 'Jeden Morgen laufe ich mit dem Eimer bis zum Bach. Tief unter der Wiese gibt es auch Wasser. Gräbst du mir ein Loch, bis es da unten feucht wird?',
    hints: [
      'Ein Brunnen ist schmal. Grab lieber tief als breit.',
      'Bleib auf einer Stelle und grab immer weiter nach unten. Für die Mauer am Rand brauche ich Kalkstein.',
    ],
    done: 'Hörst du es platschen? Wasser, gleich vor der Tür!',
    leaves: 'Brunnen mit Steinrand',
    size: [9, 9], fall: 5,
    needs: [
      { kind: 'pit', area: [[3, 3], [5, 5]], depth: 300, cells: 2 },
      { kind: 'goods', goods: { limestone: 12 } },
    ],
  },
  {
    id: 'dry-feet', chapter: 1, title: 'Trockene Füße', giver: 'Briefträger Hase', place: 'Auf dem matschigen Weg',
    task: 'Nach jedem Regen stecke ich hier im Matsch fest, samt Briefen. Mit Steinen auf dem Weg bliebe ich trocken.',
    hints: [
      'Eine dünne Lage reicht schon.',
      'Nimm Kalkstein in den Beutel und schütte überall auf den Weg ein bisschen davon.',
    ],
    done: 'Klack, klack, klack. So klingt ein trockener Weg!',
    leaves: 'heller Steinweg',
    size: [8, 14], fall: 6,
    needs: [
      { kind: 'cover', area: [[3, 1], [4, 12]], material: 'limestone' },
    ],
  },
  {
    id: 'rain-around', chapter: 1, title: 'Der Regen soll ums Haus', giver: 'Gärtnerin Biene', place: 'Am Hang hinter dem Haus',
    task: 'Wenn es regnet, läuft das Wasser vom Hang direkt in mein Haus. Grab bitte eine Rinne, die es daran vorbeiführt.',
    hints: [
      'Wasser läuft nur bergab. Schon ein kleiner Buckel hält es auf.',
      'Fang oben an der Fahne an und grab Stück für Stück nach unten, überall gleich tief.',
    ],
    done: 'Da rinnt es hin, und meine Stube bleibt trocken. Danke!',
    leaves: 'Rinne mit Grasrand',
    size: [9, 16], fall: 14,
    needs: [
      { kind: 'flow', from: [3, 1], to: [5, 14], depth: 50 },
    ],
  },
  {
    id: 'shady-bench', chapter: 1, title: 'Schatten für die Bank', giver: 'Wirtin Bärbel', place: 'Auf der sonnigen Wiese',
    task: 'Hier sitzen die Leute gern, aber die Sonne brennt. Ein paar Buchen wären schön, und Bretter für eine Bank.',
    hints: [
      'Setzlinge bekommst du, wenn du einen Baum fällst.',
      'Buchen haben runde Kronen. Pflanz die Setzlinge mit etwas Abstand, dann haben alle Platz.',
    ],
    done: 'Noch sind sie klein. Aber warte, bis hier alle im Schatten sitzen!',
    leaves: 'Bank zwischen jungen Buchen',
    size: [12, 10], fall: 5,
    needs: [
      { kind: 'trees', area: [[1, 1], [10, 8]], count: 6, species: 'beech' },
      { kind: 'goods', goods: { board: 8 } },
    ],
  },
];
