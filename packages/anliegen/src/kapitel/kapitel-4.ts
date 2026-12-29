import type { Job } from '../types';

export const CHAPTER_4: readonly Job[] = [
  {
    id: 'flood-bank', chapter: 4, title: 'Der Damm am Bach', giver: 'Biberin Berta', place: 'Am flachen Ufer',
    task: 'Im Frühling steigt der Bach und dann steht der Garten unter Wasser. Ein langer Damm hält ihn zurück. Damit kenne ich mich aus, aber allein schaffe ich es nicht.',
    hints: [
      'Lockere Erde rutscht. Ein hoher Damm braucht unten viel Breite.',
      'Schütte auf der ganzen Länge auf und immer wieder nach, bis nichts mehr rutscht. Lehm hält steiler als Erde.',
    ],
    done: 'Soll der Bach nur kommen. Der Damm hält!',
    leaves: 'Damm mit Weidenzweigen',
    size: [18, 11], fall: 4,
    needs: [
      { kind: 'mound', area: [[2, 4], [15, 6]], height: 120, cells: 14 },
    ],
  },
  {
    id: 'inn-cellar', chapter: 4, title: 'Der Keller vom Gasthof', giver: 'Wirtin Bärbel', place: 'Neben dem Gasthof',
    task: 'Im Sommer wird mir die Milch sauer. Tief unter der Erde ist es immer kühl. Hilfst du mir, einen Keller zu graben?',
    hints: [
      'So tief unten kommt oft Fels. Mit der Eisenhacke geht es leichter.',
      'Grab eine Ecke zuerst ganz tief und dann von dort aus zur Seite. Für die Wände brauche ich Quader und Mörtel.',
    ],
    done: 'Brr, herrlich kalt! Hier bleibt alles frisch.',
    leaves: 'Kellertreppe mit Tür',
    size: [11, 11], fall: 8,
    needs: [
      { kind: 'pit', area: [[3, 3], [7, 7]], depth: 250, cells: 9 },
      { kind: 'goods', goods: { ashlar: 24, mortar: 16 } },
    ],
  },
  {
    id: 'crane-base', chapter: 4, title: 'Fester Stand für den Kran', giver: 'Baumeister Biber', place: 'Am Lagerplatz',
    task: 'Mein neuer Kran hebt schwere Lasten. Aber wehe, er steht schief! Der Platz muss ganz genau eben sein.',
    hints: [
      'Schau von der Seite über den Platz, dann siehst du jeden Buckel.',
      'Kleine Stiche helfen am Schluss. Nimm oben nur noch wenig weg und füll nur noch wenig auf.',
    ],
    done: 'Kerzengerade! Jetzt heben wir, was du willst.',
    leaves: 'Holzkran',
    size: [11, 11], fall: 22,
    needs: [
      { kind: 'flat', area: [[2, 2], [8, 8]], slack: 8 },
      { kind: 'goods', goods: { wood: 20, nails: 20, iron: 6 } },
    ],
  },
  {
    id: 'fire-pond', chapter: 4, title: 'Der Löschteich', giver: 'Küsterin Minka', place: 'Mitten in der Stadt',
    task: 'Bei so vielen Holzhäusern schlafe ich schlecht. Wenn hier ein tiefer Teich wäre, hätten wir im Notfall sofort Wasser. Dazu Krüge und Seile.',
    hints: [
      'Tief ist wichtiger als groß.',
      'Grab in der Mitte richtig tief. Wenn es an einer Seite hinausläuft, schütte dort den Rand höher.',
    ],
    done: 'Jetzt schlafe ich gut. Und die Frösche sind auch schon da.',
    leaves: 'Löschteich mit Eimerkette',
    size: [13, 13], fall: 8,
    needs: [
      { kind: 'pool', at: [6, 6], depth: 130, cells: 14 },
      { kind: 'goods', goods: { jug: 10, rope: 6 } },
    ],
  },
  {
    id: 'lookout-path', chapter: 4, title: 'Der Weg zur Aussicht', giver: 'Wegwartin Gams', place: 'Am steilen Berg',
    task: 'Von da oben sieht man die ganze Stadt. Aber nur ich komme hinauf, ich bin ja eine Gams. Baust du einen Weg, den alle gehen können?',
    hints: [
      'Bergwege gehen im Zickzack.',
      'Geh erst schräg nach der einen Seite, dann schräg nach der anderen. So wird aus steil ganz sanft.',
    ],
    done: 'Alle sind oben! Schau, da unten ist dein erstes Haus.',
    leaves: 'Bergweg mit Aussichtsbank',
    size: [20, 14], fall: 60,
    needs: [
      { kind: 'way', from: [2, 12], to: [18, 1], step: 30 },
      { kind: 'goods', goods: { board: 20, nails: 16 } },
    ],
  },
];
