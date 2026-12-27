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
  kg: number;
}

export interface AuftragsKiste extends AuftragsDing {
  /** Wohin es gehört (Kennung eines Ziels). */
  ziel: string;
  /** Was die Tafel des Dings sagt. */
  text: string;
  /** Hinweis, wenn es am falschen Ziel abgelegt werden soll. */
  falsch: string;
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

export type AuftragsMechanik =
  | { art: 'laden'; ziel: AuftragsZiel; dinge: readonly AuftragsSack[]; fuhren: readonly { teil: string; kg: number; saecke?: number }[] }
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

const sack = (kg: number, schild: string, i: number): AuftragsSack => ({ id: `sack${kg}`, name: `Mehlsack ${schild}`, schild, kg, platz: [100.5 + i * 2.3, 262] });

const kiste = (id: string, wort: string, ziel: string, falsch: string, platz: Ortspunkt): AuftragsKiste => ({ id, name: `Kiste „${wort}“`, schild: wort, ziel, platz, falsch, text: 'Zu welchem Stand gehört dieses Wort?' });

const NOMEN = 'Probier „der“, „die“ oder „das“ davor.';
const VERB = 'Probier „ich …“ oder „wir …“: Kann man das tun?';
const ADJEKTIV = 'Probier „ein … Ding“: Sagt das Wort, wie etwas ist?';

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
      ziel: { id: 'karren', name: 'Mehlkarren', platz: [108, 268] },
      dinge: [sack(10, '10 kg', 0), sack(25, '25 kg', 1), sack(30, '0,03 t', 2), sack(15, '15 000 g', 3), sack(45, '45 kg', 4), sack(20, '20 kg', 5)],
      fuhren: [
        { teil: 'fuhre1', kg: 75 },
        { teil: 'fuhre2', kg: 100, saecke: 4 },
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
];

export const auftragMitId = (id: string): AuftragsDaten | undefined => AUFTRAEGE.find((a) => a.id === id);
