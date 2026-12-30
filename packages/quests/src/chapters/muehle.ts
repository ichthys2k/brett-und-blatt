// Erstes Kapitel (#2452): „Die Mühle an der Echaz“, Mathe Klasse 5/6 (Brüche und kleinstes gemeinsames Vielfaches).
// Niveau M ist das Kapitel selbst (`normal`), G (`leicht`) und E (`knifflig`) stehen unter `levels` und ersetzen nur Texte und
// Aufgaben. Auf jeder Stufe gleich: Das Wasser steht 1/2 m hoch und muss auf 3/4 m, mit zwei Schiebern (so zeigt es auch die Welt).
// Nachgerechnet in `tests/geschichten-stufen.test.ts`:
// M: 3/4 − 1/2 = 1/4; aus 1 m Brett 2 Schaufeln zu 3/8 m (Rest 1/4 m), also 4 Bretter für 8 Schaufeln; kgV(12, 18) = 36
//    (kleines Rad 3 Umdrehungen); 1/2 + 1/8 + 1/8 = 3/4; die Hälfte von 3/4 l sind 3/8 l.
// G: 3/4 m sind 3 Viertel; 2 Bretter für 4 Schaufeln; kgV(6, 8) = 24 (4 Umdrehungen); 4 + 1 + 1 = 6 Achtel; Hälfte von 1/2 l = 1/4 l.
// E: 1 1/4 m = 125 cm; aus 1 3/4 m Brett 4 Schaufeln (Rest 1/4 m), bei 10 Schaufeln 3 Bretter mit zusammen 1 1/2 m Rest;
//    kgV(18, 24) = 72 (4 + 3 = 7 Umdrehungen); 1/2 + 1/6 + 1/12 = 3/4; die Hälfte von 2 1/4 l sind 1 1/8 l.

import type { StoryChapter, StoryLine, StoryWhen } from '../story';

const f = (n: number, d: number): string => `\\(\\frac{${n}}{${d}}\\)`;
/** Gemischte Zahl, z. B. `g(1, 1, 4)` für eineinviertel. */
const g = (w: number, n: number, d: number): string => `\\(${w}\\frac{${n}}{${d}}\\)`;
const biber = (text: string, when?: StoryWhen): StoryLine => ({ speaker: 'Baumeister Biber', text, ...(when ? { when } : {}) });
const gans = (text: string, when?: StoryWhen): StoryLine => ({ speaker: 'Bäckerin Gans', text, ...(when ? { when } : {}) });
const du = (text: string): StoryLine => ({ speaker: 'Du', text });

const PADDLES: StoryWhen = { choice: 'weg', is: 'schaufeln' };
const GEARS: StoryWhen = { choice: 'weg', is: 'zahnraeder' };

/** Wie Bäckerin Gans beim späteren Besuch grüßt, je nach Wahl; nur die Menge Milch hängt an der Stufe. */
const besuch = (milch: string): StoryLine[] => [
  gans('Da bist du ja! Deine neuen Schaufeln klappern bis in die Backstube.', PADDLES),
  gans('Da bist du ja! Deine Zahnräder laufen ganz leise.', GEARS),
  gans(`Ich backe heute nur die halbe Menge. Im Rezept stehen ${milch} l Milch.`),
];
const FEAST = gans('Mehl! Dann kann ich backen. Heute feiern wir das Mühlenfest, und du bist eingeladen.');

/** Niveau G: kleinere Zahlen, Bilder in Stücken, Zahlenstrahl in Vierteln und Achteln. */
const LEICHT: NonNullable<StoryChapter['levels']>['leicht'] = {
  messen: {
    tasks: {
      marke: {
        prompt: `Der Strahl zeigt Viertelmeter: 4 Stücke sind 1 m. Wo liegt ${f(3, 4)} m? Setze den Marker dorthin.`,
        answer: '3',
        hint: 'Unten im Bruch steht, in wie viele Stücke der Meter geteilt ist. Oben steht, wie viele Stücke du nimmst.',
        tool: 'zahlenstrahl(einordnen; 0; 4; 1; 3)',
      },
      fehlt: {
        prompt: `${f(1, 2)} m sind 2 Viertel. Das Rad braucht 3 Viertel. Wie viele Meter fehlen? Antworte als Bruch.`,
        answer: '1/4',
        hint: 'Von 2 Stücken bis 3 Stücke: Wie viele Stücke sind das? Und wie groß ist jedes Stück vom Meter?',
        wrong: { '1': 'Es ist ein Stück, und zwar eines von vier. Schreib es als Bruch.', '3/4': 'So hoch soll das Wasser stehen. Gesucht ist nur, was noch fehlt.' },
      },
    },
  },
  bretter: {
    lines: [biber(`Wir brauchen 4 neue Schaufeln, jede ${f(3, 8)} m lang. Unsere Bretter sind 1 m lang, das sind ${f(8, 8)} m.`)],
    outro: [biber('Zwei Bretter, und die Reste heben wir für den Zaun auf. Die Schaufeln sitzen!')],
    tasks: {
      'je-brett': {
        prompt: 'Stell dir das Brett in 8 gleiche Stücke geteilt vor. Eine Schaufel braucht 3 Stücke. Wie viele ganze Schaufeln passen auf ein Brett?',
        answer: '2',
        hint: 'Zähl in 3er-Schritten: 3 Stücke, dann 6 Stücke. Passt danach noch eine ganze Schaufel auf das Brett?',
        wrong: { '3': 'Drei Schaufeln wären 9 Stücke. Das Brett hat nur 8.' },
      },
      rest: {
        prompt: 'Zwei Schaufeln brauchen 6 von 8 Stücken. Wie viel vom Brett bleibt übrig? Antworte als Bruch eines Meters.',
        answer: '1/4',
        hint: 'Wie viele Stücke sind übrig? Jedes Stück ist ein Achtelmeter.',
        wrong: { '2': 'Es sind 2 Stücke. Jedes ist ein Achtelmeter, schreib sie als Bruch.' },
      },
      bretter: {
        prompt: 'Aus einem Brett werden 2 Schaufeln. Wie viele Bretter brauchst du für alle 4 Schaufeln?',
        answer: '2',
        hint: 'Zähl in 2er-Schritten, bis du bei 4 Schaufeln bist. Wie viele Schritte sind das?',
      },
    },
  },
  zahnrad: {
    lines: [biber('Das kleine Rad hat 6 Zähne, das große 8. Ich male an beide einen Kreidestrich, dort wo sie sich gerade treffen.')],
    outro: [biber('Nach 24 Zähnen stehen die Striche wieder beisammen. Jetzt greifen die Räder sauber ineinander!')],
    tasks: {
      zaehne: {
        prompt: 'Der Strich am kleinen Rad kommt nach 6, 12, 18 … Zähnen wieder vorbei, der am großen nach 8, 16 … Zähnen. Nach wie vielen Zähnen treffen sie sich zum ersten Mal wieder?',
        answer: '24',
        hint: 'Schreib beide Reihen weiter, in 6er-Schritten und in 8er-Schritten. Welche Zahl steht zuerst in beiden?',
        wrong: { '48': '48 klappt auch, aber die Striche treffen sich schon früher.', '14': '14 kommt in keiner der beiden Reihen vor. Schreib die Reihen auf.' },
      },
      runden: {
        prompt: 'Die Striche treffen sich nach 24 Zähnen wieder. Wie oft hat sich das kleine Rad mit 6 Zähnen dann gedreht?',
        answer: '4',
        hint: 'Zähl in 6er-Schritten bis 24. Wie viele Schritte sind das?',
      },
    },
  },
  fest: {
    lines: [biber(`Jetzt das Wasser! Im Kanal stehen ${f(1, 2)} m, das sind ${f(4, 8)} m. Jeder offene Schieber bringt ${f(1, 8)} m dazu.`)],
    outro: [biber(`${f(6, 8)} m, das sind ${f(3, 4)} m! Hör nur, das Rad dreht sich.`), FEAST],
    tasks: {
      achtel: {
        prompt: `Es fehlt ${f(1, 4)} m, das sind 2 Achtel. Jeder Schieber bringt 1 Achtel. Wie viele Schieber musst du öffnen?`,
        answer: '2',
        hint: 'Ein Schieber bringt 1 Achtel. Wie viele davon brauchst du, bis es 2 Achtel sind?',
        wrong: { '1': 'Ein Schieber bringt 1 Achtel. Es fehlen aber 2.' },
      },
      hoehe: {
        prompt: 'Der Strahl zeigt Achtelmeter: 8 Stücke sind 1 m. 4 Stücke Wasser stehen schon im Kanal, jeder der beiden Schieber legt 1 Stück dazu. Wo steht das Wasser dann?',
        answer: '6',
        hint: 'Fang bei 4 an und geh für jeden Schieber ein Stück weiter.',
        wrong: { '5': 'Das ist der Stand mit nur einem Schieber.' },
        tool: 'zahlenstrahl(einordnen; 0; 8; 1; 6)',
      },
    },
  },
  besuch: {
    lines: besuch(f(1, 2)),
    outro: [gans(`${f(1, 4)} l, genau richtig. Die erste Mutschel gehört dir.`)],
    tasks: {
      haelfte: {
        prompt: `Wie viele Liter Milch sind die Hälfte von ${f(1, 2)} l?`,
        answer: '1/4',
        hint: 'Stell dir einen Liter in 4 gleiche Teile geteilt vor. Ein halber Liter sind 2 davon. Was ist die Hälfte?',
        wrong: { '1': 'Das ist das Doppelte. Die Hälfte ist weniger als vorher.' },
      },
    },
  },
};

/** Niveau E: ungleiche Nenner, gemischte Zahlen, eine Aufgabe in zwei Schritten und eine Begründung zum Auswählen. */
const KNIFFLIG: NonNullable<StoryChapter['levels']>['knifflig'] = {
  schieber: {
    lines: [biber(`Hier oben sind zwei Zuläufe mit Schiebern. Der linke hebt das Wasser um ${f(1, 6)} m, der rechte um ${f(1, 12)} m.`)],
  },
  messen: {
    tasks: {
      marke: {
        prompt: `Damit nichts überläuft, ist der Kanal ${g(1, 1, 4)} m tief. Der Strahl zeigt Zentimeter: 100 cm sind 1 m. Setze den Marker an den Kanalrand.`,
        answer: '125',
        hint: 'Ein ganzer Meter und noch ein Viertelmeter. Wie viele Zentimeter ist jedes davon?',
        tool: 'zahlenstrahl(einordnen; 0; 200; 25; 125; 5)',
      },
    },
  },
  bretter: {
    lines: [biber(`Wir brauchen 10 neue Schaufeln, jede ${f(3, 8)} m lang. Unsere Bretter sind ${g(1, 3, 4)} m lang.`)],
    outro: [biber(`Drei Bretter, und ${g(1, 1, 2)} m Holz heben wir für den Zaun auf. Die Schaufeln sitzen!`)],
    tasks: {
      'je-brett': {
        prompt: `Wie viele ganze Schaufeln zu ${f(3, 8)} m kannst du aus einem Brett von ${g(1, 3, 4)} m sägen?`,
        answer: '4',
        hint: 'Schreib die Länge des Bretts in Achteln. Wie oft passen 3 Achtel ganz hinein?',
      },
      rest: {
        prompt: 'Wie viel bleibt von einem solchen Brett übrig? Antworte als Bruch eines Meters.',
        answer: '1/4',
        hint: 'Rechne die Länge aller Schaufeln aus einem Brett zusammen und zieh sie von der Brettlänge ab, alles in Achteln.',
      },
      bretter: {
        prompt: 'Du nimmst so wenige Bretter wie möglich für alle 10 Schaufeln. Wie viele Meter Holz bleiben dann insgesamt übrig?',
        answer: '3/2',
        hint: 'Zwei Schritte: Wie viele Bretter brauchst du? Rechne dann alle Bretter zusammen minus alle Schaufeln zusammen.',
        wrong: {
          '3': 'So viele Bretter brauchst du. Gefragt ist aber, wie viel Holz dabei übrig bleibt.',
          '1/4': 'Das bleibt von einem voll genutzten Brett. Das letzte Brett wird nicht ganz gebraucht.',
        },
      },
    },
  },
  zahnrad: {
    lines: [biber('Das kleine Rad hat 18 Zähne, das große 24. Ich male an beide einen Kreidestrich, dort wo sie sich gerade treffen.')],
    outro: [biber('Nach 72 Zähnen stehen die Striche wieder beisammen. Jetzt greifen die Räder sauber ineinander!')],
    tasks: {
      zaehne: {
        prompt: 'Nach wie vielen Zähnen treffen sich die beiden Striche zum ersten Mal wieder?',
        answer: '72',
        hint: 'Schreib die Vielfachen von 18 und von 24 auf. Welche Zahl steht zuerst in beiden Reihen?',
        wrong: {
          '6': '6 teilt beide Zahlen. Gesucht ist eine Zahl, in die 18 und 24 beide hineinpassen.',
          '432': '432 klappt auch, aber die Striche treffen sich schon früher.',
        },
      },
      runden: {
        prompt: 'Die Striche treffen sich nach 72 Zähnen wieder. Wie viele Umdrehungen haben beide Räder bis dahin zusammen gemacht?',
        answer: '7',
        hint: 'Rechne für jedes Rad einzeln aus, wie oft seine Zähne in 72 passen. Zähl dann beides zusammen.',
        wrong: { '4': 'So oft dreht sich das kleine Rad. Das große dreht sich auch.', '3': 'So oft dreht sich das große Rad. Das kleine dreht sich auch.' },
      },
    },
  },
  fest: {
    lines: [biber(`Jetzt das Wasser! Im Kanal stehen ${f(1, 2)} m. Der linke Schieber bringt ${f(1, 6)} m dazu, der rechte ${f(1, 12)} m.`)],
    tasks: {
      achtel: {
        prompt: `Dem Rad fehlt ${f(1, 4)} m. Reicht es genau, wenn beide Schieber offen sind? Tippe auf die richtige Begründung.`,
        answer: 'genau',
        hint: 'Bring beide Zuläufe auf denselben Nenner, bevor du sie zusammenzählst.',
        wrong: {
          addiert: 'Beim Addieren werden die Nenner nicht zusammengezählt. Bring erst beide Brüche auf Zwölftel.',
          einer: `Vergleiche in Zwölfteln: ${f(1, 6)} sind 2 Zwölftel, ${f(1, 4)} sind 3 Zwölftel.`,
        },
        options: [
          { value: 'addiert', label: `Nein, denn ${f(1, 6)} + ${f(1, 12)} = ${f(2, 18)}, das ist zu wenig.` },
          { value: 'genau', label: `Ja, denn ${f(2, 12)} + ${f(1, 12)} = ${f(3, 12)}, und das ist ${f(1, 4)}.` },
          { value: 'einer', label: `Der linke reicht allein, denn ${f(1, 6)} ist größer als ${f(1, 4)}.` },
        ],
      },
      hoehe: {
        prompt: `Beide Schieber sind offen. Rechne ${f(1, 2)} + ${f(1, 6)} + ${f(1, 12)}. Wie hoch steht das Wasser in Metern?`,
        answer: '3/4',
        hint: 'Bring alle drei Brüche auf Zwölftel, dann kannst du die Zähler zusammenzählen.',
        wrong: { '3/20': 'Die Nenner werden nicht mitaddiert. Bring erst alle Brüche auf Zwölftel.', '2/3': 'Das ist der Stand nur mit dem linken Schieber.' },
      },
    },
  },
  besuch: {
    lines: besuch(g(2, 1, 4)),
    outro: [gans(`${g(1, 1, 8)} l, genau richtig. Die erste Mutschel gehört dir.`)],
    tasks: {
      haelfte: {
        prompt: `Wie viele Liter Milch sind die Hälfte von ${g(2, 1, 4)} l? Antworte als gemischte Zahl oder als Bruch.`,
        answer: '9/8',
        hint: 'Halbiere zuerst die 2 ganzen Liter, dann das Viertel, und zähl beides zusammen.',
        wrong: { '9/2': 'Das ist das Doppelte. Die Hälfte ist weniger als vorher.', '5/4': 'Halbiere auch das Viertel, nicht nur die ganzen Liter.' },
      },
    },
  },
};

export const MILL_CHAPTER: StoryChapter = {
  id: 'muehle',
  title: 'Die Mühle an der Echaz',
  text: 'Das Mühlrad steht still! Ohne Mehl gibt es keine Mutscheln zum Fest. Hilfst du Baumeister Biber?',
  giver: 'Baumeister Biber',
  learning: 'Mathe 5/6: Brüche vergleichen, ergänzen und addieren, gemeinsame Vielfache',
  stamp: 'Mühlenstempel',
  levels: { leicht: LEICHT, knifflig: KNIFFLIG },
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
          prompt: 'Die Striche treffen sich nach 36 Zähnen wieder. Wie oft hat sich das kleine Rad mit 12 Zähnen dann gedreht?',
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
        FEAST,
      ],
    },
    {
      id: 'besuch',
      kind: 'revisit',
      title: 'Bäckerin Gans besuchen',
      after: ['fest'],
      daysAfter: 7,
      waiting: 'Bäckerin Gans hat später noch eine Frage an dich. Schau nach einer Woche wieder vorbei.',
      lines: besuch(f(3, 4)),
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
