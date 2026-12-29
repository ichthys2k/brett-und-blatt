import type { Job } from '../types';

export const CHAPTER_3: readonly Job[] = [
  {
    id: 'herb-terraces', chapter: 3, title: 'Zwei Stufen für Kräuter', giver: 'Gärtnerin Biene', place: 'Am Sonnenhang',
    task: 'An diesem Hang scheint die Sonne am längsten. Meine Kräuter lieben das. Aber jeder Regen spült die Erde weg. Baust du mir zwei ebene Stufen?',
    hints: [
      'Es sind zwei Beete. Sie müssen nicht gleich hoch liegen.',
      'Mach jedes Beet für sich eben. Obenauf gehört gute Erde, kein Lehm und kein Stein.',
    ],
    done: 'Hier Salbei, dort Thymian. Riech mal!',
    leaves: 'zwei Kräuterbeete mit Steinkante',
    size: [13, 13], fall: 35,
    needs: [
      { kind: 'flat', area: [[2, 2], [10, 4]], slack: 20 },
      { kind: 'flat', area: [[2, 8], [10, 10]], slack: 20 },
      { kind: 'cover', area: [[2, 2], [10, 4]], material: 'soil' },
      { kind: 'cover', area: [[2, 8], [10, 10]], material: 'soil' },
    ],
  },
  {
    id: 'wash-place', chapter: 3, title: 'Der Waschplatz', giver: 'Wirtin Bärbel', place: 'Unter der Quelle',
    task: 'So viele Tischtücher! Hier kommt Wasser aus dem Hang. Wenn es in ein Becken liefe, könnten wir alle zusammen waschen.',
    hints: [
      'Erst sammelt das Becken das Wasser, dann reicht die Rinne es nach.',
      'Grab unten das Becken und führ dann die Rinne von der Quelle bis dorthin, immer bergab.',
    ],
    done: 'Seht nur, wie sauber! Und geplaudert haben wir auch.',
    leaves: 'Waschbecken aus Quadern',
    size: [11, 16], fall: 14,
    needs: [
      { kind: 'pool', at: [5, 12], depth: 70, cells: 8 },
      { kind: 'flow', from: [5, 1], to: [5, 9], depth: 50 },
      { kind: 'goods', goods: { ashlar: 12 } },
    ],
  },
  {
    id: 'ditch-bridge', chapter: 3, title: 'Ein Steg über den Graben', giver: 'Briefträger Hase', place: 'Auf der nassen Wiese',
    task: 'Die Wiese steht unter Wasser. Mit einem tiefen Graben würde sie trocken. Nur, wie komme ich dann hinüber? Bring mir bitte auch Bretter und Seil für einen Steg.',
    hints: [
      'Der Graben kommt zuerst, der Steg wird darüber gelegt.',
      'Grab von der einen Fahne zur anderen, tief und immer bergab. Ich baue den Steg, sobald alles da liegt.',
    ],
    done: 'Hopp, und schon bin ich drüben. Trockenen Fußes!',
    leaves: 'Holzsteg mit Seilgeländer',
    size: [17, 9], fall: 6,
    needs: [
      { kind: 'flow', from: [1, 3], to: [15, 5], depth: 90 },
      { kind: 'goods', goods: { board: 20, rope: 4 } },
    ],
  },
  {
    id: 'market-lane', chapter: 3, title: 'Der Weg zum Markt', giver: 'Händlerin Maus', place: 'Zwischen Dorf und Markt',
    task: 'Mein Marktkarren rollt mir hier immer davon. Mach den Weg bitte ganz sanft. Und mit Steinen, damit die Räder greifen.',
    hints: [
      'Je länger der Weg, desto sanfter kann er sein.',
      'Trag oben etwas ab und füll unten auf. Die Steine lege ich selbst, bring sie nur her.',
    ],
    done: 'Er rollt nicht mehr weg! Komm, heute gibt es Käse.',
    leaves: 'gepflasterter Marktweg',
    size: [18, 12], fall: 36,
    needs: [
      { kind: 'way', from: [1, 10], to: [16, 1], step: 18 },
      { kind: 'goods', goods: { limestone: 24 } },
    ],
  },
  {
    id: 'sheep-wash', chapter: 3, title: 'Die Schafwäsche', giver: 'Schäfer Igel', place: 'An der Weide',
    task: 'Vor dem Scheren müssen die Schafe baden, sonst ist die Wolle voller Kletten. Ich brauche ein Becken, das nicht versickert.',
    hints: [
      'Durch Lehm kommt kein Wasser.',
      'Grab das Becken etwas tiefer als nötig. Dann leg den ganzen Grund mit Lehm aus, auch die Ränder unter Wasser.',
    ],
    done: 'Eins nach dem anderen, meine Lieben. Schau, wie weiß sie sind!',
    leaves: 'Schafbad mit Bretterzaun',
    size: [12, 12], fall: 7,
    needs: [
      { kind: 'pool', at: [5, 5], depth: 80, cells: 10, lining: 'clay' },
      { kind: 'goods', goods: { board: 16 } },
    ],
  },
  {
    id: 'woodpecker-grove', chapter: 3, title: 'Ein Wald für Specht Pauli', giver: 'Specht Pauli', place: 'Auf dem kahlen Hügel',
    task: 'Früher stand hier ein Wald, sagt meine Großmutter. Pflanzt du einen neuen? Bis die Bäume groß sind, wohnen wir in Kästen aus Brettern.',
    hints: [
      'Fäll nicht alle Bäume auf einmal, dann hast du immer Setzlinge.',
      'Buchen und Fichten sind beide willkommen. Lass zwischen zwei Setzlingen immer etwas Platz.',
    ],
    done: 'Tock, tock, tock! Das heißt Danke.',
    leaves: 'junger Wald mit Nistkästen',
    size: [18, 16], fall: 12,
    needs: [
      { kind: 'trees', area: [[1, 1], [16, 14]], count: 20 },
      { kind: 'goods', goods: { board: 12 } },
    ],
  },
];
