/*
 * Sechs Aufträge mit neuen Handgriffen (#2452): werfen, angeln, wiegen, Trittsteine, Licht lenken, Schafe führen. Aufbau wie
 * in `auftraege2.ts`; die Mechaniken stehen in `packages/worlds/mutschelbach/src/handgriffe.ts`, Zahlen sichert
 * `tests/quest-handgriffe.test.ts`.
 */
import type { StoryChapter } from '../story';
import { errand, opts } from './auftraege2';

export const BAG_ERRAND = errand({
  id: 'saeckchen',
  title: 'Säckchenwerfen',
  text: 'Wirf Säckchen in den Korb mit dem richtigen Ergebnis.',
  giver: 'Otter Oskar',
  learning: 'Kopfrechnen: Punkt vor Strich und Klammern',
  stamp: 'Wurfstempel',
  gruss: 'Otter Oskar an der Wurfbude',
  talk: ['Hereinspaziert! Auf jedem Säckchen steht eine Rechnung.', 'Wirf es in den Korb mit dem richtigen Ergebnis. Zielen musst du nicht: Such dir nur den Korb aus.'],
  antwort: 'Gib mir das erste Säckchen!',
  tat: {
    title: 'Fünf Säckchen werfen',
    lines: ['Denk dran: Klammern zuerst, dann Punkt vor Strich.'],
    parts: ['wurf1', 'wurf2', 'wurf3', 'wurf4', 'wurf5'],
    unit: 'Säckchen',
    where: 'In Mutschelbach auf der Wiese im Südosten: an der Wurflinie den Korb wählen und werfen.',
    outro: 'Alle fünf im richtigen Korb. Du hast ein helles Köpfchen!',
  },
  finale: {
    title: 'Oskars Kopfnüsse',
    line: 'Zwei Rechnungen noch, ganz ohne Säckchen.',
    tasks: [
      { id: 'punkt', prompt: '2 + 3 · 4 = ?', answer: '14', hint: 'Punkt vor Strich: Rechne zuerst 3 · 4.', wrong: { '20': 'Das wäre (2 + 3) · 4. Ohne Klammer kommt das Malnehmen zuerst.' } },
      { id: 'klammer', prompt: '(10 − 4) : 2 = ?', answer: '3', hint: 'Zuerst die Klammer.', wrong: { '8': 'Die Klammer wird zuerst gerechnet: 10 − 4.' } },
    ],
    outro: 'Komm wieder, wenn die nächste Bude aufgebaut ist!',
  },
});

export const PRIME_ERRAND = errand({
  id: 'primfische',
  title: 'Primzahl-Angeln',
  text: 'Angle Holzfische und behalte nur die Primzahlen.',
  giver: 'Ente Emil',
  learning: 'Primzahlen erkennen und von zusammengesetzten Zahlen unterscheiden',
  stamp: 'Angelstempel',
  gruss: 'Ente Emil am Ufer',
  talk: ['Beim Angelfest schwimmen Holzfische mit Zahlen in der Echaz. Die Angel hat einen Magneten.', 'In meinen Eimer kommen nur Primzahlen: Die haben genau zwei Teiler, die 1 und sich selbst. Alle anderen dürfen zurück.'],
  antwort: 'Ich werfe die Angel aus.',
  tat: {
    title: 'Fünf Primzahlen angeln',
    lines: ['Lass dir Zeit, die Fische laufen dir nicht weg.'],
    parts: ['fisch7', 'fisch2', 'fisch13', 'fisch23', 'fisch29'],
    unit: 'Primzahlen',
    where: 'In Mutschelbach am Nordufer der Echaz, bei der Echazbrücke: Angel auswerfen und entscheiden.',
    outro: 'Fünf Primzahlen im Eimer. Sauber sortiert!',
  },
  finale: {
    title: 'Emils Fragen',
    line: 'Während ich die Fische wieder ins Wasser setze:',
    tasks: [
      { id: 'kleinste', prompt: 'Welches ist die kleinste Primzahl?', answer: '2', hint: 'Sie hat genau zwei Teiler.', wrong: { '1': 'Die 1 hat nur einen Teiler, nämlich sich selbst. Sie ist keine Primzahl.' } },
      { id: 'welche', prompt: 'Welche Zahl ist eine Primzahl?', answer: '41', hint: 'Probiere, ob die Zahl durch 3 oder 7 teilbar ist.', wrong: { '39': '39 = 3 · 13.', '49': '49 = 7 · 7.' }, options: opts(['39', '39'], ['41', '41'], ['49', '49']) },
    ],
    outro: 'Petri Dank, und bis zum nächsten Angelfest!',
  },
});

export const SCALE_ERRAND = errand({
  id: 'paketwaage',
  title: 'Die Paketwaage',
  text: 'Bring die Balkenwaage ins Gleichgewicht und finde das Gewicht der Pakete.',
  giver: 'Eule Paula',
  learning: 'Gleichungen an der Waage lösen',
  stamp: 'Waagestempel',
  gruss: 'Eule Paula an der Waage',
  talk: ['Ich habe Pakete ohne Aufschrift. Gleiche Pakete sind gleich schwer.', 'Lege rechts Gewichte auf, bis die Waage gerade steht. Dann weißt du, wie schwer die linke Seite ist.'],
  antwort: 'Dann wiegen wir los.',
  tat: {
    title: 'Drei Wägungen',
    lines: ['Zu schwer? Nimm das letzte Gewicht einfach wieder herunter.'],
    parts: ['waage1', 'waage2', 'waage3'],
    unit: 'Wägungen',
    where: 'In Mutschelbach auf der Wiese im Westen: Gewichte auflegen, bis die Waage gerade steht.',
    outro: 'Jetzt kann ich alle Pakete beschriften.',
  },
  finale: {
    title: 'Waage im Kopf',
    line: 'Geht das auch ohne Waage?',
    tasks: [
      { id: 'drei', prompt: '3 · x = 24. Wie groß ist x?', answer: '8', hint: 'Drei gleiche Päckchen wiegen zusammen 24. Teile durch 3.' },
      { id: 'plus', prompt: 'x + 150 = 400. Wie groß ist x?', answer: '250', hint: 'Nimm auf beiden Seiten 150 weg.', wrong: { '550': 'Du musst 150 wegnehmen, nicht dazulegen.' } },
      { id: 'zwei', prompt: '2 · x + 5 = 17. Wie groß ist x?', answer: '6', hint: 'Nimm erst 5 weg, dann halbiere.', wrong: { '11': 'Erst 5 wegnehmen und dann noch durch 2 teilen.' } },
    ],
    outro: 'Das nennt man eine Gleichung lösen. Danke!',
  },
});

export const STONE_ERRAND = errand({
  id: 'zahlensteine',
  title: 'Die Zahlensteine',
  text: 'Tritt von der kleinsten zur größten Zahl auf die Steine.',
  giver: 'Hase Hedda',
  learning: 'Brüche und Dezimalzahlen der Größe nach ordnen',
  stamp: 'Hüpfstempel',
  gruss: 'Hase Hedda am Steinkreis',
  talk: ['Siehst du die Steine im Gras? Jeder trägt eine Zahl.', 'Lauf von der kleinsten zur größten darüber. Ein falscher Stein macht nichts: Er bleibt einfach dunkel.'],
  antwort: 'Ich hüpfe los.',
  tat: {
    title: 'Über die Steine laufen',
    lines: ['Es sind auch Brüche dabei. Rechne sie in Kommazahlen um, wenn das hilft.'],
    parts: ['s020', 's025', 's050', 's060', 's075', 's120'],
    unit: 'Steine',
    where: 'In Mutschelbach am Steinkreis auf der Wiese im Südosten: einfach auf die Steine laufen.',
    outro: 'Alle Steine leuchten. Wunderbar gehüpft!',
  },
  finale: {
    title: 'Größer oder kleiner?',
    line: 'Noch drei Fragen am Steinkreis.',
    tasks: [
      { id: 'vergleich', prompt: 'Welche Zahl ist größer?', answer: 'a', hint: 'Schreib 0,4 als 0,40.', wrong: { b: '35 Hundertstel sind weniger als 40 Hundertstel.' }, options: opts(['a', '0,4'], ['b', '0,35']) },
      { id: 'bruch', prompt: 'Schreib 3/4 als Kommazahl.', answer: '0,75', hint: '1/4 sind 0,25.', wrong: { '3,4': 'Der Bruchstrich ist kein Komma: Rechne 3 : 4.' } },
      { id: 'dazwischen', prompt: 'Welche Zahl liegt zwischen 0,5 und 0,6?', answer: 'b', hint: 'Denk an 0,50 und 0,60.', options: opts(['a', '0,45'], ['b', '0,55'], ['c', '0,65']) },
    ],
    outro: 'Du springst sicher von Zahl zu Zahl!',
  },
});

export const MIRROR_ERRAND = errand({
  id: 'lichtspiegel',
  title: 'Licht in die Laube',
  text: 'Dreh die Spiegel, bis das Licht jede der drei Laternen trifft.',
  giver: 'Dachs Dora',
  learning: 'Licht läuft geradeaus und wird an Spiegeln zurückgeworfen',
  stamp: 'Lichtstempel',
  gruss: 'Dachs Dora bei den Spiegeln',
  talk: ['Meine große Lampe leuchtet immer geradeaus. Aber die drei Laternen stehen um die Ecke.', 'Zum Glück habe ich Spiegel. Dreh sie, bis das Licht dort ankommt.'],
  antwort: 'Dann lenke ich das Licht.',
  tat: {
    title: 'Die Laternen anzünden',
    lines: ['Folge dem gelben Strahl mit den Augen. Jede Laterne zählt, sobald das Licht sie trifft.'],
    parts: ['rot', 'blau', 'gelb'],
    unit: 'Laternen',
    where: 'In Mutschelbach auf der Wiese im Nordosten: zu den Spiegeln gehen und drehen.',
    outro: 'Drei Laternen leuchten. So schön hell!',
  },
  finale: {
    title: 'Was das Licht kann',
    line: 'Was hast du über das Licht beobachtet?',
    tasks: [
      { id: 'gerade', prompt: 'Wie läuft das Licht von der Lampe zum ersten Spiegel?', answer: 'gerade', hint: 'Schau dir den Strahl an.', options: opts(['bogen', 'in einem Bogen'], ['gerade', 'geradeaus'], ['zickzack', 'im Zickzack']) },
      { id: 'winkel', prompt: 'An jedem Spiegel biegt der Strahl ab. Um wie viel Grad?', answer: '90', hint: 'Vorher lief er nach Osten, nachher nach Norden oder Süden.', wrong: { '45': '45° ist die Schräge des Spiegels. Der Strahl biegt doppelt so weit ab.', '180': 'Bei 180° käme er auf demselben Weg zurück.' } },
      { id: 'gesetz', prompt: 'Ein Strahl trifft mit 30° zum Lot auf einen Spiegel. Unter welchem Winkel zum Lot wird er zurückgeworfen? (in Grad)', answer: '30', hint: 'Einfallswinkel und Ausfallswinkel sind gleich groß. Das Lot steht senkrecht auf dem Spiegel.', wrong: { '60': '60° ist der Winkel zwischen Strahl und Spiegel. Gefragt ist der Winkel zum Lot.' } },
    ],
    outro: 'Heute Abend sitzen wir im Hellen. Danke!',
  },
});

export const SHEEP_ERRAND = errand({
  id: 'schafgatter',
  title: 'Schafe ins Gatter',
  text: 'Führe jedes Schaf in das Gatter, das zu seiner Zahl passt.',
  giver: 'Schäfer Igel',
  learning: 'Teilbarkeit durch 2, 3 und 5',
  stamp: 'Hirtenstempel',
  gruss: 'Schäfer Igel auf der Weide',
  talk: ['Meine Schafe tragen Nummern, und abends gehören sie in drei Gatter: durch 2, durch 3 oder durch 5 teilbar.', 'Ruf ein Schaf, dann läuft es dir nach. Jedes passt in genau ein Gatter.'],
  antwort: 'Kommt, ihr Schafe!',
  tat: {
    title: 'Sechs Schafe heimbringen',
    lines: ['Passt das Gatter nicht, bleibt das Schaf einfach bei dir.'],
    parts: ['schaf8', 'schaf9', 'schaf25', 'schaf14', 'schaf27', 'schaf35'],
    unit: 'Schafe',
    where: 'In Mutschelbach auf der Weide im Westen: ein Schaf rufen und zum passenden Gatter gehen.',
    outro: 'Alle Schafe sind daheim. Gut gehütet!',
  },
  finale: {
    title: 'Die Teilerprobe',
    line: 'Jetzt ohne Schafe.',
    tasks: [
      { id: 'drei', prompt: 'Ist 111 durch 3 teilbar?', answer: 'ja', hint: 'Zähle die Ziffern zusammen: 1 + 1 + 1.', options: opts(['ja', 'ja'], ['nein', 'nein']) },
      { id: 'fuenf', prompt: 'Welche Zahl ist durch 5 teilbar?', answer: '520', hint: 'Schau auf die letzte Ziffer.', options: opts(['502', '502'], ['520', '520'], ['253', '253']) },
      { id: 'beide', prompt: 'Eine Zahl ist durch 2 und durch 5 teilbar. Welche Ziffer steht am Ende?', answer: '0', hint: 'Gerade und auf 0 oder 5: Was bleibt?', wrong: { '5': 'Eine Zahl mit 5 am Ende ist ungerade.' } },
    ],
    outro: 'Du wärst ein guter Schäfer!',
  },
});

export const ERRAND_CHAPTERS_3: readonly StoryChapter[] = [BAG_ERRAND, PRIME_ERRAND, SCALE_ERRAND, STONE_ERRAND, MIRROR_ERRAND, SHEEP_ERRAND];
