import type { Job } from '../types';

export const CHAPTER_8: readonly Job[] = [
  {
    id: 'platform', chapter: 8, title: 'Der Bahnsteig', giver: 'Otter Oskar', place: 'Neben dem Gleis',
    task: 'Der Zug hält, aber keiner kommt hinein, die Stufe ist zu hoch! Wir brauchen einen langen, erhöhten Bahnsteig.',
    hints: [
      'Der Bahnsteig soll höher liegen als die Wiese und trotzdem eben sein.',
      'Schütte auf der ganzen Länge auf. Dann gleichst du die Oberfläche aus, bis alles gleich hoch ist.',
    ],
    done: 'Bitte alle einsteigen! Das wollte ich schon immer rufen.',
    leaves: 'Bahnsteig mit Uhr',
    size: [21, 11], fall: 8,
    needs: [
      { kind: 'mound', area: [[3, 4], [17, 6]], height: 80, cells: 45 },
      { kind: 'flat', area: [[3, 4], [17, 6]], slack: 10 },
      { kind: 'goods', goods: { ashlar: 30, beam: 10 } },
    ],
  },
  {
    id: 'engine-shed', chapter: 8, title: 'Der Lokschuppen', giver: 'Baumeister Biber', place: 'Am Ende der Gleise',
    task: 'Eine Lok schläft nicht gern im Regen. Der Schuppen wird das größte Haus, das ich je gebaut habe. Und das Größte braucht den besten Boden.',
    hints: [
      'So eine große Fläche machst du am besten in Streifen.',
      'Mach zuerst einen Streifen ganz eben und richte alle anderen nach ihm.',
    ],
    done: 'Gute Nacht, liebe Lok. Morgen fährst du wieder.',
    leaves: 'Lokschuppen mit Tor',
    size: [17, 14], fall: 16,
    needs: [
      { kind: 'flat', area: [[2, 2], [14, 11]], slack: 10 },
      { kind: 'goods', goods: { brick: 60, glass: 16, beam: 12 } },
    ],
  },
  {
    id: 'engine-water', chapter: 8, title: 'Durst wie eine Lok', giver: 'Fährfrau Otti', place: 'An der Strecke auf der Alb',
    task: 'Eine Dampflok trinkt mehr als hundert Kühe. Aber hier oben versickert alles im Kalk! Wir brauchen ein tiefes Becken mit Lehmboden und eine Rinne von der Quelle.',
    hints: [
      'Lehm hält das Wasser. Er muss überall liegen, wo es nass wird.',
      'Grab das Becken tiefer als nötig und leg es ganz mit Lehm aus. Danach kommt die Rinne.',
    ],
    done: 'Zisch! Der Kessel ist voll. Volle Fahrt!',
    leaves: 'Wasserkran mit Becken',
    size: [16, 18], fall: 12,
    needs: [
      { kind: 'pool', at: [8, 13], depth: 150, cells: 12, lining: 'clay' },
      { kind: 'flow', from: [8, 1], to: [8, 8], depth: 50 },
      { kind: 'goods', goods: { iron: 12, board: 20 } },
    ],
  },
  {
    id: 'railway-feast', chapter: 8, title: 'Das große Bahnfest', giver: 'Baumeister Biber', place: 'Vor dem Bahnhof',
    task: 'Der erste Zug kommt! Alle sind eingeladen, vom Dorf bis zur Oberstadt. Wir brauchen den größten Festplatz, den es je gab.',
    hints: [
      'Du hast alles schon einmal gemacht: ebnen, pflanzen, liefern.',
      'Mach zuerst den Platz eben. Bäume an den Rand, dann Fleisch, Mutscheln und Tuch für die Fahnen.',
    ],
    done: 'Erinnerst du dich an die erste Hütte? Schau, was daraus geworden ist!',
    leaves: 'Festplatz mit Fahnen',
    size: [18, 16], fall: 10,
    needs: [
      { kind: 'flat', area: [[3, 3], [14, 12]], slack: 20 },
      { kind: 'trees', area: [[1, 1], [16, 14]], count: 12 },
      { kind: 'goods', goods: { meat: 30, mutschel: 60, cloth: 16 } },
    ],
  },
];
