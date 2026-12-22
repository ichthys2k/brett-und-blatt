/** Gegenüber als Daten: Grummel und Züge mit Gewicht und Wiederholgrenze. Kennungen wie in `buehne2d`. */
import type { OpponentDef, OpponentId } from './types';

export const OPPONENTS: Record<OpponentId, OpponentDef> = {
  mushroom: {
    id: 'mushroom',
    name: 'Grummelpilz',
    grummel: 34,
    look: 'Gedrungener Pilz mit rotbraunem, weiß getupftem Hut, verschränkten Ärmchen und tief hängenden Brauen.',
    moves: [
      { id: 'spore-huff', name: 'Sporenschnauben', weight: 4, maxInRow: 2, effects: [{ kind: 'grumble', amount: 7 }] },
      { id: 'sulk', name: 'Schmollen', weight: 2, maxInRow: 1, effects: [{ kind: 'calm', amount: 6 }, { kind: 'grumble', amount: 3 }] },
      { id: 'puff-up', name: 'Aufplustern', weight: 2, maxInRow: 1, effects: [{ kind: 'momentum', amount: 2 }] },
      { id: 'damp-mood', name: 'Miese Stimmung', weight: 1, maxInRow: 1, effects: [{ kind: 'grumble', amount: 3, all: true }] },
    ],
  },
  crow: {
    id: 'crow',
    name: 'Nörgelkrähe',
    grummel: 28,
    look: 'Zerzauste schwarzblaue Krähe mit offenem Schnabel, erhobenem Flügel und vorwurfsvollem Blick.',
    moves: [
      { id: 'caw-caw', name: 'Doppelkrächzen', weight: 3, maxInRow: 2, effects: [{ kind: 'grumble', amount: 3, times: 2 }] },
      { id: 'long-nag', name: 'Langes Nörgeln', weight: 3, maxInRow: 1, effects: [{ kind: 'grumble', amount: 9 }] },
      { id: 'interject', name: 'Dazwischenreden', weight: 2, maxInRow: 1, effects: [{ kind: 'distract', amount: 1 }, { kind: 'grumble', amount: 4 }] },
      { id: 'ruffle', name: 'Federn schütteln', weight: 2, maxInRow: 1, effects: [{ kind: 'calm', amount: 8 }] },
    ],
  },
  hedgehog: {
    id: 'hedgehog',
    name: 'Brummigel',
    grummel: 30,
    look: 'Kugelrunder Igel mit geringelter Nachtmütze, spitzer Nase und gesträubten braunen Stacheln.',
    moves: [
      { id: 'prickle', name: 'Stachelige Bemerkung', weight: 4, maxInRow: 2, effects: [{ kind: 'grumble', amount: 6 }] },
      { id: 'curl-up', name: 'Einrollen', weight: 2, maxInRow: 1, effects: [{ kind: 'calm', amount: 9 }] },
      { id: 'mutter', name: 'Vor sich hin brummen', weight: 3, maxInRow: 2, effects: [{ kind: 'grumble', amount: 4 }, { kind: 'calm', amount: 4 }] },
    ],
  },
  frog: {
    id: 'frog',
    name: 'Meckerfrosch',
    grummel: 26,
    look: 'Breiter grasgrüner Frosch mit Schmollmund, aufgeblasener gelber Kehle und Seerosenblatt als Hut.',
    moves: [
      { id: 'croak', name: 'Lautes Quaken', weight: 4, maxInRow: 2, effects: [{ kind: 'grumble', amount: 7 }] },
      { id: 'splash', name: 'Platschen', weight: 2, maxInRow: 1, effects: [{ kind: 'grumble', amount: 3, all: true }] },
      { id: 'blah-blah', name: 'Endlos quengeln', weight: 2, maxInRow: 1, effects: [{ kind: 'distract', amount: 1 }, { kind: 'grumble', amount: 3 }] },
    ],
  },
  goat: {
    id: 'goat',
    name: 'Zickige Ziege',
    grummel: 36,
    look: 'Struppige weiße Ziege mit krummen Hörnern, hochgezogener Braue und angeknabbertem Gänseblümchen im Maul.',
    moves: [
      { id: 'bleat', name: 'Meckern', weight: 4, maxInRow: 2, effects: [{ kind: 'grumble', amount: 7 }] },
      { id: 'stamp', name: 'Mit dem Huf stampfen', weight: 2, maxInRow: 1, effects: [{ kind: 'momentum', amount: 2 }, { kind: 'grumble', amount: 3 }] },
      { id: 'turn-away', name: 'Beleidigt wegdrehen', weight: 2, maxInRow: 1, effects: [{ kind: 'calm', amount: 10 }] },
    ],
  },
  badger: {
    id: 'badger',
    name: 'Morgenmuffel-Dachs',
    grummel: 40,
    look: 'Dachs im gestreiften Bademantel mit verstrubbeltem Kopf, halb geschlossenen Augen und dampfender Teetasse.',
    moves: [
      { id: 'grouch', name: 'Muffeln', weight: 4, maxInRow: 2, effects: [{ kind: 'grumble', amount: 7 }] },
      { id: 'big-sigh', name: 'Tiefer Seufzer', weight: 2, maxInRow: 1, effects: [{ kind: 'tire', amount: 1 }, { kind: 'grumble', amount: 3 }] },
      { id: 'sip-tea', name: 'Tee schlürfen', weight: 2, maxInRow: 1, effects: [{ kind: 'calm', amount: 7 }, { kind: 'momentum', amount: 1 }] },
    ],
  },
  squirrel: {
    id: 'squirrel',
    name: 'Knauserhörnchen',
    grummel: 24,
    look: 'Rotbraunes Eichhörnchen mit prallen Backen, riesigem buschigem Schwanz und fest umklammerter Haselnuss.',
    moves: [
      { id: 'chatter', name: 'Keckern', weight: 3, maxInRow: 2, effects: [{ kind: 'grumble', amount: 2, times: 3 }] },
      { id: 'mine', name: '„Alles meins!“', weight: 3, maxInRow: 1, effects: [{ kind: 'grumble', amount: 7 }] },
      { id: 'hoard', name: 'Nüsse horten', weight: 2, maxInRow: 1, effects: [{ kind: 'calm', amount: 8 }] },
    ],
  },
  owl: {
    id: 'owl',
    name: 'Besserwisser-Uhu',
    grummel: 80,
    look: 'Großer graubrauner Uhu mit runder Lesebrille, abstehenden Federohren und dickem Buch unterm Flügel.',
    moves: [
      { id: 'lecture', name: 'Langer Vortrag', weight: 3, maxInRow: 1, effects: [{ kind: 'grumble', amount: 5, all: true }] },
      { id: 'correct', name: 'Verbessern', weight: 3, maxInRow: 2, effects: [{ kind: 'grumble', amount: 11 }] },
      { id: 'quiz', name: 'Knifflige Frage', weight: 2, maxInRow: 1, effects: [{ kind: 'distract', amount: 2 }, { kind: 'grumble', amount: 6 }] },
      { id: 'page-turn', name: 'Nachschlagen', weight: 2, maxInRow: 1, effects: [{ kind: 'calm', amount: 10 }, { kind: 'momentum', amount: 2 }] },
    ],
  },
  'yawn-dragon': {
    id: 'yawn-dragon',
    name: 'Gähndrache',
    grummel: 120,
    look: 'Langer salbeigrüner Drache mit Zipfelmütze und riesigem Gähnmaul, den Schwanz um ein gesprenkeltes Ei geschlungen.',
    cycle: ['snort', 'great-yawn', 'tail-thump', 'doze', 'grumpy-puff'],
    moves: [
      { id: 'snort', name: 'Verschlafenes Schnauben', weight: 1, maxInRow: 1, effects: [{ kind: 'grumble', amount: 9 }] },
      { id: 'great-yawn', name: 'Riesengähnen', weight: 1, maxInRow: 1, effects: [{ kind: 'tire', amount: 1, all: true }, { kind: 'grumble', amount: 3, all: true }] },
      { id: 'tail-thump', name: 'Schwanzklopfen', weight: 1, maxInRow: 1, effects: [{ kind: 'grumble', amount: 7, all: true }] },
      { id: 'doze', name: 'Kurz wegdösen', weight: 1, maxInRow: 1, effects: [{ kind: 'calm', amount: 12 }, { kind: 'momentum', amount: 2 }] },
      { id: 'grumpy-puff', name: 'Mürrisches Rauchwölkchen', weight: 1, maxInRow: 1, effects: [{ kind: 'grumble', amount: 6, times: 2 }] },
    ],
  },
};

/** Gruppe, Grummel und Lärm je Spielerzahl (Index 0 = allein). Mit dem Bot abgestimmt. */
export const GROUPS: { opponents: OpponentId[]; grummelPercent: number; loudnessPercent: number }[] = [
  { opponents: ['mushroom', 'crow'], grummelPercent: 120, loudnessPercent: 135 },
  { opponents: ['mushroom', 'crow', 'mushroom'], grummelPercent: 170, loudnessPercent: 190 },
  { opponents: ['mushroom', 'crow', 'mushroom', 'crow'], grummelPercent: 190, loudnessPercent: 230 },
  { opponents: ['mushroom', 'crow', 'mushroom', 'crow', 'mushroom'], grummelPercent: 185, loudnessPercent: 260 },
];
