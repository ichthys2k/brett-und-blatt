// Erstes Kapitel (#2452): „Die Mühle an der Echaz“, Mathe Klasse 5/6, Niveau M (Brüche und kleinstes gemeinsames Vielfaches).
// Nachgerechnet: 3/4 − 1/2 = 1/4; aus 1 m Brett 2 Schaufeln zu 3/8 m (Rest 1/4 m), also 4 Bretter für 8 Schaufeln;
// kgV(12, 18) = 36 (kleines Rad 3 Umdrehungen); 1/2 + 1/8 + 1/8 = 3/4; die Hälfte von 3/4 l sind 3/8 l.

import type { StoryChapter, StoryLine, StoryWhen } from '../story';

const f = (n: number, d: number): string => `\\(\\frac{${n}}{${d}}\\)`;
const biber = (text: string, when?: StoryWhen): StoryLine => ({ speaker: 'Baumeister Biber', text, ...(when ? { when } : {}) });
const gans = (text: string, when?: StoryWhen): StoryLine => ({ speaker: 'Bäckerin Gans', text, ...(when ? { when } : {}) });
const du = (text: string): StoryLine => ({ speaker: 'Du', text });

const PADDLES: StoryWhen = { choice: 'weg', is: 'schaufeln' };
const GEARS: StoryWhen = { choice: 'weg', is: 'zahnraeder' };

export const MILL_CHAPTER: StoryChapter = {
  id: 'muehle',
  title: 'Die Mühle an der Echaz',
  text: 'Das Mühlrad steht still, und ohne Mehl gibt es keine Mutscheln zum Fest. Hilf Baumeister Biber.',
  giver: 'Baumeister Biber',
  learning: 'Mathe 5/6: Brüche vergleichen, ergänzen und addieren, gemeinsame Vielfache',
  stamp: 'Mühlenstempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Mit Baumeister Biber reden',
      world: 'muehle:biber',
      lines: [
        biber('Gut, dass du kommst! Unser Mühlrad an der Echaz steht still.'),
        biber('Ohne Rad kein Mehl, und ohne Mehl keine Mutscheln für das Fest.'),
        biber('Schau dich mit mir um: das Rad, den Pegel und den Schieber.'),
      ],
    },
    {
      id: 'rad',
      kind: 'explore',
      title: 'Das Mühlrad ansehen',
      after: ['auftrag'],
      world: 'muehle:rad',
      lines: [biber(`Das Rad ist heil. Es dreht sich aber erst, wenn das Wasser im Kanal ${f(3, 4)} m hoch steht.`), biber('Ein paar Schaufeln sind morsch, und innen sitzen zwei alte Zahnräder.')],
    },
    {
      id: 'pegel',
      kind: 'explore',
      title: 'Den Pegel ablesen',
      after: ['auftrag'],
      world: 'muehle:pegel',
      lines: [du(`Am Pegel lese ich ab: Das Wasser steht ${f(1, 2)} m hoch.`), biber('Das ist zu wenig für das Rad.')],
    },
    {
      id: 'schieber',
      kind: 'explore',
      title: 'Den Schieber ansehen',
      after: ['auftrag'],
      world: 'muehle:schieber',
      lines: [biber(`Hier oben sind zwei Zuläufe mit Schiebern. Jeder hebt das Wasser um ${f(1, 8)} m.`)],
    },
    {
      id: 'messen',
      kind: 'task',
      title: 'Ausrechnen, was fehlt',
      after: ['rad', 'pegel', 'schieber'],
      lines: [biber(`Wir haben ${f(1, 2)} m, das Rad braucht ${f(3, 4)} m. Zeig mir am Zahlenstrahl, was das bedeutet.`)],
      tasks: [
        {
          id: 'marke',
          prompt: `Der Strahl zeigt Zentimeter: 100 cm sind 1 m. Wo liegt ${f(3, 4)} m? Setze den Marker dorthin.`,
          answer: '75',
          hint: 'Teile den Meter in vier gleiche Teile. Wie viele Zentimeter ist ein Teil, und wie viele Teile brauchst du?',
          tool: 'zahlenstrahl(einordnen; 0; 100; 25; 75; 5)',
        },
        {
          id: 'fehlt',
          prompt: `Jetzt stehen ${f(1, 2)} m im Kanal. Wie viele Meter fehlen bis ${f(3, 4)} m? Antworte als Bruch.`,
          answer: '1/4',
          hint: `Mach aus ${f(1, 2)} zuerst Viertel. Wie weit ist es dann bis ${f(3, 4)}?`,
          wrong: { '25': 'Das sind die Zentimeter. Gesucht ist der Teil eines Meters als Bruch.' },
        },
      ],
      outro: [biber(`Genau, ${f(1, 4)} m fehlt. Die Schieber schaffen das, aber zuerst muss das Rad wieder in Ordnung.`)],
    },
    {
      id: 'plan',
      kind: 'talk',
      title: 'Einen Plan machen',
      after: ['messen'],
      lines: [biber('Womit fangen wir an? Du entscheidest.')],
      choice: {
        id: 'weg',
        question: 'Was reparieren wir?',
        options: [
          { value: 'schaufeln', label: 'Die Schaufeln am Rad', reply: 'Schaufeln also. Dann hole ich die Säge.' },
          { value: 'zahnraeder', label: 'Die Zahnräder innen', reply: 'Die Zahnräder also. Dann hole ich die Kreide.' },
        ],
      },
    },
    {
      id: 'bretter',
      kind: 'task',
      title: 'Neue Schaufeln sägen',
      after: ['plan'],
      when: PADDLES,
      lines: [biber(`Wir brauchen 8 neue Schaufeln, jede ${f(3, 8)} m lang. Unsere Bretter sind 1 m lang.`)],
      tasks: [
        {
          id: 'je-brett',
          prompt: `Wie viele ganze Schaufeln zu ${f(3, 8)} m kannst du aus einem Brett von 1 m sägen?`,
          answer: '2',
          hint: `Ein Meter sind ${f(8, 8)} m. Wie oft passen ${f(3, 8)} m hinein, ganz und ohne Stückeln?`,
        },
        {
          id: 'rest',
          prompt: 'Wie viel bleibt dann von einem Brett übrig? Antworte als Bruch eines Meters.',
          answer: '1/4',
          hint: `Zwei Schaufeln sind zusammen ${f(3, 8)} + ${f(3, 8)}. Was fehlt bis ${f(8, 8)}?`,
        },
        {
          id: 'bretter',
          prompt: 'Wie viele Bretter brauchst du für alle 8 Schaufeln?',
          answer: '4',
          hint: 'Aus jedem Brett bekommst du gleich viele Schaufeln. Wie oft brauchst du das für 8 Stück?',
          wrong: { '3': 'Zusammen sind die Schaufeln zwar 3 m lang. Aber die Reste lassen sich nicht zu einer Schaufel zusammenkleben.' },
        },
      ],
      outro: [biber('Vier Bretter, und die Reste heben wir für den Zaun auf. Die Schaufeln sitzen!')],
    },
    {
      id: 'zahnrad',
      kind: 'task',
      title: 'Die Zahnräder einstellen',
      after: ['plan'],
      when: GEARS,
      lines: [biber('Das kleine Rad hat 12 Zähne, das große 18. Ich male an beide einen Kreidestrich, dort wo sie sich gerade treffen.')],
      tasks: [
        {
          id: 'zaehne',
          prompt: 'Nach wie vielen Zähnen treffen sich die beiden Striche zum ersten Mal wieder?',
          answer: '36',
          hint: 'Schreib die Vielfachen von 12 und von 18 auf. Welche Zahl steht zuerst in beiden Reihen?',
          wrong: {
            '6': '6 teilt beide Zahlen. Gesucht ist eine Zahl, in die 12 und 18 beide hineinpassen.',
            '216': '216 klappt auch, aber die Striche treffen sich schon früher.',
          },
        },
        {
          id: 'runden',
          prompt: 'Wie oft hat sich das kleine Rad mit 12 Zähnen dann gedreht?',
          answer: '3',
          hint: 'Wie oft passen 12 Zähne in die 36 Zähne?',
        },
      ],
      outro: [biber('Nach 36 Zähnen stehen die Striche wieder beisammen. Jetzt greifen die Räder sauber ineinander!')],
    },
    {
      id: 'fest',
      kind: 'finale',
      title: 'Die Schieber stellen',
      afterAny: ['bretter', 'zahnrad'],
      lines: [biber(`Jetzt das Wasser! Im Kanal stehen ${f(1, 2)} m, jeder offene Schieber bringt ${f(1, 8)} m dazu.`)],
      tasks: [
        {
          id: 'achtel',
          prompt: `Es fehlt ${f(1, 4)} m. Wie viele Schieber musst du öffnen?`,
          answer: '2',
          hint: `Wie viele Achtel sind ${f(1, 4)}?`,
          wrong: { '1': `Ein Schieber bringt ${f(1, 8)} m. Das ist erst die Hälfte von dem, was fehlt.` },
        },
        {
          id: 'hoehe',
          prompt: `Beide Schieber sind offen. Rechne ${f(1, 2)} + ${f(1, 8)} + ${f(1, 8)}. Wie hoch steht das Wasser in Metern?`,
          answer: '3/4',
          hint: `Mach zuerst alle Brüche zu Achteln: ${f(1, 2)} sind wie viele Achtel?`,
          wrong: { '3/18': 'Die Nenner werden nicht mitaddiert. Bring erst alle Brüche auf Achtel.', '5/8': 'Das ist der Stand mit nur einem Schieber.' },
        },
      ],
      outro: [
        biber(`${f(3, 4)} m! Hör nur, das Rad dreht sich.`),
        gans('Mehl! Dann kann ich backen. Heute feiern wir das Mühlenfest, und du bist eingeladen.'),
      ],
    },
    {
      id: 'besuch',
      kind: 'revisit',
      title: 'Bäckerin Gans besuchen',
      after: ['fest'],
      daysAfter: 7,
      waiting: 'Bäckerin Gans hat später noch eine Frage an dich. Schau nach einer Woche wieder vorbei.',
      lines: [
        gans('Da bist du ja! Deine neuen Schaufeln klappern bis in die Backstube.', PADDLES),
        gans('Da bist du ja! Deine Zahnräder laufen ganz leise.', GEARS),
        gans(`Ich backe heute nur die halbe Menge. Im Rezept stehen ${f(3, 4)} l Milch.`),
      ],
      tasks: [
        {
          id: 'haelfte',
          prompt: `Wie viele Liter Milch sind die Hälfte von ${f(3, 4)} l?`,
          answer: '3/8',
          hint: 'Stell dir die drei Viertel in Achteln vor. Wie viele Achtel sind es, und was ist die Hälfte davon?',
          wrong: { '3/2': 'Das ist das Doppelte. Die Hälfte ist weniger als vorher.', '1/4': 'Fast. Halbiere alle drei Viertel, nicht nur zwei davon.' },
        },
      ],
      outro: [gans(`${f(3, 8)} l, genau richtig. Die erste Mutschel gehört dir.`)],
    },
  ],
};

/** Alle mitgelieferten Geschichten. */
export const STORY_CHAPTERS: readonly StoryChapter[] = [MILL_CHAPTER];
