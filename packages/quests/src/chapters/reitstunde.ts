// Questreihe „Reitstunde auf dem Gestüt“ (Pferde-Plan, 29.12.2026): das eigene Pferd kennenlernen, pflegen, reiten lernen.
// Schauplatz ist das Haupt- und Landgestüt Marbach, nachgestellt auf der Alb (`worlds/mutschelbach/src/pferd/marbach.ts`);
// die Figuren sind erfunden. Gezeigt wird sie nur mit dem Testzugang `?pferd=1` (`testOnly`).
// Die Taten meldet das Pferd selbst (`worlds/mutschelbach`), Kennungen wie in `PFERD_AUFTRAEGE`.

import type { StoryChapter, StoryLine } from '../story';

const luchs = (text: string): StoryLine => ({ speaker: 'Stallmeisterin Luchs', text });
const wo = 'Auf dem Gestüt Marbach, oben auf der Alb (Weltmenü „Zum Gestüt“).';

export const RIDING_CHAPTER: StoryChapter = {
  id: 'reitstunde',
  testOnly: true,
  title: 'Reitstunde auf dem Gestüt',
  text: 'Auf dem Gestüt wartet ein scheues Pferd auf dich. Lerne es kennen, pflege es und lerne reiten!',
  giver: 'Stallmeisterin Luchs',
  learning: 'Naturkunde: Körpersprache, Pflege und Gangarten der Pferde',
  stamp: 'Reitabzeichen',
  steps: [
    {
      id: 'hallo',
      kind: 'talk',
      title: 'Stallmeisterin Luchs begrüßen',
      lines: [
        luchs('Willkommen in Marbach! Hier oben auf der Alb leben unsere Pferde, und bei jedem Wetter gehen sie auf die Weide.'),
        luchs('Unser Gestüt ist das älteste Staatsgestüt in Deutschland. Die hellen Pferde auf der Koppel sind Araber.'),
        luchs('Siehst du das Pferd dort? Es kennt dich noch nicht. Geh ruhig hin, nicht rennen.'),
      ],
    },
    {
      id: 'kennen',
      kind: 'deed',
      title: 'Das Vertrauen gewinnen',
      after: ['hallo'],
      lines: [luchs('Biete ihm in Ruhe ein paar Äpfel an. Kennt ihr euch schon, dann geh einfach zu ihm.')],
      deed: { parts: ['vertraut'], unit: 'Freundschaft', where: wo },
      outro: [luchs('Schau, es schnuppert an deiner Hand. Jetzt vertraut es dir.')],
    },
    {
      id: 'ohren',
      kind: 'task',
      title: 'Die Sprache der Pferde',
      after: ['kennen'],
      lines: [luchs('Ein Pferd redet mit dem ganzen Körper. Bevor du es putzt, solltest du zwei Dinge wissen.')],
      tasks: [
        {
          id: 'ohren',
          prompt: 'Das Pferd legt die Ohren flach nach hinten an. Was sagt es damit?',
          answer: 'warnung',
          hint: 'Stell dir eine fauchende Katze vor. Ihre Ohren liegen auch flach.',
          options: [
            { value: 'freude', label: 'Ich freue mich, komm her.' },
            { value: 'warnung', label: 'Mir passt etwas nicht, halte Abstand.' },
            { value: 'schlaf', label: 'Ich schlafe gleich ein.' },
          ],
        },
        {
          id: 'seite',
          prompt: 'Von wo gehst du auf ein Pferd zu?',
          answer: 'vorn',
          hint: 'Das Pferd soll dich sehen können. Direkt hinter sich sieht es nichts.',
          options: [
            { value: 'hinten', label: 'Leise von hinten.' },
            { value: 'vorn', label: 'Schräg von vorn, so dass es mich sieht.' },
            { value: 'rennen', label: 'Schnell, von irgendwo.' },
          ],
        },
      ],
    },
    {
      id: 'pflege',
      kind: 'deed',
      title: 'Das Fell putzen',
      after: ['ohren'],
      lines: [luchs('Vor dem Reiten wird geputzt. Unter dem Sattel darf kein Schmutz sein, sonst scheuert er.')],
      deed: { parts: ['putzen'], unit: 'Fellpflege', where: wo },
      outro: [luchs('Das glänzt! Und deinem Pferd hat es gutgetan.')],
    },
    {
      id: 'gaenge',
      kind: 'deed',
      title: 'Schritt, Trab und Galopp reiten',
      after: ['pflege'],
      lines: [
        luchs('Steig auf und fang im Schritt an. Mit „Schneller“ geht es in den Trab, dann in den Kanter und in den Galopp.'),
        luchs('Reite Schritt, Trab und Galopp je ein Stück weit. Auf der Wiese habt ihr Platz.'),
      ],
      deed: { parts: ['schritt', 'trab', 'galopp'], unit: 'Gangarten', where: wo },
      outro: [luchs('Du sitzt schon richtig sicher.')],
    },
    {
      id: 'takt',
      kind: 'task',
      title: 'Den Takt heraushören',
      after: ['gaenge'],
      lines: [luchs('Jede Gangart klingt anders. Man zählt, wie oft die Hufe nacheinander aufsetzen.')],
      tasks: [
        {
          id: 'schritt',
          prompt: 'Im Schritt setzt jeder Huf einzeln auf. Wie viele Schläge hörst du, bis alle vier dran waren?',
          answer: '4',
          hint: 'Ein Pferd hat vier Beine, und jedes ist allein an der Reihe.',
        },
        {
          id: 'trab',
          prompt: 'Im Trab setzen immer zwei Hufe gleichzeitig auf, über Kreuz. Wie viele Schläge hörst du, bis alle vier dran waren?',
          answer: '2',
          hint: 'Vier Hufe, immer zu zweit.',
        },
        {
          id: 'galopp',
          prompt: 'Im Galopp kommt erst ein Huf, dann zwei gleichzeitig, dann der letzte. Wie viele Schläge sind das?',
          answer: '3',
          hint: 'Zähl die drei Teile aus dem Satz.',
        },
      ],
    },
    {
      id: 'sprung',
      kind: 'deed',
      title: 'Drei Sprünge wagen',
      after: ['takt'],
      lines: [luchs('Nun wird gesprungen. Nimm etwas Anlauf, drück „Sprung“ und geh in der Luft mit.')],
      deed: { parts: ['sprung-1', 'sprung-2', 'sprung-3'], unit: 'Sprünge', where: wo },
      outro: [luchs('Sauber gelandet, alle drei Male!')],
    },
    {
      id: 'pfiff',
      kind: 'deed',
      title: 'Dein Pferd herbeipfeifen',
      after: ['sprung'],
      lines: [luchs('Steig ab, geh ein paar Schritte fort und pfeif, mit der Taste H oder im Weltmenü mit „Pferd rufen“.')],
      deed: { parts: ['pfiff'], unit: 'Pfiff', where: wo },
      outro: [luchs('Es kommt gelaufen. Besser kann man es nicht zeigen.')],
    },
    {
      id: 'finale',
      kind: 'finale',
      title: 'Das Reitabzeichen',
      after: ['pfiff'],
      lines: [luchs('Eine Frage habe ich noch, dann bekommst du dein Reitabzeichen.')],
      tasks: [
        {
          id: 'bindung',
          prompt: 'Was macht ein Pferd und dich mit der Zeit zu Gefährten?',
          answer: 'zeit',
          hint: 'Denk an alles, was du heute für dein Pferd getan hast.',
          options: [
            { value: 'laut', label: 'Laut rufen, damit es gehorcht.' },
            { value: 'zeit', label: 'Gemeinsam reiten, es putzen und füttern.' },
            { value: 'schnell', label: 'Nur im Galopp reiten.' },
          ],
        },
      ],
      outro: [luchs('Hier ist dein Reitabzeichen. Komm oft vorbei: Je mehr ihr zusammen erlebt, desto enger wird eure Bindung.')],
    },
  ],
};
