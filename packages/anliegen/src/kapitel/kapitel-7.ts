import type { Job } from '../types';

export const CHAPTER_7: readonly Job[] = [
  {
    id: 'rubble-hill', chapter: 7, title: 'Der Aussichtshügel', giver: 'Dachs Dora', place: 'Am Stadtrand',
    task: 'Überall wird gebaut und überall liegt Erde herum. Wohin damit? Ich weiß es: Wir machen einen Berg daraus. Einen mit Aussicht!',
    hints: [
      'Jede Grube irgendwo macht deinen Hügel höher.',
      'Bring den Aushub von anderen Baustellen mit. Schütte immer in die Mitte und lass es rutschen, bis es hält.',
    ],
    done: 'Aus einem Haufen Erde ist ein Berg geworden. Mach mit mir den ersten Gipfelblick.',
    leaves: 'Aussichtshügel mit Turm',
    size: [20, 20], fall: 5,
    needs: [
      { kind: 'mound', area: [[6, 6], [13, 13]], height: 300, cells: 12 },
      { kind: 'goods', goods: { scaffold: 8 } },
    ],
  },
  {
    id: 'three-steps', chapter: 7, title: 'Drei Stufen für neue Häuser', giver: 'Baumeister Biber', place: 'Am Hang über der Altstadt',
    task: 'Unten ist kein Platz mehr, also bauen wir am Hang. Drei lange Stufen, auf jeder eine Häuserreihe. So hat jeder eine Aussicht.',
    hints: [
      'Fang mit der mittleren Stufe an.',
      'Was du aus der oberen Stufe gräbst, füllst du vorn an der unteren an. Dann trägst du nicht so weit.',
    ],
    done: 'Drei Stufen, drei Reihen, und jeder sieht das Tal. Gute Arbeit!',
    leaves: 'drei Häuserreihen am Hang',
    size: [16, 18], fall: 38,
    needs: [
      { kind: 'flat', area: [[2, 2], [13, 4]], slack: 20 },
      { kind: 'flat', area: [[2, 7], [13, 9]], slack: 20 },
      { kind: 'flat', area: [[2, 12], [13, 14]], slack: 20 },
      { kind: 'goods', goods: { beam: 16, brick: 40 } },
    ],
  },
  {
    id: 'two-gutters', chapter: 7, title: 'Zwei Rinnen, ein Becken', giver: 'Landvermesserin Fuchs', place: 'Zwischen den neuen Häusern',
    task: 'Zwei Dächer, zwei Regenrinnen, aber nur ein Becken. Rechts und links soll das Wasser hineinlaufen. Ich habe es ausgemessen: Es geht!',
    hints: [
      'Bau eine Rinne fertig, bevor du die zweite anfängst.',
      'Grab das Becken so tief, dass beide Rinnen darüber enden. Dann führst du jede für sich bergab.',
    ],
    done: 'Von rechts, von links, und alles in ein Becken. Wie gezeichnet!',
    leaves: 'Regenbecken mit zwei Rinnen',
    size: [21, 15], fall: 12,
    needs: [
      { kind: 'pool', at: [10, 11], depth: 100, cells: 12 },
      { kind: 'flow', from: [2, 1], to: [7, 10], depth: 50 },
      { kind: 'flow', from: [18, 1], to: [13, 10], depth: 50 },
      { kind: 'goods', goods: { brick: 24 } },
    ],
  },
  {
    id: 'town-park', chapter: 7, title: 'Der neue Stadtpark', giver: 'Gärtnerin Biene', place: 'Mitten in der neuen Stadt',
    task: 'Zwischen all dem neuen Stein brauchen die Leute etwas Grünes. Ein Teich, viele Bäume und ein ebenes Stück Wiese zum Spielen.',
    hints: [
      'Teich, Bäume, Wiese. Mach eins nach dem anderen.',
      'Grab den Teich an der tiefen Seite. Die Wiese liegt daneben, und die Bäume passen überall, wo noch Platz ist.',
    ],
    done: 'Hörst du die Kinder? So klingt ein guter Park.',
    leaves: 'Stadtpark',
    size: [22, 18], fall: 8,
    needs: [
      { kind: 'flat', area: [[2, 2], [9, 7]], slack: 20 },
      { kind: 'pool', at: [15, 12], depth: 80, cells: 12 },
      { kind: 'trees', area: [[1, 1], [20, 16]], count: 20 },
    ],
  },
  {
    id: 'handcart-ramp', chapter: 7, title: 'Die sanfte Rampe', giver: 'Hase Hedda', place: 'Vom Markt zur Oberstadt',
    task: 'Meine Oma fährt im Rollstuhl. Die meisten Wege hier sind ihr zu steil. Kannst du eine Rampe bauen, die sie ganz allein hinaufkommt?',
    hints: [
      'Ganz sanft heißt ganz lang.',
      'Bau in langen Kehren hin und her. Je Schritt darf es nur ein kleines bisschen höher gehen.',
    ],
    done: 'Oma ist schon oben! Sie winkt dir.',
    leaves: 'Rampe mit Handlauf',
    size: [23, 14], fall: 24,
    needs: [
      { kind: 'way', from: [1, 12], to: [21, 1], step: 12 },
      { kind: 'goods', goods: { beam: 12, brick: 30 } },
    ],
  },
];
