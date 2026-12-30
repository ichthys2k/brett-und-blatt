// Zweites Kapitel (#2452): „Markttag in Mutschelbach“, Mathe Klasse 6, Niveau M (Dezimalzahlen, Überschlag, erste Prozente).
// Nachgerechnet (tests/quest-markttag.test.ts): 0,4 > 0,395 > 0,35; 2,45 € = 245 ct; 2 · 1,80 = 3,60; 3,60 + 2,45 + 0,85 = 6,90;
// 10 − 6,90 = 3,10; 3 · 0,85 = 2,55 ≤ 3,10 < 3,40; 6 · 1,80 = 10,80; 2,4 : 6 = 0,4; 3 · 10,80 = 32,40; 7,50 : 3 = 2,50;
// 5 + 3 + 1 = 9; 4,90 + 2,95 + 1,05 = 8,90; 10 − 8,90 = 1,10; 10 % von 2,40 = 0,24; 25 % = 0,60; 2,40 − 0,60 = 1,80;
// 50 % von 1,80 = 0,90; 3 · 1,80 − 4,50 = 0,90. Spielbar ohne die Mühle.
// Niveau M ist das Kapitel selbst (`normal`), G (`leicht`) und E (`knifflig`) stehen unter `levels` und ersetzen nur Texte und
// Aufgaben. Alle Stufen sind samt typischer Fehler in ganzen Cent bzw. Gramm in `tests/quest-markttag.test.ts` nachgerechnet.
// Preise auf der Tafel (kleine / große / Mandelmutschel / Saft): G 1,20 / 2,00 / 2,30 / 0,90 €, M 1,80 / 2,40 / 2,45 / 0,85 €,
// E 1,85 / 3,60 / 2,75 / 0,95 €. Herrn Igels Bon steht auf jeder Stufe um genau 4 € zu hoch (der Schluss dazu bleibt).

import type { StoryChapter, StoryLine, StoryWhen } from '../story';

const gans = (text: string, when?: StoryWhen): StoryLine => ({ speaker: 'Bäckerin Gans', text, ...(when ? { when } : {}) });
const emmi = (text: string): StoryLine => ({ speaker: 'Emmi Eichhorn', text });
const igel = (text: string): StoryLine => ({ speaker: 'Herr Igel', text });
const du = (text: string): StoryLine => ({ speaker: 'Du', text });

const TILL: StoryWhen = { choice: 'hilfe', is: 'kasse' };
const BASKETS: StoryWhen = { choice: 'hilfe', is: 'koerbe' };

const tafel = (klein: string, gross: string, mandel: string, saft: string): StoryLine[] => [
  du(`Auf der Tafel steht: kleine Mutschel ${klein} €, große Mutschel ${gross} €, Mandelmutschel ${mandel} €.`),
  du(`Darunter: Apfelsaft von Herrn Igel ${saft} € je Flasche.`),
];
const bonZeilen = (posten: string, summe: string, schein: string): StoryLine[] => [
  igel(`Meine alte Kasse spinnt. Auf dem Bon stehen ${posten}.`),
  igel(`Unten hat sie ${summe} € gedruckt. Kann das stimmen? Ein Kunde hat nur einen ${schein}-€-Schein.`),
];
/** Wie Bäckerin Gans beim späteren Besuch grüßt, je nach Wahl; nur das Angebot hängt an der Stufe. */
const besuch = (tuete: string, einzeln: string): StoryLine[] => [
  gans('Schön, dass du da bist! Emmi erzählt noch immer vom richtigen Wechselgeld.', TILL),
  gans('Schön, dass du da bist! Die Klasse hat alle Körbe leer gegessen.', BASKETS),
  gans(`Ich packe jetzt Dreiertüten: 3 kleine Mutscheln für ${tuete} €. Einzeln kostet jede ${einzeln} €.`),
];

/** Niveau G: Preise mit glatten Zehnern, eine Nachkommastelle beim Gewicht, Prozente von glatten Beträgen. */
const LEICHT: NonNullable<StoryChapter['levels']>['leicht'] = {
  tafel: { lines: tafel('1,20', '2,00', '2,30', '0,90') },
  waegen: {
    lines: [gans('Zuerst der Teig. Drei Klumpen liegen auf der Waage: 0,5 kg, 0,45 kg und 0,3 kg.')],
    tasks: {
      schwer: {
        prompt: 'Welcher Teig ist am schwersten? Gib sein Gewicht in Kilogramm an.',
        answer: '0,5',
        hint: 'Häng Nullen an: 0,50 kg, 0,45 kg und 0,30 kg. Jetzt kannst du die Zahlen wie Preise vergleichen.',
        wrong: {
          '0,45': '45 sieht größer aus als 5. Vergleiche aber 45 Hundertstel mit 50 Hundertsteln.',
          '0,3': 'Vergleiche die Zehntel, also die erste Ziffer nach dem Komma. Wo steht die größte?',
        },
      },
      marke: {
        prompt: 'Die Mandelmutschel kostet 2,30 €. Der Strahl zeigt Cent von 200 bis 300. Setze den Marker auf den Preis.',
        answer: '230',
        hint: '2 € sind 200 Cent. Dazu kommen noch 30 Cent. Jeder große Strich ist 10 Cent weiter.',
        tool: 'zahlenstrahl(einordnen; 200; 300; 10; 230; 5)',
      },
    },
  },
  kasse: {
    lines: [emmi('Ich nehme 2 kleine Mutscheln, 1 Mandelmutschel und 1 Flasche Apfelsaft. Was kostet das?')],
    tasks: {
      klein: {
        prompt: 'Wie viel kosten die 2 kleinen Mutscheln zu je 1,20 €? Antworte in Euro.',
        answer: '2,40',
        hint: '1,20 € sind 1 € und 20 Cent. Rechne beides doppelt.',
        wrong: { '1,20': 'Das ist der Preis für eine Mutschel. Emmi nimmt zwei.', '24': 'Die Ziffern stimmen. Überlege, wo das Komma hingehört: Sind es wirklich 24 Euro?' },
      },
      summe: {
        prompt: 'Schreib den Bon: Rechne 2,40 € + 2,30 € + 0,90 €.',
        answer: '5,60',
        hint: 'Schreib die Zahlen so untereinander, dass Komma unter Komma steht, und beginne rechts.',
        tool: 'schriftlich(plus; 2,40; 2,30; 0,90)',
      },
      wechsel: {
        prompt: 'Emmi bezahlt 5,60 € mit ihrem 10-€-Schein. Lege das Wechselgeld hin.',
        answer: '4,40',
        hint: 'Von 5,60 € bis 6 € fehlen ein paar Cent. Zähle dann in Euro weiter bis 10 €.',
        tool: 'kasse(560; 1000)',
      },
      saft: {
        prompt: 'Vom Wechselgeld 4,40 € kauft Emmi noch Saft zu 0,90 €. Wie viele ganze Flaschen bekommt sie?',
        answer: '4',
        hint: 'Zähle 0,90 € mehrmals zusammen und höre auf, bevor du über 4,40 € kommst.',
        wrong: { '5': '5 Flaschen kosten 4,50 €. Das ist mehr, als Emmi noch hat.' },
      },
    },
  },
  koerbe: {
    lines: [gans('In jeden Korb kommen 6 kleine Mutscheln zu je 1,20 €. Die Klasse bekommt 3 Körbe.')],
    tasks: {
      korb: {
        prompt: 'Wie viel kostet ein Korb mit 6 kleinen Mutscheln zu je 1,20 €?',
        answer: '7,20',
        hint: '1,20 € sind 120 Cent. Rechne 120 mal 6 und schreib das Ergebnis in Euro.',
        wrong: { '1,20': 'Das ist der Preis für eine Mutschel. Im Korb liegen 6.' },
      },
      teig: {
        prompt: 'Für 6 Mutscheln hat Bäckerin Gans 1,8 kg Teig. Wie viel Kilogramm bekommt jede?',
        answer: '0,3',
        hint: '1,8 kg sind 18 Zehntelkilogramm. Teile die Zehntel durch 6.',
        wrong: { '3': 'So schwer wird keine Mutschel. Du hast die 18 Zehntel geteilt: Was bleibt davon als Kilogramm?', '10,8': 'Du hast malgenommen. Der Teig wird aber auf 6 Stück verteilt.' },
      },
      drei: {
        prompt: 'Die Klasse bestellt 3 Körbe zu je 7,20 €. Wie viel kosten sie zusammen?',
        answer: '21,60',
        hint: 'Rechne die 7 € und die 20 Cent jeweils mal 3 und zähle dann zusammen.',
        wrong: { '21,20': 'Die 20 Cent zählen in jedem der 3 Körbe mit, nicht nur einmal.' },
      },
      honig: {
        prompt: 'In den Korb kommt auch Honig. 3 Gläser kosten zusammen 6,60 €. Was kostet ein Glas?',
        answer: '2,20',
        hint: '6,60 € sind 660 Cent. Teile die Cent gerecht auf 3 Gläser.',
        wrong: { '19,80': 'Das wäre dreimal so teuer. Ein Glas kostet weniger als alle drei.' },
      },
    },
  },
  bon: {
    lines: bonZeilen('Käse 3,90 €, Brot 2,80 € und Honig 1,10 €', '11,80', '10'),
    tasks: {
      ueberschlag: {
        prompt: 'Überschlage zuerst: Runde jeden Preis auf ganze Euro und zähle die gerundeten Zahlen zusammen. Wie viele Euro sind das ungefähr?',
        answer: '8',
        hint: 'Ab 50 Cent wird aufgerundet, darunter abgerundet. 3,90 € sind fast 4 €.',
        wrong: { '7,80': 'Das ist schon das genaue Ergebnis. Beim Überschlag rundest du zuerst jeden Preis.', '6': 'Runde die einzelnen Preise, statt die Cent wegzulassen: 3,90 € liegt fast bei 4 €.', '11,80': 'Das ist der Betrag vom Bon. Schätze selbst aus den drei Preisen.' },
      },
      genau: {
        prompt: 'Der Bon mit 11,80 € kann nicht stimmen. Rechne genau: 3,90 € + 2,80 € + 1,10 €.',
        answer: '7,80',
        hint: 'Komma unter Komma, rechts beginnen und die Überträge merken.',
        tool: 'schriftlich(plus; 3,90; 2,80; 1,10)',
      },
      rueck: {
        prompt: 'Der Kunde gibt den 10-€-Schein und muss 7,80 € bezahlen. Lege das Wechselgeld hin.',
        answer: '2,20',
        hint: 'Zähle von 7,80 € auf den vollen Euro und dann weiter bis 10 €.',
        tool: 'kasse(780; 1000)',
      },
    },
  },
  fest: {
    tasks: {
      zehn: {
        prompt: 'Wie viel Euro sind 10 % von 2,00 €?',
        answer: '0,20',
        hint: '2,00 € sind 200 Cent. 10 % sind ein Zehntel davon.',
        wrong: { '20': 'Das sind die Cent. Gefragt sind Euro.', '1,90': 'Das ist der Preis ohne 10 Cent. Gefragt ist nur ein Zehntel von 2,00 €.' },
      },
      viertel: {
        prompt: 'Wie viel Euro sind 25 % von 2,00 €?',
        answer: '0,50',
        hint: '25 % sind ein Viertel. Teile 200 Cent in vier gleiche Teile.',
        wrong: { '0,25': '25 % sind nicht 25 Cent. Gesucht ist ein Viertel von 2,00 €.', '1,00': 'Das ist die Hälfte. Ein Viertel ist halb so viel wie die Hälfte.' },
      },
      neu: {
        prompt: 'Die große Mutschel kostet 2,00 €. Heute gibt es sie 25 % günstiger. Was kostet sie jetzt?',
        answer: '1,50',
        hint: 'Zieh den Rabatt, also ein Viertel von 2,00 €, vom alten Preis ab.',
        wrong: { '0,50': 'Das ist der Rabatt. Gefragt ist, was danach noch zu bezahlen ist.', '1,75': 'Du hast 25 Cent abgezogen. 25 % sind ein Viertel vom Preis.' },
      },
      halb: {
        prompt: 'Die kleinen Mutscheln gibt es zum halben Preis, also 50 % günstiger. Was kostet eine statt 1,20 €?',
        answer: '0,60',
        hint: 'Die Hälfte von 120 Cent. Schreib das Ergebnis in Euro.',
        wrong: { '0,70': '50 % sind nicht 50 Cent. Gesucht ist die Hälfte vom Preis.' },
      },
    },
  },
  besuch: {
    lines: besuch('3,00', '1,20'),
    outro: [gans('0,60 € gespart, gut gerechnet. Dafür gibt es eine Mutschel obendrauf.')],
    tasks: {
      sparen: {
        prompt: 'Die Dreiertüte kostet 3,00 €, eine Mutschel einzeln 1,20 €. Wie viel Euro spart man mit der Tüte gegenüber 3 einzelnen?',
        answer: '0,60',
        hint: 'Rechne zuerst aus, was 3 einzelne Mutscheln kosten, und vergleiche mit der Tüte.',
        wrong: { '3,60': 'So viel kosten die 3 einzeln. Wie viel ist die Tüte billiger?', '1,80': 'Du hast den Tütenpreis mit nur einem Stück verglichen. Vergleiche mit 3 Stück.' },
      },
    },
  },
};

/** Niveau E: Hundertstel und Tausendstel, Aufgaben in zwei Schritten, Prozentsätze aus Teilen zusammensetzen. */
const KNIFFLIG: NonNullable<StoryChapter['levels']>['knifflig'] = {
  tafel: { lines: tafel('1,85', '3,60', '2,75', '0,95') },
  waegen: {
    lines: [gans('Zuerst der Teig. Drei Klumpen liegen auf der Waage: 0,705 kg, 0,75 kg und 0,57 kg.')],
    tasks: {
      schwer: {
        prompt: 'Wie viel Kilogramm ist der schwerste Klumpen schwerer als der leichteste? Die drei wiegen 0,705 kg, 0,75 kg und 0,57 kg.',
        answer: '0,18',
        hint: 'Schreib alle drei Zahlen mit drei Nachkommastellen. Suche die größte und die kleinste und zieh ab.',
        wrong: {
          '0,75': 'Das ist das Gewicht des schwersten Klumpens. Gefragt ist der Unterschied zum leichtesten.',
          '0,135': 'Du hast mit 0,705 kg gerechnet. Ein anderer Klumpen ist schwerer: Vergleiche die Hundertstel.',
        },
      },
      marke: {
        prompt: 'Welcher Preis liegt genau in der Mitte zwischen 1,85 € und 2,75 €? Der Strahl zeigt Cent von 100 bis 300. Setze den Marker dorthin.',
        answer: '230',
        hint: 'Rechne den Abstand der beiden Preise aus und geh vom kleineren Preis die Hälfte davon weiter.',
        tool: 'zahlenstrahl(einordnen; 100; 300; 25; 230; 5)',
      },
    },
  },
  kasse: {
    lines: [emmi('Ich nehme 3 kleine Mutscheln, 1 Mandelmutschel und 1 Flasche Apfelsaft. Was kostet das?')],
    tasks: {
      klein: {
        prompt: 'Wie viel kosten die 3 kleinen Mutscheln zu je 1,85 €? Antworte in Euro.',
        answer: '5,55',
        hint: '1,85 € sind 185 Cent. Rechne 185 mal 3 und schreib das Ergebnis in Euro.',
        wrong: { '1,85': 'Das ist der Preis für eine Mutschel. Emmi nimmt drei.', '3,70': 'Das sind erst zwei Mutscheln.' },
      },
      summe: {
        prompt: 'Schreib den Bon: Rechne 5,55 € + 2,75 € + 0,95 €.',
        answer: '9,25',
        hint: 'Schreib die Zahlen so untereinander, dass Komma unter Komma steht, und beginne rechts.',
        tool: 'schriftlich(plus; 5,55; 2,75; 0,95)',
      },
      wechsel: {
        prompt: 'Emmi bezahlt 9,25 € mit ihrem 10-€-Schein. Lege das Wechselgeld hin.',
        answer: '0,75',
        hint: 'Zähle von 9,25 € hoch bis 10 €.',
        tool: 'kasse(925; 1000)',
      },
      saft: {
        prompt: 'Emmi hat noch 0,75 € und möchte 2 weitere Flaschen Saft zu je 0,95 €. Wie viel Euro fehlen ihr?',
        answer: '1,15',
        hint: 'Zwei Schritte: Was kosten die 2 Flaschen? Zieh davon ab, was Emmi noch hat.',
        wrong: { '1,90': 'So viel kosten die 2 Flaschen. Etwas davon hat Emmi schon.', '0,20': 'So viel fehlt für eine Flasche. Emmi möchte zwei.' },
      },
    },
  },
  koerbe: {
    lines: [gans('In jeden Korb kommen 6 kleine Mutscheln zu je 1,85 €. Die Klasse bekommt 3 Körbe.')],
    tasks: {
      korb: {
        prompt: 'Wie viel kostet ein Korb mit 6 kleinen Mutscheln zu je 1,85 €?',
        answer: '11,10',
        hint: 'Rechne schriftlich 1,85 mal 6 und setze das Komma so, dass zwei Stellen dahinter stehen.',
        tool: 'schriftlich(mal; 1,85; 6)',
      },
      teig: {
        prompt: 'Für 6 Mutscheln hat Bäckerin Gans 2,25 kg Teig. Wie viel Kilogramm bekommt jede?',
        answer: '0,375',
        hint: '2,25 kg sind 2250 Gramm. Teile durch 6 und schreib das Ergebnis wieder in Kilogramm.',
        wrong: { '375': 'Das sind Gramm. Gefragt sind Kilogramm.', '13,5': 'Du hast malgenommen. Der Teig wird aber auf 6 Stück verteilt.' },
      },
      drei: {
        prompt: 'Die Klasse bestellt 3 Körbe zu je 11,10 € und bezahlt mit 40 €. Wie viel Euro bekommt sie zurück?',
        answer: '6,70',
        hint: 'Zwei Schritte: Was kosten die 3 Körbe? Wie viel fehlt von dort bis 40 €?',
        wrong: { '33,30': 'So viel kosten die 3 Körbe. Gefragt ist das Wechselgeld.', '28,90': 'Du hast nur einen Korb bezahlt. Die Klasse bekommt drei.' },
      },
      honig: {
        prompt: 'In den Korb kommt auch Honig. 3 Gläser kosten zusammen 8,25 €. Was kosten 5 Gläser?',
        answer: '13,75',
        hint: 'Rechne zuerst aus, was ein Glas kostet, und nimm das dann mal 5.',
        wrong: { '2,75': 'Das kostet ein Glas. Gefragt sind 5 Gläser.', '41,25': '8,25 € ist schon der Preis für 3 Gläser. Teile zuerst durch 3.' },
      },
    },
  },
  bon: {
    lines: bonZeilen('2 Stücke Käse zu je 4,95 €, Brot 2,85 € und Honig 1,35 €', '18,10', '20'),
    tasks: {
      ueberschlag: {
        prompt: 'Überschlage zuerst: Runde jeden Preis auf ganze Euro (2 Käse zu je 4,95 €, Brot 2,85 €, Honig 1,35 €) und zähle zusammen. Wie viele Euro sind das ungefähr?',
        answer: '14',
        hint: 'Ab 50 Cent wird aufgerundet, darunter abgerundet. Denk daran, dass es zwei Stücke Käse sind.',
        wrong: { '14,10': 'Das ist schon das genaue Ergebnis. Beim Überschlag rundest du zuerst jeden Preis.', '9': 'Es sind zwei Stücke Käse, beide zählen mit.', '11': 'Runde die einzelnen Preise, statt die Cent wegzulassen: 4,95 € liegt fast bei 5 €.', '18,10': 'Das ist der Betrag vom Bon. Schätze selbst aus den Preisen.' },
      },
      genau: {
        prompt: 'Der Bon mit 18,10 € kann nicht stimmen. Rechne genau: 4,95 € + 4,95 € + 2,85 € + 1,35 €.',
        answer: '14,10',
        hint: 'Komma unter Komma, rechts beginnen und die Überträge merken.',
        tool: 'schriftlich(plus; 4,95; 4,95; 2,85; 1,35)',
      },
      rueck: {
        prompt: 'Der Kunde gibt den 20-€-Schein und muss 14,10 € bezahlen. Lege das Wechselgeld hin.',
        answer: '5,90',
        hint: 'Zähle von 14,10 € auf den vollen Euro und dann weiter bis 20 €.',
        tool: 'kasse(1410; 2000)',
      },
    },
  },
  fest: {
    lines: [
      gans('Zum Feierabend gibt es Angebote. Prozent heißt „von hundert“.'),
      gans('10 % sind \\(\\frac{10}{100}\\), also ein Zehntel. 5 % sind halb so viel. 25 % sind ein Viertel. Andere Prozentsätze setzt du daraus zusammen.'),
    ],
    tasks: {
      zehn: {
        prompt: 'Wie viel Euro sind 20 % von 3,60 €?',
        answer: '0,72',
        hint: 'Rechne zuerst 10 % aus. 20 % sind doppelt so viel.',
        wrong: { '0,36': 'Das sind 10 %. Gefragt sind 20 %.', '3,40': 'Du hast 20 Cent abgezogen. Gefragt sind 20 % von 3,60 €.' },
      },
      viertel: {
        prompt: 'Wie viel Euro sind 75 % von 3,60 €?',
        answer: '2,70',
        hint: '75 % sind drei Viertel. Rechne zuerst ein Viertel aus.',
        wrong: { '0,90': 'Das ist ein Viertel, also 25 %. Gefragt sind drei davon.', '2,85': 'Du hast 75 Cent abgezogen. 75 % sind drei Viertel vom Preis.' },
      },
      neu: {
        prompt: 'Die große Mutschel kostet 3,60 €. Heute gibt es sie 15 % günstiger. Was kostet sie jetzt?',
        answer: '3,06',
        hint: '15 % sind 10 % und noch einmal 5 %. Zieh beides vom alten Preis ab.',
        wrong: { '0,54': 'Das ist der Rabatt. Gefragt ist, was danach noch zu bezahlen ist.', '3,45': 'Du hast 15 Cent abgezogen. 15 % musst du vom Preis ausrechnen.' },
      },
      halb: {
        prompt: 'Die kleinen Mutscheln zu je 1,85 € gibt es heute 50 % günstiger. Emmi nimmt 4 Stück. Was bezahlt sie?',
        answer: '3,70',
        hint: 'Rechne den Preis für 4 Stück aus und nimm davon die Hälfte.',
        wrong: { '7,40': 'So viel kosten 4 Stück ohne Angebot. Heute zahlt Emmi nur die Hälfte.', '6,90': '50 % sind nicht 50 Cent. Gesucht ist die Hälfte vom Preis.' },
      },
    },
  },
  besuch: {
    lines: besuch('4,95', '1,85'),
    outro: [gans('1,80 € gespart, gut gerechnet. Dafür gibt es eine Mutschel obendrauf.')],
    tasks: {
      sparen: {
        prompt: 'Eine Dreiertüte kostet 4,95 €, eine Mutschel einzeln 1,85 €. Wie viel Euro spart man, wenn man 9 Mutscheln in Tüten statt einzeln kauft?',
        answer: '1,80',
        hint: 'Wie viele Tüten sind 9 Mutscheln? Rechne den Preis beider Wege aus und vergleiche.',
        wrong: { '0,60': 'So viel spart man mit einer Tüte. Für 9 Mutscheln brauchst du mehrere.', '14,85': 'So viel kosten die Tüten. Gefragt ist, wie viel sie billiger sind.' },
      },
    },
  },
};

export const MARKET_CHAPTER: StoryChapter = {
  id: 'markttag',
  title: 'Markttag in Mutschelbach',
  text: 'Bäckerin Gans verkauft auf dem Markt frische Mutscheln. An ihrem Stand, bei Emmi Eichhorn und bei Herrn Igel gibt es etwas zu rechnen.',
  giver: 'Bäckerin Gans',
  learning: 'Mathe 6: Dezimalzahlen vergleichen und rechnen, Kassenbon, Überschlag, erste Prozente',
  stamp: 'Marktstempel',
  levels: { leicht: LEICHT, knifflig: KNIFFLIG },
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
          prompt: 'Die große Mutschel kostet 2,40 €. Heute gibt es sie 25 % günstiger. Was kostet sie jetzt?',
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
