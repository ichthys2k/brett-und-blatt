import type { Job } from '../types';

export const CHAPTER_6: readonly Job[] = [
  {
    id: 'school-yard', chapter: 6, title: 'Der Schulhof', giver: 'Eule Paula', place: 'Vor der neuen Schule',
    task: 'Lernen macht müde Beine. In der Pause sollen alle rennen können, ohne zu stolpern. Ich wünsche mir einen großen Hof mit Sand.',
    hints: [
      'Der Hof ist groß. Fang an der höchsten Ecke an.',
      'Trag die hohe Seite ab und füll die niedrige auf. Wenn alles eben ist, kommt Flusssand darüber.',
    ],
    done: 'Die Glocke läutet. Pause! Wer fängt mich?',
    leaves: 'Schulhof mit Klettergerüst',
    size: [14, 13], fall: 16,
    needs: [
      { kind: 'flat', area: [[2, 2], [11, 10]], slack: 20 },
      { kind: 'cover', area: [[2, 2], [11, 10]], material: 'river-sand' },
      { kind: 'goods', goods: { book: 10 } },
    ],
  },
  {
    id: 'clear-water', chapter: 6, title: 'Klares Wasser', giver: 'Biberin Berta', place: 'Am Hang über der Papiermühle',
    task: 'Aus trübem Wasser wird graues Papier. Zwei Becken hintereinander helfen: Im ersten sinkt der Schlamm zu Boden, ins zweite läuft nur das Klare.',
    hints: [
      'Das zweite Becken liegt tiefer als das erste.',
      'Grab beide Becken und verbinde sie mit einer Rinne. Sie fängt am oberen Becken an und endet am unteren.',
    ],
    done: 'Oben trüb, unten klar. Das Papier wird weiß wie Schnee.',
    leaves: 'zwei Klärbecken',
    size: [11, 22], fall: 16,
    needs: [
      { kind: 'pool', at: [5, 4], depth: 60, cells: 8 },
      { kind: 'pool', at: [5, 17], depth: 80, cells: 8 },
      { kind: 'flow', from: [5, 7], to: [5, 14], depth: 50 },
      { kind: 'goods', goods: { board: 12 } },
    ],
  },
  {
    id: 'reading-garden', chapter: 6, title: 'Der Lesegarten', giver: 'Eule Paula', place: 'Am stillen Stadtrand',
    task: 'Lesen kann man überall. Am schönsten aber unter Bäumen! Ich möchte einen Garten, in dem es nur raschelt: Blätter oder Seiten.',
    hints: [
      'Der ebene Platz ist für die Bänke. Die Bäume kommen drum herum.',
      'Mach die Mitte eben und pflanz Buchen an den Rand. Dann bring Bücher und Bretter.',
    ],
    done: 'Psst. Hörst du? Blätter und Seiten.',
    leaves: 'Lesegarten mit Bücherschrank',
    size: [17, 15], fall: 12,
    needs: [
      { kind: 'flat', area: [[6, 5], [10, 9]], slack: 15 },
      { kind: 'trees', area: [[1, 1], [15, 13]], count: 16, species: 'beech' },
      { kind: 'goods', goods: { book: 12, board: 16 } },
    ],
  },
  {
    id: 'news-hill', chapter: 6, title: 'Neues für die Leute am Hang', giver: 'Briefträger Hase', place: 'Zwischen Unterstadt und Oberstadt',
    task: 'Unten weiß jeder, was es Neues gibt. Nur die Leute oben am Hang erfahren nichts. Bring mir Flugblätter und bau mir einen Weg, auf dem ich nicht außer Atem komme.',
    hints: [
      'Der Weg darf Umwege machen.',
      'Such dir eine lange, schräge Linie über den Hang. Bring die Flugblätter mit, dann gehe ich gleich los.',
    ],
    done: 'Hört, hört! Oben wissen es jetzt auch alle.',
    leaves: 'Weg mit Anschlagtafel',
    size: [22, 14], fall: 44,
    needs: [
      { kind: 'way', from: [1, 12], to: [20, 1], step: 20 },
      { kind: 'goods', goods: { leaflet: 30 } },
    ],
  },
  {
    id: 'sun-dial', chapter: 6, title: 'Die große Sonnenuhr', giver: 'Professorin Uhu', place: 'Auf dem sonnigsten Platz',
    task: 'Eine Uhr ohne Zahnräder! Nur ein Stab und sein Schatten. Der Boden muss hell und ganz genau eben sein, sonst geht die Uhr falsch.',
    hints: [
      'Heller Stein macht den Schatten gut sichtbar.',
      'Mach den Platz so eben, wie du kannst. Dann bedeck ihn mit einer dünnen Lage Kalkstein.',
    ],
    done: 'Der Schatten zeigt es an: Zeit für eine Pause.',
    leaves: 'begehbare Sonnenuhr',
    size: [11, 11], fall: 14,
    needs: [
      { kind: 'flat', area: [[2, 2], [8, 8]], slack: 10 },
      { kind: 'cover', area: [[2, 2], [8, 8]], material: 'limestone' },
      { kind: 'goods', goods: { ashlar: 12, copper: 6 } },
    ],
  },
];
