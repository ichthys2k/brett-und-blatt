/*
 * Die Aufträge in der Stadt (#2452) als Daten: wer sie vergibt, welche Dinge wo liegen und was wohin gehört. Die Geschichte
 * dazu (Dialoge, Aufgaben) ist das Kapitel mit derselben Kennung in `packages/quests/src/chapters/auftraege.ts`; die
 * Teile (`teil` bzw. die Kennung eines Dings) sind dort `deed.parts`. Neue Aufträge: hier ein Eintrag, dort ein Kapitel.
 * Rein, ohne three und DOM. Norden ist −z, Osten +x; der Marktbrunnen steht bei (0, 0).
 */
import type { KlotzFigur } from './ui/figurenKloetze';

export type Ortspunkt = readonly [x: number, z: number];

export interface AuftragsDing {
  id: string;
  name: string;
  /** Aufschrift, die man in der Welt liest. */
  schild?: string;
  platz: Ortspunkt;
}

export interface AuftragsSack extends AuftragsDing {
  /** Gewicht bzw. Länge in der kleinsten Einheit der Mechanik (kg bzw. Achtelmeter). */
  wert: number;
}

export interface AuftragsKiste extends AuftragsDing {
  /** Wohin es gehört (Kennung eines Ziels). */
  ziel: string;
  /** Was die Tafel des Dings sagt. */
  text: string;
  /** Hinweis, wenn es am falschen Ziel abgelegt werden soll. */
  falsch: string;
}

export interface AuftragsBestimmung extends AuftragsDing {
  teil: string;
  bild: 'reh' | 'sau' | 'fuchs' | 'dachs' | 'hase' | 'winkel45' | 'winkel90' | 'winkel135';
  text: string;
  /** Antworten; `hinweis` sagt, was falsch war (nur bei den falschen), `richtig` genau eine. */
  antworten: readonly { label: string; richtig?: true; hinweis?: string }[];
  /** Meldung nach der richtigen Antwort. */
  lob: string;
}

export interface AuftragsStrecke {
  teil: string;
  name: string;
  start: Ortspunkt;
  ziel: Ortspunkt;
}

export interface AuftragsBeet extends AuftragsDing {
  teil: string;
  pflanze: string;
  kg: number;
}

export interface AuftragsFund extends AuftragsDing {
  art: 'ballen' | 'schnur';
  /** Teil der Tat; ohne ist der Fund eine falsche Fährte. */
  teil?: string;
  /** Was beim Ansehen gesagt wird. */
  text: string;
}

export interface AuftragsZiel {
  id: string;
  name: string;
  schild?: string;
  platz: Ortspunkt;
  /** Himmelsrichtung vom Marktbrunnen aus, in Worten; ein Ausweichplatz bleibt in dieser Richtung. */
  richtung?: string;
}

export interface Fuhre {
  teil: string;
  wert: number;
  /** Wie viele Dinge es sein sollen. */
  anzahl?: number;
}

export type AuftragsMechanik =
  | {
      art: 'laden';
      look: 'sack' | 'stamm';
      /** `kg`: Gewicht in Kilogramm; `m8`: Länge in Achtelmetern. */
      einheit: 'kg' | 'm8';
      ziel: AuftragsZiel;
      dinge: readonly AuftragsSack[];
      fuhren: readonly Fuhre[];
    }
  | { art: 'bestimmen'; funde: readonly AuftragsBestimmung[]; /** Teile, die ein anderes System meldet. */ extern?: readonly { teil: string; ausloeser: 'bahn' }[] }
  | { art: 'reihenfolge'; stationen: readonly (AuftragsZiel & { teil: string; text: string })[] }
  | { art: 'messen'; strecken: readonly AuftragsStrecke[] }
  | { art: 'ernte'; beete: readonly AuftragsBeet[]; waage: AuftragsZiel; teil: string }
  /** Ein vorhandenes System (Boot, Glockenlauf) meldet die Teile; die Welt braucht nur die Person. */
  /** `boden`: dieselben Teile (mit ihren Buchstaben) zum Einsammeln zu ebener Erde, als zweiter Weg ohne das andere System. */
  | { art: 'extern'; ausloeser: 'boot' | 'rast'; teile: readonly string[]; buchstaben?: string; boden?: readonly { id: string; teil: string; platz: Ortspunkt }[] }
  | { art: 'sortieren'; look: 'kiste' | 'brief'; ziellook: 'stand' | 'briefkasten'; dinge: readonly AuftragsKiste[]; ziele: readonly AuftragsZiel[] }
  | { art: 'suchen'; funde: readonly AuftragsFund[] };

export interface AuftragsDaten {
  /** Kennung des Kapitels und zugleich Ankunfts-Kennung (`?ziel=…`). */
  id: string;
  titel: string;
  hinweis: string;
  /** Hier kommt man an: x, z, Blickrichtung (π: nach Süden, 0: nach Norden). */
  ankunft: readonly [number, number, number];
  geber: { name: string; figur: KlotzFigur; platz: Ortspunkt };
  mechanik: AuftragsMechanik;
}

const sack = (kg: number, schild: string, i: number): AuftragsSack => ({ id: `sack${kg}`, name: `Mehlsack ${schild}`, schild, wert: kg, platz: [100.5 + i * 2.3, 262] });

const stamm = (id: string, achtel: number, schild: string, i: number): AuftragsSack => ({ id, name: `Stamm ${schild}`, schild, wert: achtel, platz: [-80 + i * 2.6, 246] });

const spur = (id: string, bild: AuftragsBestimmung['bild'], x: number, z: number, text: string, richtig: string, lob: string, falsch: Record<string, string>): AuftragsBestimmung => ({
  id,
  teil: id,
  name: 'Eine Spur im Sand',
  bild,
  platz: [x, z],
  text,
  lob,
  antworten: ['Reh', 'Wildschwein', 'Fuchs', 'Dachs', 'Feldhase'].map((label) => (label === richtig ? { label, richtig: true as const } : { label, hinweis: falsch[label] ?? falsch['']! })),
});

const winkel = (grad: 45 | 90 | 135, x: number, z: number): AuftragsBestimmung => ({
  id: `winkel${grad}`,
  teil: `winkel${grad}`,
  name: 'Ein Holzwinkel',
  bild: `winkel${grad}` as AuftragsBestimmung['bild'],
  platz: [x, z],
  text: 'Wie weit sind die beiden Latten geöffnet? Schätz den Winkel.',
  lob: `Gut geschätzt: Das sind ${grad}°.`,
  antworten: [45, 90, 135].map((n) =>
    n === grad
      ? { label: `${n}°`, richtig: true as const }
      : { label: `${n}°`, hinweis: n > grad ? `${n}° wäre weiter offen. Vergleiche mit einer Heftecke: Die hat 90°.` : `${n}° wäre enger. Vergleiche mit einer Heftecke: Die hat 90°.` },
  ),
});

const beet = (n: number, pflanze: string, kg: number, x: number, z: number): AuftragsBeet => ({ id: `beet${n}`, teil: `beet${n}`, name: `Beet mit ${pflanze}`, schild: pflanze, pflanze, kg, platz: [x, z] });

const ort = (teil: string, name: string, x: number, z: number, text: string): AuftragsZiel & { teil: string; text: string } => ({ id: teil, teil, name: `Tafel ${name}`, schild: name, platz: [x, z], text });

const kiste = (id: string, wort: string, ziel: string, falsch: string, platz: Ortspunkt): AuftragsKiste => ({ id, name: `Kiste „${wort}“`, schild: wort, ziel, platz, falsch, text: 'Zu welchem Stand gehört dieses Wort?' });

const NOMEN = 'Probier „der“, „die“ oder „das“ davor.';
const VERB = 'Probier „ich …“ oder „wir …“: Kann man das tun?';
const ADJEKTIV = 'Probier „Jemand ist …“ oder „Etwas ist …“: Sagt das Wort, wie jemand oder etwas ist?';

const brief = (id: string, wer: string, richtung: string, ziel: string, i: number): AuftragsKiste => ({
  id,
  name: `Brief an ${wer}`,
  schild: wer,
  ziel,
  platz: [-12.5 + i * 2.3, 10.8],
  text: `Auf dem Umschlag steht: „An ${wer}. Briefkasten im ${richtung} vom Marktbrunnen.“`,
  falsch: `Der Brief soll in den ${richtung}.`,
});

const kasten = (id: string, richtung: string, x: number, z: number): AuftragsZiel => ({ id, name: 'Briefkasten', richtung, platz: [x, z] });

const ballen = (n: number, x: number, z: number): AuftragsFund => ({ id: `ballen${n}`, teil: `ballen${n}`, name: 'Laich im Wasser', art: 'ballen', platz: [x, z], text: 'Ein Klumpen aus Gallerte mit vielen schwarzen Punkten. Was ist das?' });
const schnur = (n: number, x: number, z: number): AuftragsFund => ({ id: `schnur${n}`, name: 'Laich im Wasser', art: 'schnur', platz: [x, z], text: 'Lange Schnüre, um Wasserpflanzen gewickelt. Was ist das?' });

export const AUFTRAEGE: readonly AuftragsDaten[] = [
  {
    id: 'mehlsaecke',
    titel: 'Mehlsäcke für den Müller',
    hinweis: 'Zu Müller Dachs oberhalb der Mühle',
    ankunft: [110, 257, Math.PI],
    geber: { name: 'Müller Dachs', figur: 'dachs', platz: [116, 265] },
    mechanik: {
      art: 'laden',
      look: 'sack',
      einheit: 'kg',
      ziel: { id: 'karren', name: 'Mehlkarren', platz: [108, 268] },
      dinge: [sack(10, '10 kg', 0), sack(25, '25 kg', 1), sack(30, '0,03 t', 2), sack(15, '15 000 g', 3), sack(45, '45 kg', 4), sack(20, '20 kg', 5)],
      fuhren: [
        { teil: 'fuhre1', wert: 75 },
        { teil: 'fuhre2', wert: 100, anzahl: 4 },
      ],
    },
  },
  {
    id: 'wortkisten',
    titel: 'Kisten auf dem Markt',
    hinweis: 'Zu Händlerin Maus nordwestlich vom Brunnen, hinter dem Rathaus',
    ankunft: [-15, -10, Math.PI / 2],
    geber: { name: 'Händlerin Maus', figur: 'maus', platz: [-22, -9] },
    mechanik: {
      art: 'sortieren',
      look: 'kiste',
      ziellook: 'stand',
      ziele: [
        { id: 'nomen', name: 'Stand für Nomen', schild: 'NOMEN', platz: [-27, -13] },
        { id: 'verben', name: 'Stand für Verben', schild: 'VERBEN', platz: [-22, -13] },
        { id: 'adjektive', name: 'Stand für Adjektive', schild: 'ADJEKTIVE', platz: [-17, -13] },
      ],
      dinge: [
        kiste('freude', 'FREUDE', 'nomen', NOMEN, [-30, -10]),
        kiste('mutig', 'MUTIG', 'adjektive', ADJEKTIV, [-27.5, -9.3]),
        kiste('kichern', 'KICHERN', 'verben', VERB, [-24.5, -9.5]),
        kiste('bruecke', 'BRÜCKE', 'nomen', NOMEN, [-19, -9.5]),
        kiste('klebrig', 'KLEBRIG', 'adjektive', ADJEKTIV, [-16.5, -9]),
        kiste('fluestern', 'FLÜSTERN', 'verben', VERB, [-14, -10.5]),
      ],
    },
  },
  {
    id: 'froschlaich',
    titel: 'Froschlaich zählen',
    hinweis: 'Zu Frau Ente ans Ufer der Echaz',
    ankunft: [50, 263, Math.PI],
    geber: { name: 'Frau Ente', figur: 'ente', platz: [50, 269] },
    mechanik: {
      art: 'suchen',
      // z ist hier gleichgültig: Funde liegen immer am Ufer bei ihrem x.
      funde: [ballen(1, 14, 0), ballen(2, 20, 0), schnur(1, 29, 0), ballen(3, 55, 0), schnur(2, 67, 0), ballen(4, 80, 0), schnur(3, 90, 0), ballen(5, 100, 0)],
    },
  },
  {
    id: 'stadtpost',
    titel: 'Post rund um den Brunnen',
    hinweis: 'Zu Briefträger Hase südwestlich vom Brunnen',
    ankunft: [-9, 6, Math.PI],
    geber: { name: 'Briefträger Hase', figur: 'hase', platz: [-8, 13.5] },
    mechanik: {
      art: 'sortieren',
      look: 'brief',
      ziellook: 'briefkasten',
      ziele: [
        kasten('n', 'Norden', 0, -18),
        kasten('no', 'Nordosten', 12.5, -12.5),
        kasten('o', 'Osten', 17, 0),
        kasten('so', 'Südosten', 12.5, 12.5),
        kasten('s', 'Süden', 0, 17),
        kasten('sw', 'Südwesten', -13.5, 13.5),
        kasten('w', 'Westen', -7.5, 0),
        kasten('nw', 'Nordwesten', -11.5, -11.5),
      ],
      dinge: [brief('maulwurf', 'Familie Maulwurf', 'Nordosten', 'no', 0), brief('specht', 'Herrn Specht', 'Südwesten', 'sw', 1), brief('dachsin', 'Frau Dachsin', 'Westen', 'w', 2), brief('kauz', 'Opa Kauz', 'Südosten', 'so', 3)],
    },
  },
  {
    id: 'holzbiber',
    titel: 'Holz für die Biberin',
    hinweis: 'Zu Biberin Berta in die Echaz-Auen',
    ankunft: [-70, 236, Math.PI],
    geber: { name: 'Biberin Berta', figur: 'biber', platz: [-70, 244] },
    mechanik: {
      art: 'laden',
      look: 'stamm',
      einheit: 'm8',
      ziel: { id: 'damm', name: 'Dammstück', platz: [-72, 253] },
      dinge: [stamm('halb', 4, '1/2 m', 0), stamm('viertel', 2, '1/4 m', 1), stamm('dreiviertel', 6, '3/4 m', 2), stamm('achtel', 1, '1/8 m', 3), stamm('dreiachtel', 3, '3/8 m', 4), stamm('fuenfachtel', 5, '5/8 m', 5)],
      fuhren: [
        { teil: 'stueck1', wert: 8 },
        { teil: 'stueck2', wert: 12, anzahl: 3 },
      ],
    },
  },
  {
    id: 'faehrdienst',
    titel: 'Fährdienst auf der Echaz',
    hinweis: 'Zu Fährfrau Otti an den Entensteg',
    ankunft: [36, 262, Math.PI],
    geber: { name: 'Fährfrau Otti', figur: 'otter', platz: [36, 270] },
    mechanik: { art: 'extern', ausloeser: 'boot', teile: ['fahrt'] },
  },
  {
    id: 'schrittmass',
    titel: 'Schrittmaß',
    hinweis: 'Zu Landvermesserin Fuchs auf die Streuobstwiese',
    ankunft: [128, 66, Math.PI],
    geber: { name: 'Landvermesserin Fuchs', figur: 'fuchs', platz: [128, 74] },
    mechanik: {
      art: 'messen',
      strecken: [
        { teil: 'strecke1', name: 'Strecke 1', start: [132, 76], ziel: [144, 76] },
        { teil: 'strecke2', name: 'Strecke 2', start: [132, 84], ziel: [150, 84] },
        { teil: 'strecke3', name: 'Strecke 3', start: [152, 74], ziel: [152, 98] },
      ],
    },
  },
  {
    id: 'botschaft',
    titel: 'Botschaft am Glockenlauf',
    hinweis: 'Zu Spatz Sprosse an den Start des Glockenlaufs',
    ankunft: [14, -17, -Math.PI / 2],
    geber: { name: 'Spatz Sprosse', figur: 'spatz', platz: [16, -15] },
    mechanik: {
      art: 'extern',
      ausloeser: 'rast',
      teile: ['rast1', 'rast2', 'rast3', 'rast4'],
      buchstaben: 'BELL',
      // Zu ebener Erde südlich vom Glockengerüst, abseits der Bahnen; von Süden gesehen liest man von links nach rechts.
      boden: [15, 18, 21, 24].map((x, i) => ({ id: `boden${i + 1}`, teil: `rast${i + 1}`, platz: [x, -44] as const })),
    },
  },
  {
    id: 'echazweg',
    titel: 'Die Echaz entlang',
    hinweis: 'Zu Reiher Rudi bei der Echazbrücke',
    ankunft: [-10, 244, Math.PI],
    geber: { name: 'Reiher Rudi', figur: 'reiher', platz: [-10, 251] },
    mechanik: {
      art: 'reihenfolge',
      stationen: [
        ort('lichtenstein', 'LICHTENSTEIN', 280, 950, 'Lichtenstein am Albtrauf. Ganz in der Nähe, bei Honau, entspringt die Echaz.'),
        ort('pfullingen', 'PFULLINGEN', 160, 375, 'Pfullingen liegt am Fuß der Schwäbischen Alb, flussaufwärts von Reutlingen.'),
        ort('reutlingen', 'REUTLINGEN', 9, 251, 'Die Echaz fließt durch Reutlingen und den Stadtteil Betzingen.'),
        ort('wannweil', 'WANNWEIL', -622, -213, 'Wannweil liegt an der Echaz, flussabwärts von Reutlingen.'),
        ort('muendung', 'MÜNDUNG', -575, -478, 'Bei Kirchentellinsfurt mündet die Echaz in den Neckar. Hier endet ihr Weg.'),
      ],
    },
  },
  {
    id: 'spuren',
    titel: 'Spuren im Wald',
    hinweis: 'Zu Specht Pauli in den Buchenwald',
    ankunft: [-224, -164, Math.PI],
    geber: { name: 'Specht Pauli', figur: 'specht', platz: [-224, -158] },
    mechanik: {
      art: 'bestimmen',
      funde: [
        spur('spur-reh', 'reh', -232, -154, 'Zwei schmale Hufschalen, vorne spitz. Daneben noch mehr davon.', 'Reh', 'Richtig: Das Reh hat zwei schmale, spitze Schalen.', {
          Wildschwein: 'Beim Wildschwein sieht man oft noch zwei kleine Punkte hinter den Schalen. Hier sind es nur zwei schmale Spitzen.',
          '': 'Zwei Hufschalen: Das ist keine Pfote mit Zehen.',
        }),
        spur('spur-sau', 'sau', -214, -168, 'Zwei breite Hufschalen und dahinter, etwas weiter außen, zwei kleine Abdrücke.', 'Wildschwein', 'Richtig: Die zwei kleinen Abdrücke dahinter sind die Afterklauen des Wildschweins.', {
          Reh: 'Beim Reh sieht man meist nur die zwei spitzen Schalen. Hier sind noch zwei kleine Abdrücke dahinter.',
          '': 'Schau auf die Form: Hufschalen, keine Zehen mit Krallen.',
        }),
        spur('spur-fuchs', 'fuchs', -236, -170, 'Eine schmale, ovale Pfote mit vier Zehen und Krallen. Die Abdrücke liegen wie an einer Schnur hintereinander.', 'Fuchs', 'Richtig: Vier Zehen, schmal und in einer Linie, so läuft der Fuchs.', {
          Dachs: 'Der Dachs hinterlässt fünf Zehen und eine breite Pfote. Zähle noch einmal.',
          '': 'Zähle die Zehen: Es sind vier, dazu Krallen.',
        }),
        spur('spur-dachs', 'dachs', -217, -148, 'Eine breite Pfote mit fünf Zehen und langen Krallen.', 'Dachs', 'Richtig: Fünf Zehen mit langen Krallen. Der Dachs gräbt damit.', {
          Fuchs: 'Beim Fuchs sieht man im Abdruck nur vier Zehen, und die Pfote ist schmal.',
          '': 'Zähle die Zehen: Es sind fünf.',
        }),
        spur('spur-hase', 'hase', -220, -178, 'Zwei große längliche Abdrücke nebeneinander, dahinter zwei kleine hintereinander.', 'Feldhase', 'Richtig: Beim Hoppeln setzt der Hase die großen Hinterpfoten vor die Vorderpfoten.', {
          '': 'Die zwei großen Abdrücke liegen vorne: So hoppelt nur einer von ihnen.',
        }),
      ],
    },
  },
  {
    id: 'winkelbahn',
    titel: 'Winkelbahn',
    hinweis: 'Zu Maulwurf Mats in den Minigolf-Park',
    ankunft: [-14, -66, Math.PI],
    geber: { name: 'Maulwurf Mats', figur: 'maulwurf', platz: [-16, -63] },
    mechanik: {
      art: 'bestimmen',
      extern: [{ teil: 'bahn', ausloeser: 'bahn' }],
      funde: [winkel(45, -18, -67), winkel(90, -23, -67), winkel(135, -28, -67)],
    },
  },
  {
    id: 'ernte',
    titel: 'Ernte für den Gasthof',
    hinweis: 'Zu Wirtin Bärbel in den Gemeinschaftsgarten',
    ankunft: [114, 62, Math.PI],
    geber: { name: 'Wirtin Bärbel', figur: 'baerin', platz: [114, 70] },
    mechanik: {
      art: 'ernte',
      teil: 'abrechnung',
      beete: [beet(1, 'Möhren', 1.25, 108, 76), beet(2, 'Salat', 0.8, 113, 76), beet(3, 'Kartoffeln', 2.4, 108, 82), beet(4, 'Zwiebeln', 1.75, 113, 82)],
      waage: { id: 'waage', name: 'Die Waage', platz: [120, 79] },
    },
  },
];

export const auftragMitId = (id: string): AuftragsDaten | undefined => AUFTRAEGE.find((a) => a.id === id);
