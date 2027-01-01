// Geschichte (#2452, #2494): „Die Körperwerkstatt“, Mathe Klasse 6, Niveau M (Würfel und Quader, Netze, Schrägbild, Prisma,
// Pyramide, Zylinder, Würfel zählen). Alle Texte und Zahlen sind selbst erdacht. Üben lässt sich dasselbe in der
// Faltwerkstatt (`#/faltwerkstatt`). Nur im Quest-Buch, ohne Orte in der Welt.

import type { StoryChapter, StoryLine, StoryTask, StoryWhen } from '../story';

const say =
  (speaker: string) =>
  (text: string, when?: StoryWhen): StoryLine => ({ speaker, text, ...(when ? { when } : {}) });
const biber = say('Baumeister Biber');
const emmi = say('Emmi Eichhorn');
const du = say('Du');

const TENT: StoryWhen = { choice: 'bau', is: 'zelt' };
const ROOF: StoryWhen = { choice: 'bau', is: 'dach' };

/** Eine Aufgabe mit getippter Zahl. */
const num = (id: string, prompt: string, answer: string, hint: string, wrong?: Record<string, string>): StoryTask => ({ id, prompt, answer, hint, ...(wrong ? { wrong } : {}) });
/** Eine Aufgabe mit Auswahl: `[Kennung, Text]` je Antwort. */
const pick = (id: string, prompt: string, answer: string, options: readonly (readonly [string, string])[], hint: string): StoryTask => ({
  id,
  prompt,
  answer,
  options: options.map(([value, label]) => ({ value, label })),
  hint,
});

export const SOLIDS_CHAPTER: StoryChapter = {
  id: 'koerper',
  title: 'Die Körperwerkstatt',
  text: 'Baumeister Biber baut für das Winterfest Schachteln, Zelte und Dächer. Hilf mit Netzen, Skizzen und Zählen.',
  giver: 'Baumeister Biber',
  learning: 'Mathe 6: Würfel und Quader, Netze, Schrägbild, Prisma, Pyramide, Zylinder',
  stamp: 'Werkstattstempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Mit Baumeister Biber reden',
      lines: [
        biber('Gut, dass du da bist! Fürs Winterfest brauche ich Schachteln, ein Zelt oder ein Dach und eine Menge Holzwürfel.'),
        biber('Bevor ich säge, muss ich genau wissen, was ich brauche. Rechnest du mit?'),
      ],
    },
    {
      id: 'schachtel',
      kind: 'task',
      title: 'Die Würfelschachtel',
      after: ['auftrag'],
      lines: [biber('Zuerst eine Schachtel in Form eines Würfels. Ich schneide sie aus einem Stück Pappe.')],
      tasks: [
        num('flaechen', 'Aus wie vielen Quadraten besteht das Netz eines Würfels?', '6', 'Denk an einen Spielwürfel: Wie viele Seiten kann er würfeln?', { '4': 'Vier Quadrate bilden nur den Ring. Oben und unten fehlen noch.' }),
        num('kanten', 'Ich klebe an jede Kante des Würfels ein Band. Wie viele Kanten hat er?', '12', 'Zähle unten, oben und die Kanten dazwischen.', { '8': 'Acht sind die Ecken. Gefragt sind die Kanten.', '24': 'Jede Kante gehört zu zwei Flächen. Zähle sie nur einmal.' }),
        num('band', 'Jede Kante ist 5 cm lang. Wie viele Zentimeter Band brauche ich für alle Kanten?', '60', 'Rechne Anzahl der Kanten mal 5 cm.'),
      ],
    },
    {
      id: 'skizze',
      kind: 'task',
      title: 'Die Skizze',
      after: ['schachtel'],
      lines: [emmi('Ich zeichne die große Kiste im Schrägbild. Sie ist 6 cm breit, 3 cm hoch und 4 cm tief.')],
      tasks: [
        num('tief', 'Im Schrägbild zeichnet man Kanten nach hinten schräg und nur halb so lang. Wie viele Zentimeter zeichne ich für die Tiefe von 4 cm?', '2', 'Nimm die Hälfte von 4 cm.', { '4': 'Nach hinten wird verkürzt: nur die Hälfte.' }),
        pick(
          'verdeckt',
          'Wie zeichne ich eine Kante, die man nicht sieht?',
          'gestrichelt',
          [
            ['gar', 'gar nicht'],
            ['gestrichelt', 'gestrichelt'],
            ['dick', 'besonders dick'],
          ],
          'Man soll sie erkennen können, aber merken, dass sie hinten liegt.',
        ),
      ],
      outro: [biber('Sehr schön. Jetzt zum größten Stück. Was bauen wir: ein Zelt oder ein Turmdach?')],
    },
    {
      id: 'wahl',
      kind: 'talk',
      title: 'Zelt oder Dach wählen',
      after: ['skizze'],
      lines: [biber('Das Zelt hat vorne und hinten ein Dreieck. Das Dach läuft oben in einer Spitze zusammen.')],
      choice: {
        id: 'bau',
        question: 'Was bauen wir?',
        options: [
          { value: 'zelt', label: 'Das Zelt', reply: 'Gut, dann wird es ein Dreiecksprisma.' },
          { value: 'dach', label: 'Das Turmdach', reply: 'Gut, dann wird es eine Pyramide.' },
        ],
      },
    },
    {
      id: 'zelt',
      kind: 'task',
      title: 'Das Zelt',
      after: ['wahl'],
      when: TENT,
      lines: [biber('Das Zelt ist ein Prisma mit einem Dreieck als Grundfläche.')],
      tasks: [
        num('flaechen', 'Wie viele Flächen hat ein Dreiecksprisma?', '5', 'Zwei Dreiecke und die Rechtecke dazwischen.'),
        num('stangen', 'Für jede Kante brauche ich eine Stange. Wie viele Stangen sind das?', '9', 'Drei Kanten vorne, drei hinten und die dazwischen.'),
      ],
    },
    {
      id: 'dach',
      kind: 'task',
      title: 'Das Turmdach',
      after: ['wahl'],
      when: ROOF,
      lines: [biber('Das Dach ist eine Pyramide mit einem Sechseck als Grundfläche.')],
      tasks: [
        num('flaechen', 'Wie viele Dreiecke hat der Mantel dieser Sechseckspyramide?', '6', 'Auf jeder Seite des Sechsecks steht ein Dreieck.', { '7': 'Sieben sind alle Flächen. Die Grundfläche gehört nicht zum Mantel.' }),
        num('balken', 'Für jede Kante brauche ich einen Balken. Wie viele Balken sind das?', '12', 'Sechs Kanten unten und sechs hinauf zur Spitze.'),
      ],
    },
    {
      id: 'dosen',
      kind: 'task',
      title: 'Die Laternendosen',
      afterAny: ['zelt', 'dach'],
      lines: [emmi('Für die Laternen nehmen wir runde Dosen. Sie sind Zylinder.')],
      tasks: [
        pick(
          'netz',
          'Aus welchen Teilen besteht das Netz eines Zylinders?',
          'kreise',
          [
            ['kreise', 'zwei Kreise und ein Rechteck'],
            ['kreis', 'ein Kreis und ein Dreieck'],
            ['quadrate', 'zwei Quadrate und ein Kreis'],
          ],
          'Stell dir vor, du schneidest das Etikett einer Dose auf und legst es flach hin.',
        ),
        pick(
          'oben',
          'Die Dose steht auf dem Tisch. Welche Form siehst du genau von oben?',
          'kreis',
          [
            ['rechteck', 'ein Rechteck'],
            ['kreis', 'einen Kreis'],
            ['dreieck', 'ein Dreieck'],
          ],
          'Von oben siehst du nur den Deckel.',
        ),
      ],
    },
    {
      id: 'wuerfel',
      kind: 'task',
      title: 'Die Holzwürfel stapeln',
      after: ['dosen'],
      lines: [biber('Die Holzwürfel kommen in eine Kiste. Unten passen 3 Reihen mit je 4 Würfeln hinein, und ich staple 2 Schichten.')],
      tasks: [
        num('alle', 'Wie viele Würfel passen in die ganze Kiste?', '24', 'Rechne erst eine Schicht aus und nimm sie dann zweimal.', { '12': 'Das ist eine Schicht. Es sind zwei.' }),
        num('fehlen', 'Bisher liegen 17 Würfel darin. Wie viele fehlen noch?', '7', 'Rechne 24 minus 17.'),
      ],
    },
    {
      id: 'finale',
      kind: 'finale',
      title: 'Alles ist fertig',
      after: ['wuerfel'],
      lines: [
        biber('Das Zelt steht, und keine Stange ist übrig!', TENT),
        biber('Das Dach sitzt, und kein Balken ist übrig!', ROOF),
        emmi('Und die Laternen leuchten in ihren Dosen. Danke dir!'),
        du('Netze und Skizzen helfen wirklich, bevor man sägt.'),
        biber('Eine letzte Schachtel will ich noch zuschneiden, für die Lebkuchen. Sie ist ein Quader.'),
      ],
      tasks: [num('quader', 'Aus wie vielen Rechtecken besteht das Netz eines Quaders?', '6', 'Ein Quader hat so viele Flächen wie ein Würfel.')],
    },
    {
      id: 'besuch',
      kind: 'revisit',
      title: 'Bei Biber vorbeischauen',
      after: ['finale'],
      daysAfter: 7,
      waiting: 'Baumeister Biber räumt noch auf. Schau später wieder vorbei.',
      lines: [biber('Schön, dich zu sehen! Eine Frage habe ich noch.')],
      tasks: [num('ecken', 'Ein Quader ist auch ein Prisma. Wie viele Ecken hat er?', '8', 'Vier Ecken unten und vier oben.')],
      outro: [biber('Genau. Du darfst jederzeit in meiner Werkstatt mitbauen.')],
    },
  ],
};
