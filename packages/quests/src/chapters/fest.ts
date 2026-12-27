// Abschlusskapitel (#2452): „Das Fest“, Klasse 5/6. Es wiederholt die Kapitel 1 bis 4 (Mühle: Brüche und gemeinsame Vielfache;
// Markttag: Dezimalzahlen und Prozente; Glocke: Deutsch; Echaz-Auen: Biologie) mit neuen Zahlen und Beispielen. Es gibt keine
// Voraussetzung: Alles, was man braucht, steht in den Zeilen und Hinweisen. Die vier Vorbereitungen sind Taten in der Welt
// (Stellen in `packages/worlds/mutschelbach/src/auftragsDaten.ts`, `FEST_AUFTRAEGE`) und in beliebiger Reihenfolge möglich.
// Nachgerechnet in `tests/quest-fest.test.ts`: 1 − 5/8 = 3/8; kgV(4, 10) = 20; 0,7 > 0,65 > 0,605; 3,20 € − 25 % = 2,40 €;
// 8 · 3/4 = 6; 3 · 5 + 30 = 45.

import type { StoryChapter, StoryLine, StoryTask, StoryWhen } from '../story';

const say =
  (speaker: string) =>
  (text: string, when?: StoryWhen): StoryLine => ({ speaker, text, ...(when ? { when } : {}) });
const gans = say('Bäckerin Gans');
const biber = say('Baumeister Biber');
const eule = say('Küsterin Eule');
const igel = say('Herr Igel');
const emmi = say('Emmi Eichhorn');

const LANTERNS: StoryWhen = { choice: 'schmuck', is: 'laternen' };
const WREATHS: StoryWhen = { choice: 'schmuck', is: 'kraenze' };

/** Eine Aufgabe mit Auswahl: `[Kennung, Text]` je Antwort. */
const pick = (id: string, prompt: string, answer: string, options: readonly (readonly [string, string])[], hint: string, wrong?: Record<string, string>): StoryTask => ({
  id,
  prompt,
  answer,
  options: options.map(([value, label]) => ({ value, label })),
  hint,
  ...(wrong ? { wrong } : {}),
});

const f = (n: number, d: number): string => `\\(\\frac{${n}}{${d}}\\)`;

/** Die vier Vorbereitungen, in beliebiger Reihenfolge. */
const WIEDERHOLT = ['frage-muehle', 'frage-markt', 'frage-glocke', 'frage-auen'];

export const FEST_CHAPTER: StoryChapter = {
  id: 'fest',
  title: 'Das Fest',
  text: 'Ganz Mutschelbach feiert auf der Festwiese westlich vom Marktbrunnen. Bau die Bühne, wirf Säckchen, läute die Sätze und sortiere die Froschkisten. Du brauchst dafür keine der anderen Geschichten.',
  giver: 'Bäckerin Gans',
  learning: 'Klasse 5/6, zum Wiederholen: Brüche, Dezimalzahlen und Prozente, Satzbau und genaues Lesen, Lebensraum der Frösche',
  stamp: 'Feststempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Mit Bäckerin Gans das Fest planen',
      lines: [
        gans('Schön, dass du da bist! Heute feiern wir ein Fest für ganz Mutschelbach. Die Mühle läuft, der Markt steht, die Glocke hängt, und in den Auen quaken die Frösche.'),
        gans('Vier Dinge fehlen noch. Baumeister Biber baut eine Tanzbühne, ich stelle das Säckchenwerfen auf, Küsterin Eule übt die Festglocken, und Herr Igel macht einen Froschstand.'),
        gans('Du kannst sie in jeder Reihenfolge besuchen. Die vier stehen auf der Festwiese westlich vom Brunnen. Kennst du sie noch nicht? Sie erklären dir alles.'),
      ],
    },
    {
      id: 'buehne',
      kind: 'deed',
      title: 'Die Tanzbühne bauen',
      after: ['auftrag'],
      lines: [
        biber('Ich brauche zwei Bühnenteile aus Stämmen. Auf jedem Stamm steht seine Länge in Metern.'),
        biber(`Teil eins: genau 1 ${f(1, 8)} m. Teil zwei: genau 1 ${f(5, 8)} m aus 3 Stämmen. Ist es zu lang, nimm einen wieder herunter.`),
      ],
      deed: { parts: ['buehne1', 'buehne2'], unit: 'Bühnenteile', where: 'In Mutschelbach auf der Festwiese westlich vom Brunnen, bei Baumeister Biber: Stämme aufheben und zum Bühnenrahmen tragen.' },
      outro: [biber('Beide Teile passen. Da kann getanzt werden!')],
    },
    {
      id: 'saecke',
      kind: 'deed',
      title: 'Säckchenwerfen aufbauen',
      after: ['auftrag'],
      lines: [gans('Jedes Säckchen hat eine Rechnung. Wirf es in den Korb mit dem richtigen Ergebnis. Probewürfe sind erlaubt, so oft du willst.')],
      deed: { parts: ['sack1', 'sack2', 'sack3', 'sack4'], unit: 'Säckchen', where: 'In Mutschelbach auf der Festwiese, bei Bäckerin Gans: an der Wurflinie den Korb wählen und werfen.' },
      outro: [gans('Alle Säckchen liegen in ihren Körben. Die Kinder dürfen kommen!')],
    },
    {
      id: 'spruch',
      kind: 'deed',
      title: 'Die Festglocken läuten',
      after: ['auftrag'],
      lines: [eule('Huhu! Auf jeder Glocke steht ein Satzglied. Läute sie in der richtigen Reihenfolge, dann klingt ein Satz für das Fest.')],
      deed: { parts: ['ruf1', 'ruf2', 'ruf3'], unit: 'Sätze', where: 'In Mutschelbach am südlichen Rand der Festwiese, bei Küsterin Eule: die Glocken der Reihe nach läuten.' },
      outro: [eule('Drei klare Sätze. So kann man sie auch im Gewimmel verstehen!')],
    },
    {
      id: 'froschpfad',
      kind: 'deed',
      title: 'Den Froschstand einräumen',
      after: ['auftrag'],
      lines: [igel('Sechs Kisten mit Kärtchen. Was lebt im Wasser, was in der Wiese, und wer jagt Frösche? Trag jede Kiste zum passenden Stand.')],
      deed: { parts: ['laich', 'quappe', 'jungfrosch', 'heuschrecke', 'reiher', 'natter'], unit: 'Kisten', where: 'In Mutschelbach am südlichen Ende der Festwiese, bei Herrn Igel: Kisten aufheben und zu den drei Ständen tragen.' },
      outro: [igel('So sieht jeder auf einen Blick, wie der Frosch lebt. Sauber sortiert!')],
    },
    {
      id: 'frage-muehle',
      kind: 'task',
      title: 'Bibers Frage an der Bühne',
      after: ['buehne'],
      lines: [biber('Die Bühne steht. Für die Girlande und die Lichter habe ich noch zwei Fragen, so wie damals an der Mühle.')],
      tasks: [
        {
          id: 'seil',
          prompt: `Für die Girlande brauche ich 1 m Seil. Ich habe ${f(5, 8)} m. Wie viele Meter fehlen? Antworte als Bruch.`,
          answer: '3/8',
          hint: `1 m sind ${f(8, 8)} m. Wie viele Achtel fehlen dann noch?`,
          wrong: { '5/8': 'So viel Seil hast du schon. Gefragt ist, was noch fehlt.' },
        },
        {
          id: 'blinken',
          prompt: 'Zwei Lampen an der Bühne blinken: die rote alle 4 Sekunden, die blaue alle 10 Sekunden. Gerade blinken beide. Nach wie vielen Sekunden blinken sie wieder zusammen?',
          answer: '20',
          hint: 'Schreib die Vielfachen von 4 und von 10 auf. Welche Zahl steht zuerst in beiden Reihen?',
          wrong: { '40': '40 klappt auch, aber sie blinken schon früher wieder zusammen.', '14': '14 ist in keiner der beiden Reihen. Addieren hilft hier nicht.' },
        },
      ],
      outro: [biber('Dann reicht ein kurzes Stück Seil, und die Lampen kennen ihren Takt.')],
    },
    {
      id: 'frage-markt',
      kind: 'task',
      title: 'Am Getränkestand rechnen',
      after: ['saecke'],
      lines: [gans('Am Stand gibt es Saft und eine Festmutschel. Rechne mit mir, so wie am Markttag.')],
      tasks: [
        {
          id: 'krug',
          prompt: 'Drei Krüge Saft: 0,65 l, 0,7 l und 0,605 l. Wie viele Liter sind im vollsten Krug?',
          answer: '0,7',
          hint: 'Häng Nullen an, bis alle drei Zahlen gleich viele Nachkommastellen haben, und vergleiche.',
          wrong: { '0,605': 'Mehr Ziffern heißt nicht mehr Saft. Schau zuerst auf die Zehntel.', '0,65': 'Vergleiche die Zehntel: Ein anderer Krug hat mehr.' },
        },
        {
          id: 'rabatt',
          prompt: 'Die Festmutschel kostet 3,20 €. Heute gibt es sie 25 % günstiger. Was kostet sie jetzt in Euro?',
          answer: '2,40',
          hint: '25 % sind ein Viertel. Rechne ein Viertel von 3,20 € aus und zieh es ab.',
          wrong: { '0,80': 'Das ist der Rabatt. Gefragt ist, was noch zu bezahlen ist.', '2,95': 'Du hast 25 Cent abgezogen. 25 % sind ein Viertel vom Preis.' },
        },
      ],
      outro: [gans('Alles richtig abgerechnet. Die Kasse stimmt!')],
    },
    {
      id: 'frage-glocke',
      kind: 'task',
      title: 'Frau Eule liest genau',
      after: ['spruch'],
      lines: [eule('Die Sätze sitzen. Zum Schluss lese ich mit dir so genau wie beim Rätsel um die Glocke.')],
      tasks: [
        pick(
          'konfetti',
          'Am Morgen liegt Konfetti auf den Stufen. Welcher Satz sagt nur, was man sehen kann?',
          'sehen',
          [
            ['feier', 'Hier hat schon jemand gefeiert.'],
            ['sehen', 'Auf den Stufen liegen bunte Papierschnipsel.'],
            ['katze', 'Die Katze hat die Tüte aufgerissen.'],
          ],
          'Was kann man mit den Augen prüfen, ohne etwas dazuzudenken?',
        ),
        pick(
          'komma',
          'In welchem Satz stehen die Kommas richtig?',
          'richtig',
          [
            ['vorne', 'Die Laterne die, über dem Brunnen hängt leuchtet gelb.'],
            ['hinten', 'Die Laterne, die über dem Brunnen hängt leuchtet, gelb.'],
            ['richtig', 'Die Laterne, die über dem Brunnen hängt, leuchtet gelb.'],
          ],
          '„Die über dem Brunnen hängt“ beschreibt die Laterne. Ein Relativsatz mitten im Satz bekommt vorne und hinten ein Komma.',
        ),
      ],
      outro: [eule('Ohren gespitzt und Augen auf. Sehr gut!')],
    },
    {
      id: 'frage-auen',
      kind: 'task',
      title: 'Herr Igel fragt nach den Fröschen',
      after: ['froschpfad'],
      lines: [igel('Wenn Besucher fragen, sollst du Bescheid wissen. Zwei Fragen wie in den Auen.')],
      tasks: [
        pick(
          'kette',
          'Löwenzahn → Schnecke → Grasfrosch → Ringelnatter. Der Pfeil heißt „wird gefressen von“. Wen frisst der Grasfrosch hier?',
          'schnecke',
          [
            ['loewenzahn', 'den Löwenzahn'],
            ['schnecke', 'die Schnecke'],
            ['natter', 'die Ringelnatter'],
          ],
          'Der Pfeil zeigt zum Fresser. Wer steht direkt vor dem Grasfrosch?',
          { natter: 'Die Ringelnatter frisst den Frosch, nicht umgekehrt.' },
        ),
        pick(
          'fair',
          'Du willst herausfinden, ob Kresse auf nasser Watte besser keimt als auf trockener. Was darf bei den beiden Schalen verschieden sein?',
          'wasser',
          [
            ['wasser', 'nur, ob die Watte nass oder trocken ist'],
            ['licht', 'das Wasser und auch der Platz am Fenster'],
            ['samen', 'das Wasser und die Zahl der Samen'],
          ],
          'Wenn sich zwei Dinge unterscheiden, weiß man nicht, welches davon gewirkt hat.',
        ),
      ],
      outro: [igel('Damit kannst du jeden Besucher beraten.')],
    },
    {
      id: 'schmuck',
      kind: 'talk',
      title: 'Den Festschmuck aussuchen',
      after: WIEDERHOLT,
      lines: [gans('Alles steht bereit! Nur der Platz sieht noch kahl aus. Du darfst den Schmuck aussuchen.')],
      choice: {
        id: 'schmuck',
        question: 'Womit schmückst du den Platz?',
        options: [
          { value: 'laternen', label: 'Mit bunten Laternen', reply: 'Laternen also! Schau dir den Platz an, wenn du dort bist.' },
          { value: 'kraenze', label: 'Mit Blumenkränzen', reply: 'Blumenkränze also! Schau dir den Platz an, wenn du dort bist.' },
        ],
      },
    },
    {
      id: 'feier',
      kind: 'finale',
      title: 'Das Fest beginnt',
      after: ['schmuck'],
      lines: [
        gans('Gleich geht es los. Die bunten Laternen schaukeln schon über der Wiese.', LANTERNS),
        gans('Gleich geht es los. Der Platz duftet nach den Blumenkränzen.', WREATHS),
        emmi('Ich habe die Laternen aufgehängt!', LANTERNS),
        emmi('Ich habe die Kränze geflochten!', WREATHS),
        gans('Zwei letzte Kleinigkeiten, dann feiern wir.'),
      ],
      tasks: [
        {
          id: 'mutscheln',
          prompt: `Zum Fest kommen 8 Gäste an unseren Tisch. Jeder bekommt ${f(3, 4)} einer Mutschel. Wie viele Mutscheln brauche ich?`,
          answer: '6',
          hint: 'Rechne 8 mal 3 Viertel. Wie viele ganze Mutscheln sind so viele Viertel?',
          wrong: { '24': 'Das sind die Viertel. Wie viele ganze Mutscheln sind 24 Viertel?', '8': 'Jeder bekommt weniger als eine ganze Mutschel.' },
        },
        {
          id: 'musik',
          prompt: 'Die Musik spielt 3 Lieder zu je 5 Minuten, danach wird 30 Minuten getanzt. Wie viele Minuten sind das zusammen?',
          answer: '45',
          hint: 'Rechne zuerst die Lieder zusammen und zähle dann den Tanz dazu.',
          wrong: { '35': 'Es sind 3 Lieder, nicht nur eines.', '38': 'Die 3 Lieder dauern je 5 Minuten, also zusammen mehr als 8.' },
        },
      ],
      outro: [
        biber('Und jetzt: auf die Bühne! Die Stämme halten.'),
        igel('Ich zähle heute keine Laichballen, sondern Tänzer.'),
        eule('Ding, dong! Die Glocke läutet das Fest ein.'),
        gans('Danke, du hast alles möglich gemacht. Die erste Mutschel gehört dir!'),
      ],
    },
  ],
};
