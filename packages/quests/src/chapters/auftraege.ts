/*
 * Aufträge in der Stadt (#2452): kurze Kapitel, in denen die Tat in der Welt die Aufgabe ist. Die Teile einer Tat (`deed.parts`)
 * sind die Kennungen, die die Welt meldet; wo die Dinge stehen und wie man sie anfasst, steht in
 * `packages/worlds/mutschelbach/src/auftragsDaten.ts` (gleiche Kapitel-Kennung, `tests/quest-auftraege.test.ts` vergleicht).
 */
import type { StoryChapter } from '../story';
import { ERRAND_CHAPTERS_2 } from './auftraege2';
import { ERRAND_CHAPTERS_3 } from './auftraege3';
import { ERRAND_CHAPTERS_4 } from './auftraege4';
import { ERRAND_CHAPTERS_5 } from './auftraege5';

export * from './auftraege2';
export * from './auftraege3';
export * from './auftraege4';
export * from './auftraege5';

export const FLOUR_ERRAND: StoryChapter = {
  id: 'mehlsaecke',
  kind: 'errand',
  title: 'Mehlsäcke für den Müller',
  text: 'Lade Mehlsäcke auf den Karren, bis das Gewicht genau stimmt.',
  giver: 'Müller Dachs',
  learning: 'Gewichte addieren und zwischen Gramm, Kilogramm und Tonne umrechnen',
  stamp: 'Mehlstempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Müller Dachs am Karren',
      lines: [
        { speaker: 'Müller Dachs', text: 'Schön, dass du da bist! Die Bäckerei bekommt zwei Fuhren Mehl, und jede Fuhre muss genau stimmen.' },
        { speaker: 'Müller Dachs', text: 'Auf den Säcken steht das Gewicht. Aber Vorsicht: Nicht jeder Sack ist in Kilogramm beschriftet.' },
        { speaker: 'Du', text: 'Kein Problem. Ich trage sie zum Karren.' },
      ],
    },
    {
      id: 'laden',
      kind: 'deed',
      title: 'Den Karren beladen',
      after: ['auftrag'],
      lines: [
        { speaker: 'Müller Dachs', text: 'Erste Fuhre: genau 75 kg. Zweite Fuhre: genau 0,1 t, verteilt auf 4 Säcke.' },
        { speaker: 'Müller Dachs', text: 'Ist es zu viel, nimm einfach wieder einen Sack herunter.' },
      ],
      deed: { parts: ['fuhre1', 'fuhre2'], unit: 'Fuhren', where: 'In Mutschelbach am Karren nördlich der Mühle: Säcke aufheben und auf den Karren legen.' },
      outro: [{ speaker: 'Müller Dachs', text: 'Beide Fuhren sind unterwegs. Sauber gerechnet!' }],
    },
    {
      id: 'lager',
      kind: 'finale',
      title: 'Das Mehllager',
      after: ['laden'],
      lines: [{ speaker: 'Müller Dachs', text: 'Zum Schluss hilf mir noch beim Lager.' }],
      tasks: [
        { id: 'saecke', prompt: 'Ein Sack wiegt 25 kg. Wie viele solche Säcke wiegen zusammen 0,2 t?', answer: '8', hint: '1 t sind 1000 kg. Wie viele Kilogramm sind also 0,2 t?', wrong: { '80': 'Das wären 2000 kg, also 2 t. Gesucht sind 0,2 t = 200 kg.' } },
        { id: 'fehlt', prompt: 'Auf dem Karren liegen ein Sack mit 45 kg und ein Sack mit 30 000 g. Wie viele Kilogramm fehlen bis 0,1 t?', answer: '25', hint: 'Rechne alles in Kilogramm: 30 000 g sind 30 kg, 0,1 t sind 100 kg.', wrong: { '75': 'So viel liegt schon auf dem Karren. Wie viel fehlt bis 100 kg?' } },
      ],
      outro: [{ speaker: 'Müller Dachs', text: 'Jetzt weiß ich Bescheid. Komm bald wieder an der Mühle vorbei!' }],
    },
  ],
};

export const CRATE_ERRAND: StoryChapter = {
  id: 'wortkisten',
  kind: 'errand',
  title: 'Kisten auf dem Markt',
  text: 'Trage jede Wortkiste zum richtigen Stand: Nomen, Verben oder Adjektive.',
  giver: 'Händlerin Maus',
  learning: 'Wortarten erkennen: Nomen, Verben und Adjektive',
  stamp: 'Kistenstempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Händlerin Maus und ihre Kisten',
      lines: [
        { speaker: 'Händlerin Maus', text: 'Ach du meine Güte, meine Kisten sind durcheinandergeraten!' },
        { speaker: 'Händlerin Maus', text: 'In jeder Kiste steckt ein Wort. Die Nomen gehören an den einen Stand, die Verben an den zweiten, die Adjektive an den dritten.' },
        { speaker: 'Du', text: 'Alle Wörter stehen in Großbuchstaben. Da muss ich selbst überlegen.' },
      ],
    },
    {
      id: 'tragen',
      kind: 'deed',
      title: 'Die Wortkisten sortieren',
      after: ['auftrag'],
      lines: [{ speaker: 'Händlerin Maus', text: 'Immer eine Kiste nach der anderen. Passt sie nicht, sagt dir der Stand Bescheid.' }],
      deed: { parts: ['freude', 'bruecke', 'kichern', 'fluestern', 'mutig', 'klebrig'], unit: 'Kisten', where: 'In Mutschelbach nordwestlich vom Marktbrunnen, hinter dem Rathaus: Kisten aufheben und zu den drei Ständen tragen.' },
      outro: [{ speaker: 'Händlerin Maus', text: 'Alles steht wieder am richtigen Platz. Wunderbar!' }],
    },
    {
      id: 'probe',
      kind: 'finale',
      title: 'Wörter im Satz',
      after: ['tragen'],
      lines: [{ speaker: 'Händlerin Maus', text: 'Und im ganzen Satz, erkennst du sie da auch?' }],
      tasks: [
        {
          id: 'verb',
          prompt: '„Die Katze schleicht leise durch den Garten.“ Welches Wort ist das Verb?',
          answer: 'schleicht',
          hint: 'Das Verb sagt, was jemand tut.',
          wrong: { leise: '„leise“ sagt, wie die Katze schleicht.' },
          options: [{ value: 'katze', label: 'Katze' }, { value: 'schleicht', label: 'schleicht' }, { value: 'leise', label: 'leise' }, { value: 'garten', label: 'Garten' }],
        },
        {
          id: 'mut',
          prompt: '„Emmi hat großen Mut.“ Welche Wortart ist „Mut“?',
          answer: 'nomen',
          hint: 'Achte auf den großen Anfangsbuchstaben: Man kann „der Mut“ sagen.',
          wrong: { adjektiv: '„mutig“ wäre ein Adjektiv. „Mut“ kann aber den Artikel „der“ bekommen.' },
          options: [{ value: 'nomen', label: 'Nomen' }, { value: 'verb', label: 'Verb' }, { value: 'adjektiv', label: 'Adjektiv' }],
        },
      ],
      outro: [{ speaker: 'Händlerin Maus', text: 'Danke dir! Jetzt kann der Markt weitergehen.' }],
    },
  ],
};

export const SPAWN_ERRAND: StoryChapter = {
  id: 'froschlaich',
  kind: 'errand',
  title: 'Froschlaich zählen',
  text: 'Suche am Ufer der Echaz die Laichballen der Grasfrösche.',
  giver: 'Frau Ente',
  learning: 'Froschlaich und Krötenlaich unterscheiden, Entwicklung vom Ei zum Frosch',
  stamp: 'Froschstempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Frau Ente am Ufer',
      lines: [
        { speaker: 'Frau Ente', text: 'Es ist Laichzeit! Ich zähle jedes Jahr die Laichballen an der Echaz. Hilfst du mir?' },
        { speaker: 'Frau Ente', text: 'Grasfrösche legen ihre Eier in Ballen: wie ein Klumpen aus Gallerte mit schwarzen Punkten. Erdkröten legen lange Schnüre.' },
        { speaker: 'Frau Ente', text: 'Wir schauen nur und fassen nichts an. Frösche und Kröten stehen unter Schutz.' },
      ],
    },
    {
      id: 'suchen',
      kind: 'deed',
      title: 'Laichballen finden',
      after: ['auftrag'],
      lines: [{ speaker: 'Frau Ente', text: 'Irgendwo am Nordufer liegen fünf Ballen. Schnüre zählen wir heute nicht mit.' }],
      deed: { parts: ['ballen1', 'ballen2', 'ballen3', 'ballen4', 'ballen5'], unit: 'Laichballen', where: 'In Mutschelbach am Nordufer der Echaz, zwischen Entensteg und Mühle und ein Stück westlich davon.' },
      outro: [{ speaker: 'Frau Ente', text: 'Fünf Ballen, genau wie ich vermutet habe!' }],
    },
    {
      id: 'buch',
      kind: 'finale',
      title: 'Das Forscherbuch',
      after: ['suchen'],
      lines: [{ speaker: 'Frau Ente', text: 'Jetzt kommt alles ins Forscherbuch.' }],
      tasks: [
        {
          id: 'schnur',
          prompt: 'Wer legt seinen Laich in langen Schnüren ab?',
          answer: 'kroete',
          hint: 'Denk an das, was Frau Ente am Anfang erzählt hat.',
          wrong: { frosch: 'Der Grasfrosch legt Ballen.', molch: 'Molche legen ihre Eier einzeln, gern auf Blätter von Wasserpflanzen.' },
          options: [{ value: 'frosch', label: 'Grasfrosch' }, { value: 'kroete', label: 'Erdkröte' }, { value: 'molch', label: 'Molch' }],
        },
        {
          id: 'schluepft',
          prompt: 'Was schlüpft aus den Eiern?',
          answer: 'quappen',
          hint: 'Die Tiere leben zuerst nur im Wasser und haben einen Schwanz.',
          wrong: { frosch: 'Kleine Frösche entstehen erst später: Erst wachsen Hinterbeine, dann Vorderbeine, dann bildet sich der Schwanz zurück.' },
          options: [{ value: 'frosch', label: 'kleine Frösche' }, { value: 'quappen', label: 'Kaulquappen' }, { value: 'fische', label: 'kleine Fische' }],
        },
        { id: 'eier', prompt: 'Frau Ente rechnet mit ungefähr 2000 Eiern je Ballen. Wie viele Eier sind das bei 5 Ballen ungefähr?', answer: '10000', hint: 'Rechne 5 mal 2000.', wrong: { '2005': 'Nicht addieren: Jeder der 5 Ballen hat ungefähr 2000 Eier.' } },
      ],
      outro: [{ speaker: 'Frau Ente', text: 'Nur wenige davon werden große Frösche. Darum sind so viele Eier wichtig. Danke fürs Mitzählen!' }],
    },
  ],
};

export const POST_ERRAND: StoryChapter = {
  id: 'stadtpost',
  kind: 'errand',
  title: 'Post rund um den Brunnen',
  text: 'Trage Briefe aus und finde die Briefkästen nach Himmelsrichtungen.',
  giver: 'Briefträger Hase',
  learning: 'Himmelsrichtungen und Zwischenrichtungen auf der Karte',
  stamp: 'Poststempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Briefträger Hase',
      lines: [
        { speaker: 'Briefträger Hase', text: 'Hallo! Ich habe vier Briefe und nur zwei Pfoten. Trägst du sie für mich aus?' },
        { speaker: 'Briefträger Hase', text: 'Rund um den Marktbrunnen stehen acht Briefkästen. Auf jedem Brief steht, in welcher Richtung vom Brunnen aus sein Kasten steht.' },
        { speaker: 'Du', text: 'Norden ist auf meiner Karte oben. Los geht’s.' },
      ],
    },
    {
      id: 'austragen',
      kind: 'deed',
      title: 'Die Briefe austragen',
      after: ['auftrag'],
      lines: [{ speaker: 'Briefträger Hase', text: 'Nimm immer einen Brief. Stehst du am falschen Kasten, merkst du es gleich.' }],
      deed: { parts: ['maulwurf', 'specht', 'dachsin', 'kauz'], unit: 'Briefe', where: 'In Mutschelbach am Postkorb südwestlich vom Marktbrunnen: Brief nehmen und zum richtigen Kasten bringen.' },
      outro: [{ speaker: 'Briefträger Hase', text: 'Alle vier sind angekommen. Du hast einen guten Richtungssinn!' }],
    },
    {
      id: 'richtung',
      kind: 'finale',
      title: 'Die Windrose',
      after: ['austragen'],
      lines: [{ speaker: 'Briefträger Hase', text: 'Noch zwei Fragen für echte Briefträger.' }],
      tasks: [
        {
          id: 'gegenueber',
          prompt: 'Welche Richtung liegt dem Nordosten genau gegenüber?',
          answer: 'sw',
          hint: 'Gegenüber von Norden ist Süden, gegenüber von Osten ist Westen.',
          wrong: { so: 'Von Nordosten aus musst du beide Teile umdrehen, nicht nur einen.', nw: 'Von Nordosten aus musst du beide Teile umdrehen, nicht nur einen.' },
          options: [{ value: 'nw', label: 'Nordwesten' }, { value: 'so', label: 'Südosten' }, { value: 'sw', label: 'Südwesten' }],
        },
        {
          id: 'rechts',
          prompt: 'Du schaust nach Norden. Welche Richtung liegt rechts von dir?',
          answer: 'osten',
          hint: 'Schau auf die Karte: Norden ist oben. Was liegt rechts?',
          options: [{ value: 'westen', label: 'Westen' }, { value: 'osten', label: 'Osten' }, { value: 'sueden', label: 'Süden' }],
        },
      ],
      outro: [{ speaker: 'Briefträger Hase', text: 'Stimmt genau. Gute Wege, bis bald!' }],
    },
  ],
};

export const ERRAND_CHAPTERS: readonly StoryChapter[] = [FLOUR_ERRAND, CRATE_ERRAND, SPAWN_ERRAND, POST_ERRAND, ...ERRAND_CHAPTERS_2, ...ERRAND_CHAPTERS_3, ...ERRAND_CHAPTERS_4, ...ERRAND_CHAPTERS_5];
