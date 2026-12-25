// Drittes Kapitel (#2452): „Wer hat die Glocke versteckt?“, Deutsch Klasse 6, Niveau M (genau lesen, mit Textstellen belegen,
// Aussagen vergleichen, Gesehenes und Vermutetes trennen, Reihenfolge, Zeit- und Ortsangaben, Vorvergangenheit, Komma beim Relativsatz).
// Die Nacht: 18 Uhr Läuten · 20 Uhr Emmi sieht nur Dunkelheit · 21 Uhr Gans' Karren steht noch da, Mimi: die Glocke hängt noch, Sägen ·
// 22 Uhr Igel sieht den beladenen Karren · 5 Uhr Karren weg · 7 Uhr Turm leer. Baumeister Biber hat die Glocke wegen eines Risses im
// Balken geholt; sein Zettel liegt in Emmis Kobel. Jede Lösung steht im Text des Schritts. Spielbar ohne die anderen Kapitel.

import type { StoryChapter, StoryLine, StoryTask, StoryWhen } from '../story';

const say =
  (speaker: string) =>
  (text: string, when?: StoryWhen): StoryLine => ({ speaker, text, ...(when ? { when } : {}) });
const eule = say('Küsterin Eule');
const gans = say('Bäckerin Gans');
const igel = say('Herr Igel');
const emmi = say('Emmi Eichhorn');
const mimi = say('Maus Mimi');
const biber = say('Baumeister Biber');
const zettel = say('Auf dem Zettel');
const du = say('Du');

const TRACKS: StoryWhen = { choice: 'spur', is: 'raeder' };
const NOTE: StoryWhen = { choice: 'spur', is: 'zettel' };

/** Eine Aufgabe mit Auswahl: `[Kennung, Text]` je Antwort. */
const pick = (id: string, prompt: string, answer: string, options: readonly (readonly [string, string])[], hint: string, wrong?: Record<string, string>): StoryTask => ({
  id,
  prompt,
  answer,
  options: options.map(([value, label]) => ({ value, label })),
  hint,
  ...(wrong ? { wrong } : {}),
});

export const BELL_CHAPTER: StoryChapter = {
  id: 'glocke',
  title: 'Wer hat die Glocke versteckt?',
  text: 'Die Festglocke von Mutschelbach ist weg. Küsterin Eule, Bäckerin Gans, Herr Igel, Emmi Eichhorn und Maus Mimi haben etwas bemerkt. Lies genau!',
  giver: 'Küsterin Eule',
  learning: 'Deutsch 6: genau lesen, mit Textstellen belegen, Aussagen vergleichen, Reihenfolge, Zeit- und Ortsangaben',
  stamp: 'Glockenstempel',
  steps: [
    {
      id: 'auftrag',
      kind: 'talk',
      title: 'Mit Küsterin Eule reden',
      world: 'glocke:eule',
      lines: [
        eule('Huhu, gut, dass du kommst! Morgen ist unser Fest, und die Festglocke ist nicht im Turm.'),
        eule('Gestern um sechs Uhr abends habe ich sie noch geläutet. Heute früh um sieben war der Glockenturm leer.'),
        eule('Ich will niemanden beschuldigen. Wir sammeln erst, was wirklich passiert ist. Sieh dich an der Turmtür um.'),
      ],
    },
    {
      id: 'turm',
      kind: 'explore',
      title: 'Die Turmtür untersuchen',
      after: ['auftrag'],
      world: 'glocke:turm',
      lines: [
        du('Auf den Stufen liegen helle Holzspäne.'),
        du('Vom Turm führen zwei Radspuren weg, in Richtung Kirchweg.'),
        du('An der Tür steckt ein Reißnagel. Daran hängt bloß eine kleine Ecke Papier.'),
      ],
    },
    {
      id: 'zeit',
      kind: 'task',
      title: 'Zeit und Spuren ordnen',
      after: ['turm'],
      lines: [
        eule('Gestern um sechs Uhr abends habe ich die Glocke geläutet. Heute früh um sieben war der Turm leer.'),
        du('An der Turmtür habe ich gesehen: Holzspäne auf den Stufen, zwei Radspuren zum Kirchweg und eine Papierecke am Reißnagel.'),
      ],
      tasks: [
        pick(
          'wann',
          'Wann ist die Glocke verschwunden?',
          'nacht',
          [
            ['davor', 'vor gestern sechs Uhr abends'],
            ['nacht', 'zwischen gestern sechs Uhr abends und heute sieben Uhr früh'],
            ['danach', 'erst heute nach sieben Uhr'],
          ],
          'Lies den ersten Satz von Frau Eule: Wann war die Glocke noch da, und wann war sie schon weg?',
        ),
        pick(
          'gesehen',
          'Welcher Satz sagt nur, was man an der Tür wirklich sehen kann?',
          'spuren',
          [
            ['dieb', 'Ein Dieb hat die Glocke weggefahren.'],
            ['spuren', 'Vom Turm führen zwei Radspuren weg.'],
            ['bach', 'Die Glocke wurde zum Bach gebracht.'],
          ],
          'Eine Spur sieht man. Wer gefahren ist und wohin, ist erst einmal nur vermutet.',
        ),
      ],
      outro: [eule('Gut unterschieden! Bäckerin Gans ist vom Markt herübergekommen, und Herr Igel wartet auch. Befrage beide.')],
    },
    {
      id: 'gans',
      kind: 'task',
      title: 'Bäckerin Gans befragen',
      after: ['zeit'],
      lines: [
        gans('Mein Handkarren stand gestern um neun Uhr abends noch vor der Backstube. Dann bin ich schlafen gegangen.'),
        gans('Heute um fünf Uhr früh war er weg. Den hat bestimmt jemand gestohlen!'),
      ],
      tasks: [
        pick(
          'vermutung',
          'Welcher Satz von Gans ist nur eine Vermutung?',
          'dieb',
          [
            ['neun', 'Der Karren stand um neun Uhr abends vor der Backstube.'],
            ['weg', 'Um fünf Uhr früh war er weg.'],
            ['dieb', 'Den hat bestimmt jemand gestohlen.'],
          ],
          'Achte auf Wörter wie „bestimmt“. Was hat Gans selbst gesehen, und was denkt sie sich dazu?',
        ),
        pick(
          'wannteil',
          '„Mein Handkarren stand gestern um neun Uhr abends noch vor der Backstube.“ Welcher Teil ist die Zeitangabe (Frage: Wann?)?',
          'zeit',
          [
            ['wer', 'Mein Handkarren'],
            ['ort', 'vor der Backstube'],
            ['zeit', 'gestern um neun Uhr abends'],
          ],
          'Stell die Frage: „Wann stand der Karren da?“ Die Antwort darauf ist die Zeitangabe.',
          { ort: 'Das antwortet auf die Frage „Wo?“. Gesucht ist die Antwort auf „Wann?“.' },
        ),
      ],
      outro: [gans('Ach, wie du zuhörst! Mein Schnabel hätte das glatt durcheinandergebracht.')],
    },
    {
      id: 'igel',
      kind: 'task',
      title: 'Herrn Igel befragen',
      after: ['zeit'],
      lines: [
        igel('Gestern war ich noch spazieren. Gegen zehn Uhr abends rumpelte ein Karren auf dem Kirchweg an mir vorbei.'),
        igel('Darauf lag etwas Großes unter einem blauen Tuch. Wer ihn gezogen hat, konnte ich im Dunkeln nicht erkennen.'),
      ],
      tasks: [
        pick(
          'woteil',
          '„Gegen zehn Uhr abends rumpelte ein Karren auf dem Kirchweg an mir vorbei.“ Welcher Teil ist die Ortsangabe (Frage: Wo?)?',
          'weg',
          [
            ['weg', 'auf dem Kirchweg'],
            ['zeit', 'Gegen zehn Uhr abends'],
            ['wer', 'ein Karren'],
          ],
          'Stell die Frage: „Wo rumpelte der Karren?“',
          { zeit: 'Das antwortet auf die Frage „Wann?“. Gesucht ist die Antwort auf „Wo?“.' },
        ),
        pick(
          'weissnicht',
          'Was weiß Herr Igel nicht?',
          'zieher',
          [
            ['karren', 'dass ein Karren auf dem Kirchweg fuhr'],
            ['zieher', 'wer den Karren gezogen hat'],
            ['tuch', 'welche Farbe das Tuch hatte'],
          ],
          'Lies seinen letzten Satz noch einmal.',
        ),
      ],
      outro: [igel('Mehr weiß ich nicht, und dazuerfinden möchte ich nichts.')],
    },
    {
      id: 'emmi',
      kind: 'task',
      title: 'Emmi Eichhorn befragen',
      after: ['gans', 'igel'],
      lines: [
        emmi('Gestern um acht Uhr abends habe ich zum Turm geschaut. Hinter der Turmluke war alles dunkel.'),
        emmi('Also war die Glocke da schon weg!'),
        emmi('Ach ja: Heute früh habe ich vor dem Turm ein schönes Blatt Papier gefunden. Damit habe ich meinen Kobel ausgepolstert.'),
      ],
      tasks: [
        pick(
          'gesehen',
          'Was hat Emmi um acht Uhr wirklich gesehen?',
          'dunkel',
          [
            ['weg', 'dass die Glocke weg war'],
            ['holer', 'dass jemand die Glocke holte'],
            ['dunkel', 'dass es hinter der Turmluke dunkel war'],
          ],
          'Lies, was sie beim Schauen bemerkt hat. Der Satz mit „Also“ ist ihr eigener Schluss daraus.',
          { weg: 'Im Dunkeln kann man eine Glocke nicht sehen. Das hat Emmi sich nur gedacht.' },
        ),
      ],
      outro: [emmi('Hm, stimmt: Dunkel ist nicht dasselbe wie leer. Frag doch Maus Mimi, sie wohnt im Turm.')],
    },
    {
      id: 'mimi',
      kind: 'task',
      title: 'Maus Mimi zuhören',
      after: ['emmi'],
      lines: [
        emmi('Ich sage: Um acht Uhr war die Glocke schon weg.'),
        mimi('Um neun Uhr abends hing die Glocke noch.'),
        mimi('Ich hatte mich gerade an sie gekuschelt, als das Sägen anfing.'),
        mimi('Durch eine Ritze habe ich dann einen braunen Rücken gesehen. Und einen breiten, flachen Schwanz.'),
      ],
      tasks: [
        pick(
          'widerlegt',
          'Welcher Satz von Mimi zeigt, dass Emmi sich irrt?',
          'hing',
          [
            ['ruecken', 'Durch eine Ritze habe ich dann einen braunen Rücken gesehen.'],
            ['hing', 'Um neun Uhr abends hing die Glocke noch.'],
            ['saegen', 'Ich hatte mich gerade an sie gekuschelt, als das Sägen anfing.'],
          ],
          'Emmi sagt: Um acht war die Glocke weg. Welcher Satz nennt eine spätere Zeit, zu der die Glocke noch da war?',
        ),
        pick(
          'zuerst',
          '„Ich hatte mich gerade an sie gekuschelt, als das Sägen anfing.“ Was geschah zuerst?',
          'kuscheln',
          [
            ['saegen', 'Das Sägen fing an.'],
            ['kuscheln', 'Mimi kuschelte sich an die Glocke.'],
            ['schwanz', 'Mimi sah den Schwanz.'],
          ],
          '„Hatte … gekuschelt“ ist die Vorvergangenheit (Plusquamperfekt). Sie erzählt, was schon vorher geschehen war.',
        ),
      ],
      outro: [mimi('Siehst du? Ich bin zwar klein, aber ich habe genau hingehört.')],
    },
    {
      id: 'plan',
      kind: 'talk',
      title: 'Aussuchen, welche Spur du verfolgst',
      after: ['mimi'],
      lines: [eule('Du hast viel gesammelt. Zwei Dinge können wir uns noch ansehen, du entscheidest.')],
      choice: {
        id: 'spur',
        question: 'Womit machst du weiter?',
        options: [
          { value: 'raeder', label: 'Den Radspuren folgen', reply: 'Geh den Kirchweg entlang und schau, wo die Spuren enden.' },
          { value: 'zettel', label: 'Emmis Blatt Papier ansehen', reply: 'Emmi holt es aus dem Kobel. Geh zu ihr.' },
        ],
      },
    },
    {
      id: 'raeder',
      kind: 'task',
      title: 'Den Radspuren folgen',
      after: ['plan'],
      when: TRACKS,
      lines: [
        igel('Denk an gestern Abend: Auf dem Karren lag etwas Großes unter einem blauen Tuch.'),
        du('Die Radspuren enden vor Bibers Werkschuppen. Davor steht ein Handkarren voller Mehlstaub.'),
        du('Drinnen liegt etwas Großes unter einem blauen Tuch. Daneben liegen helle Holzspäne.'),
        du('Hinter dem Schuppen schnarcht jemand.'),
      ],
      tasks: [
        pick(
          'passt',
          'Welche Beobachtung passt zu dem, was Herr Igel gesehen hat?',
          'tuch',
          [
            ['schnarchen', 'Hinter dem Schuppen schnarcht jemand.'],
            ['spaene', 'Daneben liegen helle Holzspäne.'],
            ['tuch', 'Drinnen liegt etwas Großes unter einem blauen Tuch.'],
          ],
          'Herr Igel hat etwas auf dem Karren gesehen. Lies noch einmal, was das war.',
        ),
        pick(
          'offen',
          'Was weißt du noch nicht sicher?',
          'glocke',
          [
            ['glocke', 'Unter dem Tuch liegt die Glocke.'],
            ['karren', 'Vor dem Schuppen steht ein Handkarren.'],
            ['ende', 'Die Radspuren enden vor dem Schuppen.'],
          ],
          'Was davon hast du noch nicht mit eigenen Augen gesehen?',
        ),
      ],
      outro: [du('Behutsam hebst du einen Zipfel vom Tuch. Es glänzt golden: die Festglocke!'), eule('Huhu, sie ist heil! Komm, wir setzen die Nacht zusammen.')],
    },
    {
      id: 'zettel',
      kind: 'task',
      title: 'Den Zettel aus dem Kobel lesen',
      after: ['plan'],
      when: NOTE,
      lines: [
        emmi('Hier ist das Blatt. Oben fehlt eine kleine Ecke.'),
        zettel('„Liebe Eule, der Balken, an dem die Glocke hängt, hat einen Riss.'),
        zettel('Damit sie beim Fest nicht herunterfällt, nehme ich sie heute Nacht mit.'),
        zettel('Morgen Mittag hängt sie wieder. Gruß, B.“'),
      ],
      tasks: [
        pick(
          'warum',
          'Warum wurde die Glocke abgehängt?',
          'sicher',
          [
            ['klang', 'weil sie nicht mehr schön klingt'],
            ['sicher', 'damit sie beim Fest nicht herunterfällt'],
            ['still', 'damit am Morgen niemand geweckt wird'],
          ],
          'Such im Zettel den Satz, der mit „Damit“ beginnt.',
        ),
        pick(
          'komma',
          'Frau Eule will es allen erzählen. In welchem Satz stehen die Kommas richtig?',
          'richtig',
          [
            ['frueh', 'Die Glocke die, wir alle gern hören hängt bald wieder im Turm.'],
            ['spaet', 'Die Glocke, die wir alle gern hören hängt, bald wieder im Turm.'],
            ['richtig', 'Die Glocke, die wir alle gern hören, hängt bald wieder im Turm.'],
          ],
          '„Die wir alle gern hören“ beschreibt die Glocke. So ein Relativsatz mitten im Satz bekommt vorne und hinten ein Komma.',
        ),
      ],
      outro: [du('Die fehlende Ecke passt genau zu dem Papierrest am Reißnagel. Der Zettel hing an der Turmtür.'), eule('Komm, wir setzen die Nacht zusammen.')],
    },
    {
      id: 'folge',
      kind: 'task',
      title: 'Die Nacht in die Reihe bringen',
      afterAny: ['raeder', 'zettel'],
      lines: [
        igel('Gegen zehn Uhr abends rumpelte der beladene Karren auf dem Kirchweg.'),
        eule('Um sieben Uhr früh fand ich den Turm leer.'),
        mimi('Um neun Uhr abends hing die Glocke noch. Dann fing das Sägen an.'),
      ],
      tasks: [
        pick(
          'reihe',
          'Welche Reihenfolge stimmt?',
          'saegen',
          [
            ['karren', 'Karren auf dem Kirchweg, dann Sägen im Turm, dann leerer Turm am Morgen'],
            ['saegen', 'Sägen im Turm, dann Karren auf dem Kirchweg, dann leerer Turm am Morgen'],
            ['morgen', 'Sägen im Turm, dann leerer Turm am Morgen, dann Karren auf dem Kirchweg'],
          ],
          'Die Sätze stehen oben durcheinander. Ordne sie nach den Uhrzeiten.',
        ),
      ],
      outro: [eule('So passt alles zusammen. Jetzt fehlt bloß der Name. Geh zu Bibers Werkschuppen.')],
    },
    {
      id: 'finale',
      kind: 'finale',
      title: 'Den Fall aufklären',
      after: ['folge'],
      lines: [
        du('Der Zettel ist nur mit „B.“ unterschrieben. Das kann Bäckerin Gans heißen oder Baumeister Biber.', NOTE),
        gans('Mein Handkarren war heute früh um fünf Uhr weg.'),
        igel('Wer den Karren gezogen hat, habe ich nicht erkannt.'),
        mimi('Im Turm habe ich einen braunen Rücken gesehen. Und einen breiten, flachen Schwanz.'),
      ],
      tasks: [
        pick(
          'wer',
          'Wer hat die Glocke aus dem Turm geholt?',
          'biber',
          [
            ['gans', 'Bäckerin Gans'],
            ['emmi', 'Emmi Eichhorn'],
            ['biber', 'Baumeister Biber'],
            ['igel', 'Herr Igel'],
          ],
          'Lies, was Mimi durch die Ritze gesehen hat. Wer sieht so aus?',
          {
            gans: 'Gans ist weiß. Mimi hat aber etwas Braunes gesehen. Lies noch einmal genau.',
            emmi: 'Emmi ist zwar rotbraun, aber ihr Schwanz ist buschig. Mimi sagt etwas anderes.',
            igel: 'Herr Igel hat Stacheln und fast keinen Schwanz. Lies noch einmal Mimi.',
          },
        ),
        pick(
          'beleg',
          'Welcher Satz ist dafür der beste Beleg?',
          'schwanz',
          [
            ['karren', 'Gans’ Handkarren war früh um fünf Uhr weg.'],
            ['schwanz', 'Mimi sah im Turm einen breiten, flachen Schwanz.'],
            ['dunkel', 'Herr Igel hat im Dunkeln niemanden erkannt.'],
          ],
          'Ein Beleg muss auf genau eine Person zeigen. Welcher Satz beschreibt, wie jemand aussieht?',
        ),
      ],
      outro: [
        biber('Guten Morgen! Ja, das war ich. Der Balken hatte einen Riss, und die Glocke sollte niemandem auf den Kopf fallen.'),
        biber('Ich habe dir doch einen Zettel an die Tür gesteckt, Eule!', TRACKS),
        emmi('Oh … mein schönes Blatt Papier!', TRACKS),
        biber('Mein Zettel! Der Wind muss ihn von der Tür gerissen haben.', NOTE),
        biber('Das Tuch liegt darüber, damit kein Sägemehl auf die Glocke fällt. Deinen Karren habe ich geliehen, Gans. Du hast schon geschlafen.'),
        gans('Beim nächsten Mal weckst du mich!'),
        eule('Versteckt hat sie also niemand, um uns zu ärgern. Jemand hat auf uns aufgepasst. Heute Mittag läuten wir wieder!'),
      ],
    },
    {
      id: 'besuch',
      kind: 'revisit',
      title: 'Noch einmal bei Frau Eule vorbeischauen',
      after: ['finale'],
      daysAfter: 7,
      waiting: 'Frau Eule hat später noch eine Frage an dich. Schau nach einer Woche wieder vorbei.',
      lines: [
        eule('Schön, dass du da bist! Die Glocke hat zum Fest herrlich geklungen.'),
        biber('Gestern habe ich den neuen Balken geprüft. Er hält. Vielleicht streiche ich ihn im Frühling.'),
      ],
      tasks: [
        pick(
          'sicher',
          'Was steht noch nicht fest?',
          'farbe',
          [
            ['halt', 'dass der neue Balken hält'],
            ['farbe', 'ob Biber den Balken im Frühling streicht'],
            ['pruefung', 'dass Biber den Balken geprüft hat'],
          ],
          'Such das Wort, mit dem Biber zeigt, dass er noch nicht sicher ist.',
        ),
      ],
      outro: [eule('„Vielleicht“ hast du gleich entdeckt. So liest eine richtige Spürnase!')],
    },
  ],
};
