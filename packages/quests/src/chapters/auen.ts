// Viertes Kapitel (#2452): „Die Echaz-Auen“, Biologie Klasse 5/6, Niveau M (Beobachtung und Vermutung, Zähltabelle lesen,
// Entwicklung der Lurche, Ansprüche je Stadium, Nahrungskette, fairer Vergleich, Schutzmaßnahme).
// Fachlich vereinfacht, Quellen: Lernpakete content/biologie/kl5 (Amphibien, Jahreszeiten) und kl6 (Lebensraum), NABU-
// Artenporträt Grasfrosch, DGHT-Faltblatt „Lurch des Jahres 2018“ (ein Laichballen je Weibchen und Jahr mit etwa 700 bis
// 3000 Eiern, Jungfrösche verlassen das Wasser Ende Mai bis Anfang Juli, erster Laich mit zwei bis drei Jahren).
// Die Zahlen der Tabellen sind für die Geschichte erfunden. Niemand fängt Frösche oder nimmt Laich mit (geschützt).

import type { StoryChapter, StoryLine, StoryTask, StoryWhen } from '../story';

const say =
  (speaker: string) =>
  (text: string, when?: StoryWhen): StoryLine => ({ speaker, text, ...(when ? { when } : {}) });
const igel = say('Herr Igel');
const emmi = say('Emmi Eichhorn');
const biber = say('Baumeister Biber');
const du = say('Du');

const WATER: StoryWhen = { choice: 'blick', is: 'wasser' };
const MEADOW: StoryWhen = { choice: 'blick', is: 'wiese' };

/** Eine Aufgabe mit Auswahl: `[Kennung, Text]` je Antwort. */
const pick = (id: string, prompt: string, answer: string, options: readonly (readonly [string, string])[], hint: string, wrong?: Record<string, string>): StoryTask => ({
  id,
  prompt,
  answer,
  options: options.map(([value, label]) => ({ value, label })),
  hint,
  ...(wrong ? { wrong } : {}),
});

/** Eine Aufgabe zum Tippen (eine Zahl). */
const count = (id: string, prompt: string, answer: string, hint: string, wrong?: Record<string, string>): StoryTask => ({ id, prompt, answer, hint, ...(wrong ? { wrong } : {}) });

export const MEADOW_CHAPTER: StoryChapter = {
  id: 'auen',
  title: 'Die Echaz-Auen',
  text: 'Hörst du das? In den Echaz-Auen quaken immer weniger Frösche. Herr Igel hat mitgezählt. Schau genau hin und finde heraus, was ihnen fehlt!',
  giver: 'Herr Igel',
  learning: 'Biologie 5/6: beobachten und vermuten, Tabellen lesen, Entwicklung der Frösche, Nahrungskette, fair vergleichen',
  stamp: 'Auenstempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Mit Herrn Igel reden',
      world: 'auen:igel',
      lines: [
        igel('Schön, dass du da bist! Früher hat es hier im Frühling überall geknurrt. So klingen Grasfrösche.'),
        igel('In diesem Jahr ist es am Wiesentümpel auffallend still. Jetzt ist Anfang Juni.'),
        igel('Ich zähle jedes Jahr im März die Laichballen. Komm, wir sehen in mein Heft.'),
      ],
    },
    {
      id: 'zaehlung',
      kind: 'task',
      title: 'Das Zählheft lesen',
      after: ['auftrag'],
      lines: [igel('Ein Laichballen ist ein Klumpen mit sehr vielen Froscheiern. Jedes Weibchen legt einen im Jahr.')],
      table: {
        caption: 'Laichballen im März',
        head: ['Jahr', 'Wiesentümpel', 'Schilfbucht'],
        rows: [
          ['2024', '12', '7'],
          ['2025', '9', '8'],
          ['2026', '4', '7'],
        ],
        bars: true,
      },
      tasks: [
        count('weniger', 'Um wie viele Laichballen ist die Zahl im Wiesentümpel von 2024 bis 2026 gesunken?', '8', 'Gesucht ist der Unterschied zwischen 2024 und 2026 in der Spalte „Wiesentümpel“.', {
          '4': '4 ist der Stand von 2026. Gefragt ist, wie viele es weniger sind als 2024.',
          '16': 'Hier ist nicht die Summe gefragt, sondern der Unterschied.',
        }),
        pick(
          'vergleich',
          'Welcher Satz passt zur Tabelle?',
          'tuempel',
          [
            ['beide', 'In beiden Gewässern werden es immer weniger.'],
            ['tuempel', 'Im Wiesentümpel werden es weniger, in der Schilfbucht bleibt es ungefähr gleich.'],
            ['bucht', 'Die Frösche sind aus der Schilfbucht in den Tümpel gezogen.'],
          ],
          'Lies jede Spalte einzeln von oben nach unten.',
        ),
        count('weibchen', 'Wie viele Weibchen haben 2026 ungefähr im Wiesentümpel abgelaicht?', '4', 'Lies Herrn Igels Satz oben: Wie viele Laichballen legt ein Weibchen im Jahr?', {
          '12': '12 Laichballen waren es 2024. Schau in die Zeile 2026.',
        }),
      ],
      outro: [igel('Also fehlt etwas am Tümpel, nicht in den ganzen Auen. Sieh ihn dir an.')],
    },
    {
      id: 'ufer',
      kind: 'task',
      title: 'Am Wiesentümpel umsehen',
      after: ['zaehlung'],
      lines: [
        du('Dichte Weidenbüsche stehen rund um den Tümpel. Mittags liegt das Wasser fast ganz im Schatten.'),
        du('Die Wiese daneben ist bis ans Ufer kurz gemäht.'),
        emmi('Ich wette, der Reiher hat alle Frösche gefressen!'),
      ],
      tasks: [
        pick(
          'beobachtung',
          'Welcher Satz ist eine Beobachtung, also etwas, das du wirklich siehst?',
          'schatten',
          [
            ['reiher', 'Der Reiher hat die Frösche gefressen.'],
            ['schatten', 'Mittags liegt das Wasser im Schatten.'],
            ['kalt', 'Den Fröschen ist der Tümpel zu kalt.'],
          ],
          'Was kann man mit den Augen prüfen, ohne etwas dazuzudenken?',
          { reiher: 'Niemand hat den Reiher dabei gesehen. Das ist Emmis Vermutung.', kalt: 'Ob es den Fröschen zu kalt ist, sieht man nicht. Das müsste man erst untersuchen.' },
        ),
        pick(
          'offen',
          'Was weißt du nach dem Zählen und Umsehen noch nicht?',
          'warum',
          [
            ['wie', 'wie viele Laichballen 2026 im Tümpel lagen'],
            ['wo', 'dass Weiden am Tümpel stehen'],
            ['warum', 'warum es weniger Laichballen sind'],
          ],
          'Gezählt und gesehen hast du schon einiges. Was davon ist noch nicht erklärt?',
        ),
      ],
      outro: [emmi('Na gut. Erst einmal weiß ich nur, was ich sehe.')],
    },
    {
      id: 'kreislauf',
      kind: 'task',
      title: 'Vom Ei zum Frosch',
      after: ['ufer'],
      lines: [
        igel('Um zu verstehen, was fehlt, musst du wissen, wie ein Frosch groß wird.'),
        igel('Aus den Eiern schlüpfen Larven, die Kaulquappen. Sie atmen mit Kiemen und weiden Algen ab.'),
        igel('Dann wachsen ihnen Beine, sie bekommen Lungen und der Schwanz wird kleiner. Als Jungfrösche gehen sie an Land.'),
      ],
      tasks: [
        pick(
          'reihe',
          'Welche Reihenfolge stimmt?',
          'richtig',
          [
            ['frueh', 'Kaulquappe, Laich, Jungfrosch, erwachsener Frosch'],
            ['richtig', 'Laich, Kaulquappe, Jungfrosch, erwachsener Frosch'],
            ['spaet', 'Laich, Jungfrosch, Kaulquappe, erwachsener Frosch'],
          ],
          'Am Anfang steht das Ei. Was schlüpft daraus?',
        ),
        pick(
          'verwandlung',
          'Wie heißt die Verwandlung von der Kaulquappe zum Frosch?',
          'meta',
          [
            ['haeutung', 'Häutung'],
            ['meta', 'Metamorphose'],
            ['starre', 'Kältestarre'],
          ],
          'Gesucht ist das Wort für „Gestaltwandel“: Der ganze Körper wird umgebaut.',
          { starre: 'In Kältestarre fällt der Frosch im Winter. Dabei verwandelt er sich nicht.', haeutung: 'Beim Häuten wird nur die alte Haut abgestreift.' },
        ),
      ],
      outro: [igel('Von März bis Juni braucht der Nachwuchs also das Wasser, danach das Land.')],
    },
    {
      id: 'braucht',
      kind: 'task',
      title: 'Was der Frosch wann braucht',
      after: ['kreislauf'],
      lines: [emmi('Ich habe alles in eine Tabelle geschrieben.')],
      table: {
        caption: 'Was der Grasfrosch braucht',
        head: ['Stadium', 'Zeit', 'Braucht'],
        rows: [
          ['Laich', 'März, April', 'flaches, warmes Wasser'],
          ['Kaulquappe', 'April bis Juni', 'Wasser und Algen'],
          ['Jungfrosch', 'Juni, Juli', 'feuchtes, hohes Gras'],
          ['Erwachsen', 'Sommer', 'Verstecke und kleine Tiere'],
        ],
      },
      tasks: [
        pick(
          'trocken',
          'Angenommen, der Tümpel trocknet im Mai aus. Wen trifft das am härtesten?',
          'quappen',
          [
            ['quappen', 'die Kaulquappen'],
            ['alte', 'die erwachsenen Frösche'],
            ['heu', 'die Heuschrecken'],
          ],
          'Wer atmet im Mai noch mit Kiemen und kann nicht an Land?',
          { alte: 'Erwachsene Frösche atmen mit Lungen und Haut und leben im Sommer an Land.' },
        ),
        pick(
          'kurz',
          'Im Juni kommen die Jungfrösche an Land. Die Wiese ist kurz gemäht. Was fehlt ihnen vor allem?',
          'versteck',
          [
            ['versteck', 'feuchte Verstecke vor Sonne und Feinden'],
            ['algen', 'Algen zum Abweiden'],
            ['kiemen', 'Wasser für ihre Kiemen'],
          ],
          'Schau in die Zeile „Jungfrosch“. Was bietet hohes Gras?',
        ),
      ],
      outro: [emmi('Der Frosch braucht also beides: einen guten Tümpel und eine gute Wiese.')],
    },
    {
      id: 'kette',
      kind: 'task',
      title: 'Wer frisst wen?',
      after: ['braucht'],
      lines: [
        igel('In einer Nahrungskette heißt der Pfeil „wird gefressen von“.'),
        igel('Grasfrösche fressen zum Beispiel Insekten, Spinnen, Schnecken und Würmer. Sie selbst sind Futter für Graureiher und Ringelnatter.'),
      ],
      tasks: [
        pick(
          'glied',
          'Gras → ? → Grasfrosch → Graureiher. Was gehört an die Stelle des Fragezeichens?',
          'heu',
          [
            ['nat', 'die Ringelnatter'],
            ['heu', 'die Heuschrecke'],
            ['klee', 'der Klee'],
          ],
          'Gesucht ist ein Tier, das Gras frisst und selbst von Fröschen gefressen wird.',
          { nat: 'Die Ringelnatter frisst Frösche. Sie käme hinter den Frosch, nicht davor.' },
        ),
        pick(
          'folge',
          'Was ist wahrscheinlich, wenn es hier viel weniger Frösche gibt?',
          'futter',
          [
            ['nichts', 'Für andere Tiere ändert sich gar nichts.'],
            ['futter', 'Reiher und Ringelnatter finden hier weniger Futter.'],
            ['weg', 'Alle Insekten verschwinden.'],
          ],
          'Denk an beide Nachbarn in der Kette: Wen fressen Frösche, und wer frisst Frösche?',
          { weg: 'Eher im Gegenteil: Fressen weniger Frösche Insekten, verschwinden die Insekten davon nicht.' },
        ),
      ],
      outro: [igel('Alles hängt zusammen. Darum lohnt es sich, genau nachzusehen.')],
    },
    {
      id: 'plan',
      kind: 'talk',
      title: 'Aussuchen, was du untersuchst',
      after: ['kette'],
      lines: [biber('Zwei Dinge sind noch offen: das Wasser und die Wiese. Eins untersuchst du, um das andere kümmern wir uns.')],
      choice: {
        id: 'blick',
        question: 'Was untersuchst du selbst?',
        options: [
          { value: 'wasser', label: 'Schatten und Wasser am Tümpel', reply: 'Gut! Geh zum Tümpel. Ich bringe zwei Wannen.' },
          { value: 'wiese', label: 'Die gemähte Wiese daneben', reply: 'Gut! Geh zur Wiese. Emmi hat schon zwei Streifen abgesteckt.' },
        ],
      },
    },
    {
      id: 'wasser',
      kind: 'task',
      title: 'Sonne und Schatten vergleichen',
      after: ['plan'],
      when: WATER,
      lines: [
        biber('Wir holen keine Frösche und keinen Laich. Wir messen nur das Wasser.'),
        biber('Zwei Wannen mit Teichwasser. Eine stellen wir in die Sonne, eine unter die Weiden.'),
      ],
      table: {
        caption: 'Wassertemperatur in °C',
        head: ['Uhrzeit', 'Sonne', 'Schatten'],
        rows: [
          ['8 Uhr', '10', '10'],
          ['11 Uhr', '14', '11'],
          ['14 Uhr', '19', '12'],
        ],
        bars: true,
      },
      tasks: [
        pick(
          'fair',
          'Was darf bei den beiden Wannen verschieden sein, damit der Vergleich fair ist?',
          'licht',
          [
            ['licht', 'nur ob sie in der Sonne oder im Schatten stehen'],
            ['menge', 'Sonne oder Schatten und auch die Wassermenge'],
            ['alles', 'alles, Hauptsache, es sind zwei Wannen'],
          ],
          'Wenn sich zwei Dinge unterscheiden, weiß man nicht, welches davon gewirkt hat.',
        ),
        count('grad', 'Um wie viel Grad ist das Wasser um 14 Uhr in der Sonne wärmer als im Schatten?', '7', 'Vergleiche die beiden Werte in der Zeile „14 Uhr“.', {
          '19': '19 ist der Wert in der Sonne. Gefragt ist der Unterschied zum Schatten.',
          '9': '9 ist der Anstieg in der Sonne seit 8 Uhr. Vergleiche Sonne und Schatten um 14 Uhr.',
        }),
      ],
      outro: [biber('Im kühlen Wasser wachsen Algen und Kaulquappen langsamer. Trocknet der Tümpel früh aus, sind sie vielleicht noch nicht fertig.')],
    },
    {
      id: 'wiese',
      kind: 'task',
      title: 'Kurzes und langes Gras vergleichen',
      after: ['plan'],
      when: MEADOW,
      lines: [
        emmi('Zwei gleich große Streifen am Tümpel: einer kurz gemäht, einer mit hohem Gras.'),
        emmi('Wir schauen an drei Abenden zur selben Zeit und zählen Jungfrösche. Nur ansehen, nicht anfassen.'),
      ],
      table: {
        caption: 'Gesehene Jungfrösche',
        head: ['Abend', 'kurzes Gras', 'hohes Gras'],
        rows: [
          ['1', '1', '6'],
          ['2', '0', '5'],
          ['3', '2', '7'],
        ],
        bars: true,
      },
      tasks: [
        pick(
          'fair',
          'Was darf bei den beiden Streifen verschieden sein, damit der Vergleich fair ist?',
          'hoehe',
          [
            ['hoehe', 'nur die Höhe des Grases'],
            ['zeit', 'die Höhe des Grases und die Uhrzeit'],
            ['gross', 'die Höhe des Grases und die Größe des Streifens'],
          ],
          'Wenn sich zwei Dinge unterscheiden, weiß man nicht, welches davon gewirkt hat.',
        ),
        count('summe', 'Wie viele Jungfrösche wurden an allen drei Abenden zusammen im hohen Gras gesehen?', '18', 'Zähle die Zahlen der Spalte „hohes Gras“ zusammen.', {
          '3': '3 sind es im kurzen Gras. Gefragt ist die Spalte „hohes Gras“.',
          '7': '7 war nur der dritte Abend. Nimm alle drei.',
        }),
      ],
      outro: [emmi('Im hohen Gras waren es viel mehr. Dort ist es feucht, und man kann sich verstecken.')],
    },
    {
      id: 'finale',
      kind: 'finale',
      title: 'Einen Plan für die Frösche machen',
      afterAny: ['wasser', 'wiese'],
      lines: [
        emmi('Ich habe inzwischen in der Wiese gezählt: Im hohen Gras saßen viel mehr Jungfrösche als im kurzen.', WATER),
        biber('Ich habe inzwischen gemessen: Unter den Weiden blieb das Wasser mittags viel kälter als in der Sonne.', MEADOW),
        igel('Die Wiese wird für Heu gebraucht, und in den Weiden brüten von Frühling bis Sommer Vögel. Alle sollen hier leben können.'),
      ],
      tasks: [
        pick(
          'plan',
          'Welcher Plan hilft den Fröschen und lässt Platz für die anderen?',
          'teil',
          [
            ['alles', 'Alle Weiden fällen und die Wiese nie mehr mähen.'],
            ['teil', 'Einen Teil der Weiden auf der Sonnenseite stutzen und am Tümpel einen Streifen Gras länger stehen lassen.'],
            ['laich', 'Laich aus der Schilfbucht holen und in den Tümpel legen.'],
          ],
          'Der Plan soll die Ursachen am Tümpel ändern: Schatten und fehlende Verstecke. Heu und Vögel zählen auch.',
          {
            alles: 'Dann gäbe es kein Heu und keine Brutplätze, und ohne Mähen wachsen mit der Zeit Büsche auf der Wiese.',
            laich: 'Froschlaich ist geschützt, man nimmt ihn nicht mit. Am Schatten und am kurzen Gras würde sich auch nichts ändern.',
          },
        ),
        pick(
          'winter',
          'Wann sollte Biber die Weiden stutzen?',
          'winter',
          [
            ['mai', 'im Mai, damit das Wasser gleich warm wird'],
            ['winter', 'im Winter, wenn dort keine Vögel brüten'],
            ['juni', 'im Juni, wenn die Jungfrösche an Land gehen'],
          ],
          'Lies, was Herr Igel über die Weiden sagt. Wann stört man niemanden beim Brüten?',
        ),
      ],
      outro: [
        biber('Abgemacht: Im Winter stutze ich die Weiden auf der Sonnenseite. Sie treiben wieder aus.'),
        emmi('Und ich frage die Bäuerin, ob der Streifen am Tümpel stehen bleiben darf und erst im Herbst gemäht wird.'),
        igel('Ich zähle weiter jedes Jahr. Ob es wirklich geholfen hat, sagen uns erst die Zahlen.'),
      ],
    },
    {
      id: 'besuch',
      kind: 'revisit',
      title: 'Noch einmal bei Herrn Igel vorbeischauen',
      after: ['finale'],
      daysAfter: 7,
      waiting: 'Herr Igel hat später noch eine Frage an dich. Schau nach einer Woche wieder vorbei.',
      lines: [
        emmi('Die Bäuerin ist einverstanden: Der Streifen am Tümpel bleibt stehen!'),
        igel('Und noch etwas: Ein Grasfrosch laicht erst, wenn er zwei bis drei Jahre alt ist.'),
      ],
      tasks: [
        pick(
          'wann',
          'Wann kann Herr Igel an den Laichballen sehen, ob mehr Jungfrösche groß geworden sind?',
          'jahre',
          [
            ['woche', 'schon nächste Woche'],
            ['maerz', 'gleich im nächsten März'],
            ['jahre', 'erst in zwei bis drei Jahren'],
          ],
          'Ein Frosch, der jetzt klein ist, muss erst erwachsen werden. Wie lange dauert das?',
        ),
      ],
      outro: [igel('Genau. Naturschutz braucht Geduld, und jemanden, der weiterzählt.')],
    },
  ],
};
