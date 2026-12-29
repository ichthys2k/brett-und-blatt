import type { Job } from '../types';

export const CHAPTER_5: readonly Job[] = [
  {
    id: 'guild-feast', chapter: 5, title: 'Das Festessen der Zünfte', giver: 'Bäckerin Gans', place: 'Vor dem Zunfthaus',
    task: 'Weber, Gerber, Schmiede, alle kommen zum Festessen! Wir brauchen einen großen ebenen Platz und etwas Gutes auf die Teller.',
    hints: [
      'Fleisch kommt vom Weidehof.',
      'Mach zuerst den Platz eben. Dann bring Fleisch, Mutscheln und ein wenig Salz.',
    ],
    done: 'Auf die Zünfte! Und auf dich. Setz dich zu uns.',
    leaves: 'Festtafel mit Zunftfahnen',
    size: [14, 10], fall: 20,
    needs: [
      { kind: 'flat', area: [[2, 2], [11, 7]], slack: 20 },
      { kind: 'goods', goods: { meat: 20, mutschel: 30, salt: 4 } },
    ],
  },
  {
    id: 'bell-pit', chapter: 5, title: 'Die Glockengrube', giver: 'Küsterin Eule', place: 'Neben der Kirche',
    task: 'Eine Glocke gießt man in der Erde, damit das heiße Metall sicher ist. Dafür brauche ich eine tiefe Grube, innen mit Lehm ausgekleidet.',
    hints: [
      'Die Grube ist nur unten wichtig, dort steht die Form.',
      'Grab tief und leg dann den Boden der Grube mit Lehm aus. Bring auch Kupfer und Holzkohle für das Feuer.',
    ],
    done: 'Still. Hörst du? Ihr erster Ton.',
    leaves: 'Glockengrube mit Gerüst',
    size: [11, 11], fall: 6,
    needs: [
      { kind: 'pit', area: [[4, 4], [6, 6]], depth: 200, cells: 9 },
      { kind: 'cover', area: [[4, 4], [6, 6]], material: 'clay' },
      { kind: 'goods', goods: { copper: 8, charcoal: 20 } },
    ],
  },
  {
    id: 'tanner-water', chapter: 5, title: 'Wasser für die Gerberin', giver: 'Landvermesserin Fuchs', place: 'Unterhalb der Stadt',
    task: 'Meine Schwester ist Gerberin. Sie braucht viel Wasser für das Leder, und das Becken soll weit weg von den Häusern liegen. Gerben riecht nämlich.',
    hints: [
      'Eine lange Rinne braucht auf der ganzen Länge Gefälle.',
      'Grab das Becken unten zuerst. Dann führst du die Rinne quer über die Wiese dorthin. Miss immer wieder nach, ob es bergab geht.',
    ],
    done: 'Puh, wie das riecht! Aber das Leder wird wunderbar.',
    leaves: 'Gerbbecken mit Stangen',
    size: [22, 16], fall: 10,
    needs: [
      { kind: 'pool', at: [18, 12], depth: 100, cells: 10 },
      { kind: 'flow', from: [1, 2], to: [15, 12], depth: 70 },
      { kind: 'goods', goods: { ashlar: 20 } },
    ],
  },
  {
    id: 'glass-garden', chapter: 5, title: 'Das Haus aus Glas', giver: 'Gärtnerin Biene', place: 'Auf der Südseite',
    task: 'Stell dir vor, Erdbeeren im Winter! In einem Haus aus Glas geht das. Aber Glas zerspringt, wenn es schief steht.',
    hints: [
      'Hier muss es noch genauer eben sein als sonst.',
      'Mach den Platz fast ganz glatt. Obenauf gehört Erde für die Beete.',
    ],
    done: 'Draußen Schnee, drinnen Erdbeeren. Nimm dir eine!',
    leaves: 'Gewächshaus',
    size: [12, 10], fall: 20,
    needs: [
      { kind: 'flat', area: [[2, 2], [9, 7]], slack: 8 },
      { kind: 'cover', area: [[2, 2], [9, 7]], material: 'soil' },
      { kind: 'goods', goods: { glass: 20, nails: 20 } },
    ],
  },
  {
    id: 'smoke-house', chapter: 5, title: 'Die Räucherkammer', giver: 'Herr Igel', place: 'Am steilen Hang',
    task: 'Geräuchertes hält sich den ganzen Winter. Die Kammer soll in den Hang hinein, damit der Rauch nach oben zieht.',
    hints: [
      'Am steilen Hang trägst du mehr ab, als du auffüllst.',
      'Grab eine Stufe in den Hang. Dann bring Ziegel für die Kammer, Holz zum Räuchern und Fleisch.',
    ],
    done: 'Mmh, wie das duftet. Im Winter teilen wir.',
    leaves: 'Räucherkammer mit Schornstein',
    size: [11, 11], fall: 55,
    needs: [
      { kind: 'flat', area: [[3, 3], [7, 7]], slack: 20 },
      { kind: 'goods', goods: { brick: 24, wood: 12, meat: 16 } },
    ],
  },
  {
    id: 'jester-hill', chapter: 5, title: 'Die Bühne auf dem Hügel', giver: 'Ente Emil', place: 'Auf der Spielwiese',
    task: 'Ich will Witze erzählen, und alle sollen mich sehen! Bau mir einen Hügel, so hoch wie zwei Hasen. Mit Ohren.',
    hints: [
      'Erde rutscht, wenn der Hügel zu steil wird.',
      'Mach ihn unten breit und schütte in der Mitte immer wieder nach. Ein paar Spielekisten brauche ich auch.',
    ],
    done: 'Meine Damen und Herren, Hasen und Dachse! Die Vorstellung beginnt.',
    leaves: 'Hügel mit kleiner Bühne',
    size: [15, 15], fall: 4,
    needs: [
      { kind: 'mound', area: [[4, 4], [10, 10]], height: 200, cells: 9 },
      { kind: 'goods', goods: { 'game-box': 4 } },
    ],
  },
];
