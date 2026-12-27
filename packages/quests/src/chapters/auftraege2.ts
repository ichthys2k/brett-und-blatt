/*
 * Die zweiten acht Aufträge der ersten Welle (#2452), wie in `auftraege.ts`: Mechaniken und Orte stehen in
 * `packages/worlds/mutschelbach/src/auftragsDaten.ts`. Zahlen und Sachaussagen sichert `tests/quest-auftraege.test.ts`.
 */
import type { StoryChapter, StoryLine, StoryTask } from '../story';

export interface Auftrag {
  id: string;
  title: string;
  text: string;
  giver: string;
  learning: string;
  stamp: string;
  gruss: string;
  talk: readonly string[];
  /** Antwort des Kindes. */
  antwort: string;
  tat: { title: string; lines: readonly string[]; parts: string[]; unit: string; where: string; outro: string };
  finale: { title: string; line: string; tasks: StoryTask[]; outro: string };
}

/** Gespräch, Tat, Finale: der Aufbau aller Aufträge. */
export function errand(a: Auftrag): StoryChapter {
  const sagt = (text: string): StoryLine => ({ speaker: a.giver, text });
  return {
    id: a.id,
    kind: 'errand',
    title: a.title,
    text: a.text,
    giver: a.giver,
    learning: a.learning,
    stamp: a.stamp,
    steps: [
      { id: 'auftrag', kind: 'talk', title: a.gruss, lines: [...a.talk.map(sagt), { speaker: 'Du', text: a.antwort }] },
      { id: 'tat', kind: 'deed', title: a.tat.title, after: ['auftrag'], lines: a.tat.lines.map(sagt), deed: { parts: a.tat.parts, unit: a.tat.unit, where: a.tat.where }, outro: [sagt(a.tat.outro)] },
      { id: 'finale', kind: 'finale', title: a.finale.title, after: ['tat'], lines: [sagt(a.finale.line)], tasks: a.finale.tasks, outro: [sagt(a.finale.outro)] },
    ],
  };
}

export const opts = (...o: [string, string][]) => o.map(([value, label]) => ({ value, label }));

export const BEAVER_ERRAND = errand({
  id: 'holzbiber',
  title: 'Holz für die Biberin',
  text: 'Trage Stämme zu zwei Dammstücken, bis die Länge genau stimmt.',
  giver: 'Biberin Berta',
  learning: 'Brüche addieren: Halbe, Viertel und Achtel',
  stamp: 'Dammstempel',
  gruss: 'Biberin Berta am Ufer',
  talk: ['Hallo! Ich baue zwei Stücke für einen neuen Damm, und beide müssen genau passen.', 'An jedem Stamm steht, wie lang er ist. Rechne gut, bevor du schleppst.'],
  antwort: 'Ich trage die Stämme zu dir.',
  tat: {
    title: 'Die Dammstücke legen',
    lines: ['Erstes Stück: genau 1 m. Zweites Stück: genau 1 1/2 m aus 3 Stämmen.', 'Liegt zu viel da, nimm einfach wieder einen Stamm herunter.'],
    parts: ['stueck1', 'stueck2'],
    unit: 'Dammstücke',
    where: 'In Mutschelbach in den Echaz-Auen, östlich vom Holzstapel: Stämme aufheben und auf das Dammstück legen.',
    outro: 'Beide Stücke passen genau. Sauber gerechnet!',
  },
  finale: {
    title: 'Die Brüche der Biberin',
    line: 'Noch drei Fragen, während ich Zweige sortiere.',
    tasks: [
      { id: 'viertel', prompt: 'Wie viele Viertelmeter sind zusammen 1 1/2 m?', answer: '6', hint: '1 m sind 4 Viertelmeter. Wie viele sind dann 1/2 m?', wrong: { '3': 'Das sind drei halbe Meter. Gefragt sind Viertelmeter.' } },
      { id: 'summe', prompt: 'Ein Stamm ist 1/2 m lang, ein zweiter 1/4 m. Wie lang sind beide zusammen? (in Metern, als Bruch)', answer: '3/4', hint: '1/2 sind 2/4. Zähle dann die Viertel zusammen.', wrong: { '2/6': 'Zähler und Nenner darfst du nicht einzeln addieren. Mach zuerst aus 1/2 zwei Viertel.' } },
      {
        id: 'achtel',
        prompt: 'Wie lang sind ein Stamm mit 3/4 m und einer mit 3/8 m zusammen?',
        answer: 'neunachtel',
        hint: '3/4 sind 6/8. Addiere dann die Achtel.',
        wrong: { sechszwoelftel: 'Nicht Zähler und Nenner einzeln addieren.', sechsachtel: '6/8 ist nur der erste Stamm.' },
        options: opts(['sechszwoelftel', '6/12 m'], ['neunachtel', '9/8 m'], ['sechsachtel', '6/8 m']),
      },
    ],
    outro: 'Jetzt bekommt der Damm ein gutes Stück. Danke!',
  },
});

export const FERRY_ERRAND = errand({
  id: 'faehrdienst',
  title: 'Fährdienst auf der Echaz',
  text: 'Fahr mit dem Boot eine Runde und rechne mit Strecke und Zeit.',
  giver: 'Fährfrau Otti',
  learning: 'Strecke, Zeit und wie weit man je Sekunde kommt',
  stamp: 'Fährstempel',
  gruss: 'Fährfrau Otti am Steg',
  talk: ['Ahoi! Ich muss wissen, ob das Boot noch gut fährt. Fährst du eine Runde für mich?', 'Am Entensteg liegt es bereit. Du kannst jederzeit ankommen, wenn die Runde zu Ende ist.'],
  antwort: 'Gern, ich steige ein.',
  tat: {
    title: 'Eine Runde mit dem Boot',
    lines: ['Steig am Steg ein und lass dich treiben, bis du wieder am Steg bist. Lass dir Zeit.'],
    parts: ['fahrt'],
    unit: 'Bootsrunden',
    where: 'In Mutschelbach am Entensteg in den Echaz-Auen: ins Boot einsteigen und die ganze Runde bis zum Steg fahren.',
    outro: 'Das Boot ist gut in Schuss. Schau in mein Fahrtenbuch!',
  },
  finale: {
    title: 'Das Fahrtenbuch',
    line: 'Gestern habe ich die Runde in drei Stücken aufgeschrieben: erst 60 m in 30 Sekunden, dann 40 m in 20 Sekunden, dann 90 m in 45 Sekunden.',
    tasks: [
      { id: 'strecke', prompt: 'Die Stücke waren 60 m, 40 m und 90 m lang. Wie viele Meter sind das zusammen?', answer: '190', hint: 'Addiere die drei Strecken.' },
      { id: 'sekunde', prompt: 'Für 60 m brauchte das Boot 30 Sekunden. Wie viele Meter schafft es in einer Sekunde?', answer: '2', hint: 'Teile die Meter durch die Sekunden.', wrong: { '30': 'Das sind die Sekunden. Teile 60 m durch 30.' } },
      {
        id: 'zeit',
        prompt: 'Die drei Stücke dauerten 30, 20 und 45 Sekunden. Wie lange ist das zusammen?',
        answer: 'b',
        hint: '95 Sekunden sind mehr als eine Minute. Eine Minute hat 60 Sekunden.',
        wrong: { a: '1 Minute 95 Sekunden wären viel mehr. Zieh 60 Sekunden von 95 ab.', c: 'Eine Minute hat 60 Sekunden, nicht 100.' },
        options: opts(['a', '1 min 95 s'], ['b', '1 min 35 s'], ['c', '0 min 95 s']),
      },
    ],
    outro: 'Ausgezeichnet. So kann ich den Fahrgästen sagen, wie lange es dauert.',
  },
});

export const SURVEY_ERRAND = errand({
  id: 'schrittmass',
  title: 'Schrittmaß',
  text: 'Schreite drei Strecken ab und trage sie im Maßstab auf den Plan.',
  giver: 'Landvermesserin Fuchs',
  learning: 'Messen mit Schritten und Rechnen mit dem Maßstab 1:200',
  stamp: 'Messstempel',
  gruss: 'Landvermesserin Fuchs auf der Wiese',
  talk: ['Ich zeichne einen Plan der Streuobstwiese. Er hat den Maßstab 1:200: 1 cm auf dem Plan sind 2 m in Wirklichkeit.', 'Ein Schritt von uns ist genau 50 cm lang. Geh von der Stange „Start“ zur Stange „Ziel“ und zähle.'],
  antwort: 'Ich zähle mit.',
  tat: {
    title: 'Drei Strecken messen',
    lines: ['Beginne am Start, geh zum Ziel und trag die Länge auf dem Plan ein.'],
    parts: ['strecke1', 'strecke2', 'strecke3'],
    unit: 'Strecken',
    where: 'In Mutschelbach auf der Streuobstwiese südöstlich der Stadt: bei „Start“ beginnen, bei „Ziel“ die Planlänge wählen.',
    outro: 'Alle drei Strecken sind im Plan. Dein Schrittmaß stimmt!',
  },
  finale: {
    title: 'Der fertige Plan',
    line: 'Jetzt lesen wir den Plan rückwärts.',
    tasks: [
      { id: 'schritte', prompt: 'Du zählst 30 Schritte zu je 50 cm. Wie viele Meter sind das?', answer: '15', hint: '2 Schritte sind 1 m.', wrong: { '1500': 'Das wären Zentimeter. Gefragt sind Meter.' } },
      { id: 'planrueck', prompt: 'Auf dem Plan ist eine Hecke 4,5 cm lang. Maßstab 1:200. Wie viele Meter ist sie in Wirklichkeit?', answer: '9', hint: '1 cm auf dem Plan sind 2 m.', wrong: { '900': '900 cm wären 9 m. Gib die Meter an.' } },
      { id: 'planhin', prompt: 'Ein Zaun ist 24 m lang. Wie viele Zentimeter lang zeichnest du ihn bei 1:200?', answer: '12', hint: 'Je 2 m werden zu 1 cm.', wrong: { '48': 'Geteilt, nicht mal: Auf dem Plan wird alles kleiner.' } },
    ],
    outro: 'Mit diesem Plan findet sich jeder auf der Wiese zurecht.',
  },
});

export const MESSAGE_ERRAND = errand({
  id: 'botschaft',
  title: 'Botschaft am Glockenlauf',
  text: 'Sammle am Glockenlauf die Buchstaben eines englischen Worts.',
  giver: 'Spatz Sprosse',
  learning: 'Englische Wörter rund um die Stadt',
  stamp: 'Botschaftsstempel',
  gruss: 'Spatz Sprosse am Start',
  talk: ['Tschilp! Meine Freundin aus England hat mir ein Wort geschickt, aber der Wind hat die Buchstaben verstreut.', 'Auf dem Parcours liegt an jedem Rastplatz einer: Starte durch den Bogen und lauf in deinem Tempo. Ein Sturz bringt dich nur zum letzten Rastplatz zurück.', 'Dieselben vier Buchstaben liegen auch unten am Boden, südlich vom Glockengerüst. Such dir deinen Weg aus, du kannst auch mischen.'],
  antwort: 'Ich sammle sie ein.',
  tat: {
    title: 'Vier Buchstaben finden',
    lines: ['Jeder neue Rastplatz bringt dir einen Buchstaben, und unten vor dem Glockengerüst kannst du sie auch einsammeln. Ganz hinauf zur Glocke musst du nicht.'],
    parts: ['rast1', 'rast2', 'rast3', 'rast4'],
    unit: 'Buchstaben',
    where: 'In Mutschelbach am Glockenlauf: an den vier Rastplätzen des Parcours oder unten am Boden südlich vom Glockengerüst.',
    outro: 'B, E, L, L: Ich lese „bell“!',
  },
  finale: {
    title: 'Wörter aus England',
    line: 'Und jetzt üben wir ein paar englische Wörter.',
    tasks: [
      { id: 'bell', prompt: 'Was heißt „bell“?', answer: 'glocke', hint: 'Denk an den Namen des Parcours.', options: opts(['ball', 'Ball'], ['glocke', 'Glocke'], ['bauch', 'Bauch']), wrong: { ball: '„Ball“ heißt auf Englisch „ball“.' } },
      { id: 'bridge', prompt: 'Was heißt „bridge“?', answer: 'bruecke', hint: 'Sie führt über die Echaz.', options: opts(['bruecke', 'Brücke'], ['braut', 'Braut'], ['brot', 'Brot']), wrong: { brot: '„Brot“ heißt „bread“.' } },
      { id: 'tower', prompt: 'Wie heißt „Turm“ auf Englisch? Schreib das Wort.', answer: 'tower', hint: 'Es beginnt mit „t“ und endet auf „er“.' },
    ],
    outro: 'Thank you! Meine Freundin wird sich freuen.',
  },
});

export const RIVER_ERRAND = errand({
  id: 'echazweg',
  title: 'Die Echaz entlang',
  text: 'Besuche fünf Orte an der Echaz in der Reihenfolge, in der das Wasser fließt.',
  giver: 'Reiher Rudi',
  learning: 'Erdkunde: der Lauf der Echaz von der Alb zum Neckar',
  stamp: 'Flussstempel',
  gruss: 'Reiher Rudi am Ufer',
  talk: ['Die Echaz entspringt am Fuß der Schwäbischen Alb und fließt zum Neckar. Aber in welcher Reihenfolge kommt sie an den Orten vorbei?', 'An jedem Ort steht eine Tafel. Trag dich von der Quelle bis zur Mündung ein. Mit der Schnellreise im Weltmenü geht es flott.'],
  antwort: 'Ich beginne an der Quelle.',
  tat: {
    title: 'Von der Quelle bis zur Mündung',
    lines: ['Erst die Quelle, dann immer weiter flussabwärts. Die Tafeln helfen dir.'],
    parts: ['lichtenstein', 'pfullingen', 'reutlingen', 'wannweil', 'muendung'],
    unit: 'Orte',
    where: 'In Mutschelbach an den Tafeln in Lichtenstein, Pfullingen, an der Echazbrücke, in Wannweil und an der Mündung in den Neckar.',
    outro: 'Alle fünf, genau in der Reihenfolge des Wassers!',
  },
  finale: {
    title: 'Vom Bach zum großen Fluss',
    line: 'Und wohin fließt das Wasser danach?',
    tasks: [
      { id: 'muendet', prompt: 'In welchen Fluss mündet die Echaz?', answer: 'neckar', hint: 'Die Mündung liegt bei Kirchentellinsfurt.', options: opts(['donau', 'Donau'], ['neckar', 'Neckar'], ['rhein', 'Rhein']), wrong: { rhein: 'In den Rhein fließt das Wasser erst später, über den Neckar.' } },
      { id: 'nach', prompt: 'Welcher Ort kommt flussabwärts direkt nach Reutlingen?', answer: 'wannweil', hint: 'Pfullingen liegt vor Reutlingen, also flussaufwärts.', options: opts(['pfullingen', 'Pfullingen'], ['wannweil', 'Wannweil'], ['lichtenstein', 'Lichtenstein']) },
      { id: 'rhein', prompt: 'Der Neckar fließt in Mannheim in einen noch größeren Fluss. In welchen?', answer: 'rhein', hint: 'Er fließt später durch die Niederlande ins Meer.', options: opts(['rhein', 'Rhein'], ['elbe', 'Elbe'], ['donau', 'Donau']) },
    ],
    outro: 'Jetzt kennst du den Weg unseres Wassers.',
  },
});

export const TRACKS_ERRAND = errand({
  id: 'spuren',
  title: 'Spuren im Wald',
  text: 'Finde fünf Tierspuren im Buchenwald und ordne jede dem richtigen Tier zu.',
  giver: 'Specht Pauli',
  learning: 'Tierspuren an Zehen, Krallen und Hufen erkennen',
  stamp: 'Spurenstempel',
  gruss: 'Specht Pauli am Waldrand',
  talk: ['Klopf, klopf! In der Nacht waren Tiere im Wald und haben Abdrücke hinterlassen.', 'Schau genau: Wie viele Zehen? Sind Krallen zu sehen? Oder sind es Hufe mit zwei Spitzen? Nur anschauen, nichts verwischen.'],
  antwort: 'Ich schaue genau hin.',
  tat: {
    title: 'Fünf Spuren bestimmen',
    lines: ['Tippe bei jeder Spur auf das Tier, das du erkennst. Liegst du falsch, bekommst du einen Tipp.'],
    parts: ['spur-reh', 'spur-sau', 'spur-fuchs', 'spur-dachs', 'spur-hase'],
    unit: 'Spuren',
    where: 'In Mutschelbach im Buchenwald bei der alten Buche: die fünf hellen Sandstellen ansehen.',
    outro: 'Fünf Spuren, fünf Tiere. Du hast Forscheraugen!',
  },
  finale: {
    title: 'Was die Spuren verraten',
    line: 'Jetzt fragt der Wald dich.',
    tasks: [
      { id: 'zehen', prompt: 'Wie viele Zehen sieht man im Abdruck einer Fuchspfote?', answer: '4', hint: 'Denk an den Abdruck mit den Krallen: Die Zehen stehen in zwei Paaren.', wrong: { '5': 'Fünf Zehen sieht man beim Dachs.' } },
      { id: 'huf', prompt: 'Welches Tier läuft auf Hufen, die in zwei Spitzen geteilt sind?', answer: 'reh', hint: 'Fuchs und Dachs haben Pfoten.', options: opts(['reh', 'Reh'], ['fuchs', 'Fuchs'], ['dachs', 'Dachs']) },
      { id: 'hase', prompt: 'Beim Hoppeln setzt der Feldhase die Hinterpfoten …', answer: 'vor', hint: 'Schau dir noch einmal die Hasenspur an: Wo liegen die großen Abdrücke?', options: opts(['vor', 'vor den Vorderpfoten auf'], ['hinter', 'hinter den Vorderpfoten auf'], ['gar', 'gar nicht auf']) },
    ],
    outro: 'Danke! Ich schreibe alles in mein Waldbuch.',
  },
});

export const ANGLE_ERRAND = errand({
  id: 'winkelbahn',
  title: 'Winkelbahn',
  text: 'Spiel eine Minigolf-Bahn und schätze drei Winkel.',
  giver: 'Maulwurf Mats',
  learning: 'Winkel schätzen: spitz, recht und stumpf',
  stamp: 'Winkelstempel',
  gruss: 'Maulwurf Mats am Minigolf',
  talk: ['Ich sehe schlecht, aber rechnen kann ich! Beim Minigolf kommt es auf den Winkel an.', 'Spiel eine Bahn zu Ende und schau dir danach meine drei Holzwinkel an. Schätz, wie weit sie geöffnet sind.'],
  antwort: 'Ich schätze gern.',
  tat: {
    title: 'Bahn spielen und Winkel schätzen',
    lines: ['Jede Bahn zählt, auch mit vielen Schlägen. Die Holzwinkel stehen beim Eingang.'],
    parts: ['bahn', 'winkel45', 'winkel90', 'winkel135'],
    unit: 'Aufgaben',
    where: 'In Mutschelbach im Minigolf-Park vor dem Nordtor: eine Bahn spielen und die drei Holzwinkel ansehen.',
    outro: 'Eine Bahn und drei Winkel. Du hast ein gutes Auge!',
  },
  finale: {
    title: 'Namen für Winkel',
    line: 'Jeder Winkel hat einen Namen.',
    tasks: [
      { id: 'recht', prompt: 'Wie heißt ein Winkel mit 90°?', answer: 'recht', hint: 'So stehen die Seiten eines Heftblatts zueinander.', options: opts(['spitz', 'spitzer Winkel'], ['recht', 'rechter Winkel'], ['stumpf', 'stumpfer Winkel']) },
      { id: 'stumpf', prompt: 'Ein Winkel mit 135° ist …', answer: 'stumpf', hint: 'Er ist größer als 90° und kleiner als 180°.', options: opts(['spitz', 'spitz'], ['recht', 'recht'], ['stumpf', 'stumpf']) },
      { id: 'gestreckt', prompt: 'Wie viel Grad hat ein gestreckter Winkel, bei dem beide Schenkel eine gerade Linie bilden?', answer: '180', hint: 'Zwei rechte Winkel nebeneinander.', wrong: { '360': '360° ist ein ganzer Kreis.' } },
    ],
    outro: 'Jetzt weißt du, warum der Ball manchmal woanders hinrollt.',
  },
});

export const HARVEST_ERRAND = errand({
  id: 'ernte',
  title: 'Ernte für den Gasthof',
  text: 'Säe, gieße und ernte vier Beete und rechne die Ernte mit Kommazahlen ab.',
  giver: 'Wirtin Bärbel',
  learning: 'Gewichte mit Kommazahlen addieren und abrechnen',
  stamp: 'Erntestempel',
  gruss: 'Wirtin Bärbel am Gemüsegarten',
  talk: ['Für die Suppe im Gasthof fehlt mir Gemüse. Im Gemeinschaftsgarten sind vier Beete frei.', 'Säen, gießen, ernten: In diesem Garten geht das gleich. Deine eigenen Beete in der Feldflur bleiben, wie sie sind.'],
  antwort: 'Dann an die Arbeit!',
  tat: {
    title: 'Beete ernten und abwiegen',
    lines: ['Ernte alle vier Beete. Danach rechnest du an der Waage zusammen.'],
    parts: ['beet1', 'beet2', 'beet3', 'beet4', 'abrechnung'],
    unit: 'Schritte',
    where: 'In Mutschelbach im Gemeinschaftsgarten auf der Streuobstwiese: säen, gießen, ernten und an der Waage abrechnen.',
    outro: '6,2 kg Gemüse. Die Suppe ist gerettet!',
  },
  finale: {
    title: 'Die Rechnung',
    line: 'Nun noch die Abrechnung für mein Kassenbuch.',
    tasks: [
      { id: 'zusammen', prompt: 'Möhren wiegen 1,25 kg, Zwiebeln 1,75 kg. Wie viele Kilogramm sind das zusammen?', answer: '3', hint: 'Schreib die Kommas untereinander.' },
      { id: 'fehlt', prompt: 'Für das große Fest braucht Bärbel 7,5 kg. Du hast 6,2 kg geerntet. Wie viele Kilogramm fehlen?', answer: '1,3', hint: 'Zieh 6,2 von 7,5 ab.', wrong: { '13,7': 'Das ist die Summe. Gefragt ist, was fehlt.' } },
      { id: 'preis', prompt: '1 kg Gemüse ist 2 € wert. Wie viele Euro sind 6,2 kg wert?', answer: '12,4', hint: 'Rechne 6,2 mal 2.' },
    ],
    outro: 'Danke dir! Komm zum Suppenessen vorbei.',
  },
});

export const ERRAND_CHAPTERS_2: readonly StoryChapter[] = [BEAVER_ERRAND, FERRY_ERRAND, SURVEY_ERRAND, MESSAGE_ERRAND, RIVER_ERRAND, TRACKS_ERRAND, ANGLE_ERRAND, HARVEST_ERRAND];
