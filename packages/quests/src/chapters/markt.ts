// Zweites Kapitel (#2452): „Markttag in Mutschelbach“, Mathe Klasse 6, Niveau M (Dezimalzahlen, Überschlag, erste Prozente).
// Nachgerechnet (tests/quest-markttag.test.ts): 0,4 > 0,395 > 0,35; 2,45 € = 245 ct; 2 · 1,80 = 3,60; 3,60 + 2,45 + 0,85 = 6,90;
// 10 − 6,90 = 3,10; 3 · 0,85 = 2,55 ≤ 3,10 < 3,40; 6 · 1,80 = 10,80; 2,4 : 6 = 0,4; 3 · 10,80 = 32,40; 7,50 : 3 = 2,50;
// 5 + 3 + 1 = 9; 4,90 + 2,95 + 1,05 = 8,90; 10 − 8,90 = 1,10; 10 % von 2,40 = 0,24; 25 % = 0,60; 2,40 − 0,60 = 1,80;
// 50 % von 1,80 = 0,90; 3 · 1,80 − 4,50 = 0,90. Spielbar ohne die Mühle.

import type { StoryChapter, StoryLine, StoryWhen } from '../story';

const gans = (text: string, when?: StoryWhen): StoryLine => ({ speaker: 'Bäckerin Gans', text, ...(when ? { when } : {}) });
const emmi = (text: string): StoryLine => ({ speaker: 'Emmi Eichhorn', text });
const igel = (text: string): StoryLine => ({ speaker: 'Herr Igel', text });
const du = (text: string): StoryLine => ({ speaker: 'Du', text });

const TILL: StoryWhen = { choice: 'hilfe', is: 'kasse' };
const BASKETS: StoryWhen = { choice: 'hilfe', is: 'koerbe' };

export const MARKET_CHAPTER: StoryChapter = {
  id: 'markttag',
  title: 'Markttag in Mutschelbach',
  text: 'Bäckerin Gans verkauft auf dem Markt frische Mutscheln. An ihrem Stand, bei Emmi Eichhorn und bei Herrn Igel gibt es etwas zu rechnen.',
  giver: 'Bäckerin Gans',
  learning: 'Mathe 6: Dezimalzahlen vergleichen und rechnen, Kassenbon, Überschlag, erste Prozente',
  stamp: 'Marktstempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Mit Bäckerin Gans reden',
      world: 'markt:gans',
      lines: [
        gans('Guten Morgen! Heute ist Markttag, und ich habe Mutscheln aus frischem Mehl von der Echaz dabei.'),
        gans('Allein komme ich beim Rechnen ins Schnattern. Hilfst du mir?'),
        gans('Schau dir zuerst meine Preistafel an, und sag Emmi Eichhorn Hallo.'),
      ],
    },
    {
      id: 'tafel',
      kind: 'explore',
      title: 'Die Preistafel lesen',
      after: ['auftrag'],
      world: 'markt:tafel',
      lines: [
        du('Auf der Tafel steht: kleine Mutschel 1,80 €, große Mutschel 2,40 €, Mandelmutschel 2,45 €.'),
        du('Darunter: Apfelsaft von Herrn Igel 0,85 € je Flasche.'),
      ],
    },
    {
      id: 'emmi',
      kind: 'explore',
      title: 'Emmi Eichhorn begrüßen',
      after: ['auftrag'],
      world: 'markt:emmi',
      lines: [emmi('Hallo! Ich kaufe für meine Familie ein und habe einen 10-€-Schein dabei.'), emmi('Beim Rechnen helfen mir meine Nüsse leider nicht.')],
    },
    {
      id: 'waegen',
      kind: 'task',
      title: 'Teig wiegen und Preise ordnen',
      after: ['tafel', 'emmi'],
      lines: [gans('Zuerst der Teig. Drei Klumpen liegen auf der Waage: 0,4 kg, 0,35 kg und 0,395 kg.')],
      tasks: [
        {
          id: 'schwer',
          prompt: 'Welcher Teig ist am schwersten? Gib sein Gewicht in Kilogramm an.',
          answer: '0,4',
          hint: 'Schreib alle drei Zahlen mit drei Nachkommastellen untereinander und vergleiche Stelle für Stelle.',
          wrong: {
            '0,395': 'Mehr Ziffern heißt nicht mehr. Vergleiche zuerst die Zehntel: Welche Zahl hat dort die größte?',
            '0,35': 'Vergleiche die Zehntel und dann die Hundertstel. Es gibt einen noch schwereren Klumpen.',
          },
        },
        {
          id: 'marke',
          prompt: 'Die Mandelmutschel kostet 2,45 €. Der Strahl zeigt Cent von 200 bis 300. Setze den Marker auf den Preis.',
          answer: '245',
          hint: '1 € sind 100 Cent. Wie viele Cent sind 2,45 €, und zwischen welchen Zehnern liegt die Zahl?',
          tool: 'zahlenstrahl(einordnen; 200; 300; 10; 245; 5)',
        },
      ],
      outro: [gans('Genau gewogen und richtig einsortiert. Du hast ein Auge für Kommas!')],
    },
    {
      id: 'plan',
      kind: 'talk',
      title: 'Aussuchen, wo du hilfst',
      after: ['waegen'],
      lines: [gans('Jetzt geht es los. Zwei Dinge warten auf uns, du entscheidest.')],
      choice: {
        id: 'hilfe',
        question: 'Wobei hilfst du?',
        options: [
          { value: 'kasse', label: 'Mit Emmi an der Kasse abrechnen', reply: 'Emmi wartet schon mit ihrem Korb. Geh zu ihr hinüber.' },
          { value: 'koerbe', label: 'Körbe für die Schule packen', reply: 'Die Klasse hat drei Körbe bestellt. Komm, wir packen am Stand.' },
        ],
      },
    },
    {
      id: 'kasse',
      kind: 'task',
      title: 'Emmis Kassenbon rechnen',
      after: ['plan'],
      when: TILL,
      lines: [emmi('Ich nehme 2 kleine Mutscheln, 1 Mandelmutschel und 1 Flasche Apfelsaft. Was kostet das?')],
      tasks: [
        {
          id: 'klein',
          prompt: 'Wie viel kosten die 2 kleinen Mutscheln zu je 1,80 €? Antworte in Euro.',
          answer: '3,60',
          hint: '1,80 € sind 1 € und 80 Cent. Rechne beides doppelt.',
          wrong: { '1,80': 'Das ist der Preis für eine Mutschel. Emmi nimmt zwei.', '36': 'Die Ziffern stimmen fast. Überlege, wo das Komma hingehört: Sind es wirklich 36 Euro?' },
        },
        {
          id: 'summe',
          prompt: 'Schreib den Bon: Rechne 3,60 € + 2,45 € + 0,85 €.',
          answer: '6,90',
          hint: 'Schreib die Zahlen so untereinander, dass Komma unter Komma steht, und beginne rechts.',
          tool: 'schriftlich(plus; 3,60; 2,45; 0,85)',
        },
        {
          id: 'wechsel',
          prompt: 'Emmi bezahlt 6,90 € mit ihrem 10-€-Schein. Lege das Wechselgeld hin.',
          answer: '3,10',
          hint: 'Zähle von 6,90 € hoch: zuerst auf den vollen Euro, dann bis 10 €.',
          tool: 'kasse(690; 1000)',
        },
        {
          id: 'saft',
          prompt: 'Vom Wechselgeld 3,10 € kauft Emmi noch Saft zu 0,85 €. Wie viele ganze Flaschen bekommt sie?',
          answer: '3',
          hint: 'Zähle 0,85 € mehrmals zusammen und höre auf, bevor du über 3,10 € kommst.',
          wrong: { '4': '4 Flaschen kosten 3,40 €. Das ist mehr, als Emmi noch hat.' },
        },
      ],
      outro: [emmi('Danke! Mein Korb ist voll, und das Kleingeld stimmt auch.'), gans('Emmi strahlt. Jetzt braucht noch Herr Igel Hilfe.')],
    },
    {
      id: 'koerbe',
      kind: 'task',
      title: 'Körbe für die Schule packen',
      after: ['plan'],
      when: BASKETS,
      lines: [gans('In jeden Korb kommen 6 kleine Mutscheln zu je 1,80 €. Die Klasse bekommt 3 Körbe.')],
      tasks: [
        {
          id: 'korb',
          prompt: 'Wie viel kostet ein Korb mit 6 kleinen Mutscheln zu je 1,80 €?',
          answer: '10,80',
          hint: 'Rechne schriftlich 1,80 mal 6 und setze das Komma so, dass zwei Stellen dahinter stehen.',
          tool: 'schriftlich(mal; 1,80; 6)',
        },
        {
          id: 'teig',
          prompt: 'Für 6 Mutscheln hat Bäckerin Gans 2,4 kg Teig. Wie viel Kilogramm bekommt jede?',
          answer: '0,4',
          hint: '2,4 kg sind 24 Zehntelkilogramm. Teile die Zehntel durch 6.',
          wrong: { '4': 'So schwer wird keine Mutschel. Du hast die 24 Zehntel geteilt: Was bleibt davon als Kilogramm?', '14,4': 'Du hast malgenommen. Der Teig wird aber auf 6 Stück verteilt.' },
        },
        {
          id: 'drei',
          prompt: 'Die Klasse bestellt 3 Körbe zu je 10,80 €. Wie viel kosten sie zusammen?',
          answer: '32,40',
          hint: 'Rechne die 10 € und die 80 Cent jeweils mal 3 und zähle dann zusammen.',
          wrong: { '30,80': 'Die 80 Cent zählen in jedem der 3 Körbe mit, nicht nur einmal.' },
        },
        {
          id: 'honig',
          prompt: 'In den Korb kommt auch Honig. 3 Gläser kosten zusammen 7,50 €. Was kostet ein Glas?',
          answer: '2,50',
          hint: '7,50 € sind 750 Cent. Teile die Cent gerecht auf 3 Gläser.',
          wrong: { '22,50': 'Das wäre dreimal so teuer. Ein Glas kostet weniger als alle drei.' },
        },
      ],
      outro: [gans('Drei volle Körbe, gerecht verteilt. Die Klasse wird staunen.'), gans('Geh noch kurz zu Herrn Igel, seine alte Kasse macht Ärger.')],
    },
    {
      id: 'bon',
      kind: 'task',
      title: 'Herrn Igels Bon prüfen',
      afterAny: ['kasse', 'koerbe'],
      lines: [
        igel('Meine alte Kasse spinnt. Auf dem Bon stehen Käse 4,90 €, Brot 2,95 € und Honig 1,05 €.'),
        igel('Unten hat sie 12,90 € gedruckt. Kann das stimmen? Ein Kunde hat nur einen 10-€-Schein.'),
      ],
      tasks: [
        {
          id: 'ueberschlag',
          prompt: 'Überschlage zuerst: Runde jeden Preis auf ganze Euro und zähle die gerundeten Zahlen zusammen. Wie viele Euro sind das ungefähr?',
          answer: '9',
          hint: 'Ab 50 Cent wird aufgerundet, darunter abgerundet. Runde erst, dann addiere.',
          wrong: { '8,90': 'Das ist schon das genaue Ergebnis. Beim Überschlag rundest du zuerst jeden Preis.', '7': 'Runde die einzelnen Preise, statt die Cent wegzulassen: 4,90 € liegt fast bei 5 €.', '12,90': 'Das ist der Betrag vom Bon. Schätze selbst aus den drei Preisen.' },
        },
        {
          id: 'genau',
          prompt: 'Der Bon mit 12,90 € kann nicht stimmen. Rechne genau: 4,90 € + 2,95 € + 1,05 €.',
          answer: '8,90',
          hint: 'Komma unter Komma, rechts beginnen und die Überträge merken.',
          tool: 'schriftlich(plus; 4,90; 2,95; 1,05)',
        },
        {
          id: 'rueck',
          prompt: 'Der Kunde gibt den 10-€-Schein und muss 8,90 € bezahlen. Lege das Wechselgeld hin.',
          answer: '1,10',
          hint: 'Zähle von 8,90 € auf den vollen Euro und dann weiter bis 10 €.',
          tool: 'kasse(890; 1000)',
        },
      ],
      outro: [igel('Vier Euro zu viel hätte ich beinahe verlangt. Danke, das Überschlagen merke ich mir!'), gans('Komm zurück an den Stand, der Feierabend beginnt.')],
    },
    {
      id: 'fest',
      kind: 'finale',
      title: 'Die Feierabend-Angebote rechnen',
      after: ['bon'],
      lines: [
        gans('Zum Feierabend gibt es Angebote. Prozent heißt „von hundert“.'),
        gans('10 % sind \\(\\frac{10}{100}\\), also ein Zehntel. 25 % sind \\(\\frac{25}{100}\\), also ein Viertel. 50 % sind die Hälfte.'),
      ],
      tasks: [
        {
          id: 'zehn',
          prompt: 'Wie viel Euro sind 10 % von 2,40 €?',
          answer: '0,24',
          hint: 'Ein Zehntel: Jede Ziffer rückt eine Stelle nach rechts.',
          wrong: { '24': 'Das sind die Cent. Gefragt sind Euro.', '2,30': 'Das wären 10 Cent weniger. 10 % sind ein Zehntel vom Preis.' },
        },
        {
          id: 'viertel',
          prompt: 'Wie viel Euro sind 25 % von 2,40 €?',
          answer: '0,60',
          hint: '25 % sind ein Viertel. Teile den Preis in vier gleiche Teile.',
          wrong: { '0,25': '25 % sind nicht 25 Cent. Gesucht ist ein Viertel von 2,40 €.', '1,20': 'Das ist die Hälfte. Ein Viertel ist halb so viel wie die Hälfte.' },
        },
        {
          id: 'neu',
          prompt: 'Die große Mutschel gibt es heute 25 % günstiger. Was kostet sie jetzt?',
          answer: '1,80',
          hint: 'Zieh den Rabatt, den du gerade ausgerechnet hast, vom alten Preis ab.',
          wrong: { '0,60': 'Das ist der Rabatt. Gefragt ist, was danach noch zu bezahlen ist.', '2,15': 'Du hast 25 Cent abgezogen. 25 % sind ein Viertel vom Preis.' },
        },
        {
          id: 'halb',
          prompt: 'Die kleinen Mutscheln gibt es zum halben Preis, also 50 % günstiger. Was kostet eine statt 1,80 €?',
          answer: '0,90',
          hint: 'Die Hälfte von 180 Cent. Schreib das Ergebnis in Euro.',
          wrong: { '1,30': '50 % sind nicht 50 Cent. Gesucht ist die Hälfte vom Preis.' },
        },
      ],
      outro: [gans('Alles gerechnet, und die Körbe sind leer. Was für ein Markttag!'), gans('Die Mutschel aus der ersten Reihe gehört dir.')],
    },
    {
      id: 'besuch',
      kind: 'revisit',
      title: 'Am Marktstand vorbeischauen',
      after: ['fest'],
      daysAfter: 7,
      waiting: 'Bäckerin Gans hat später noch eine Frage an dich. Schau nach einer Woche wieder vorbei.',
      lines: [
        gans('Schön, dass du da bist! Emmi erzählt noch immer vom richtigen Wechselgeld.', TILL),
        gans('Schön, dass du da bist! Die Klasse hat alle Körbe leer gegessen.', BASKETS),
        gans('Ich packe jetzt Dreiertüten: 3 kleine Mutscheln für 4,50 €. Einzeln kostet jede 1,80 €.'),
      ],
      tasks: [
        {
          id: 'sparen',
          prompt: 'Wie viel Euro spart man mit der Dreiertüte gegenüber 3 einzelnen Mutscheln?',
          answer: '0,90',
          hint: 'Rechne zuerst aus, was 3 einzelne Mutscheln kosten, und vergleiche mit der Tüte.',
          wrong: { '5,40': 'So viel kosten die 3 einzeln. Wie viel ist die Tüte billiger?', '2,70': 'Du hast den Tütenpreis mit nur einem Stück verglichen. Vergleiche mit 3 Stück.' },
        },
      ],
      outro: [gans('0,90 € gespart, gut gerechnet. Dafür gibt es eine Mutschel obendrauf.')],
    },
  ],
};
