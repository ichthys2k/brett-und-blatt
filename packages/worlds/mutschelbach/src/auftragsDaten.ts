/*
 * Die Aufträge in der Stadt (#2452) als Daten: wer sie vergibt, welche Dinge wo liegen und was wohin gehört. Die Geschichte
 * dazu (Dialoge, Aufgaben) ist das Kapitel mit derselben Kennung in `packages/quests/src/chapters/auftraege.ts`; die
 * Teile (`teil` bzw. die Kennung eines Dings) sind dort `deed.parts`. Neue Aufträge: hier ein Eintrag, dort ein Kapitel.
 * Rein, ohne three und DOM. Norden ist −z, Osten +x; der Marktbrunnen steht bei (0, 0).
 */
import { PARCOURS_VERSATZ } from './stadtNeu/an';
import { GESTUET_ANKUNFT, STALLMEISTERIN } from './pferd/marbach';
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
  bild: 'reh' | 'sau' | 'fuchs' | 'dachs' | 'hase' | 'winkel45' | 'winkel90' | 'winkel135' | 'ammonit' | 'belemnit' | 'seelilie';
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

/** Ein Säckchen beim Werfen: Rechnung, drei Körbe mit Ergebnissen, der richtige. */
export interface Wurfrunde {
  teil: string;
  rechnung: string;
  koerbe: readonly [number, number, number];
  richtig: number;
  hinweis: string;
}

/** Ein Holzfisch beim Angeln; mit `teil` ist er eine Primzahl und gehört in den Eimer. */
export interface Holzfisch {
  zahl: number;
  teil?: string;
  /** Warum (Teiler), wird nach der Wahl gesagt. */
  warum: string;
}

/** Eine Waage-Aufgabe: links `pakete` gleiche Pakete (je `paket` Gramm) und `dazu` Gramm als Gewicht. */
export interface Waagerunde {
  teil: string;
  pakete: number;
  paket: number;
  dazu: number;
  /** Antworten in Gramm; `paket` ist dabei. */
  wahl: readonly number[];
}

export interface Trittstein {
  teil: string;
  schild: string;
  wert: number;
  platz: Ortspunkt;
}

/** Gitterzelle [Spalte, Zeile]: Spalte nach Osten, Zeile nach Süden. */
export type Zelle = readonly [number, number];

export interface Lichtspiegel {
  id: string;
  zelle: Zelle;
  /** Stellung beim Ankommen. */
  start: '/' | '\\';
}

export interface Herdentier {
  teil: string;
  zahl: number;
  platz: Ortspunkt;
}

export interface Gatter {
  id: string;
  teiler: number;
  platz: Ortspunkt;
}

/** Ein Blumentopf, dem etwas fehlt; `mittel` ist die Nummer des passenden Handgriffs (`PFLEGE`). */
export interface Blumentopf {
  teil: string;
  name: string;
  zustand: 'trocken' | 'dunkel' | 'gelb' | 'nass';
  platz: Ortspunkt;
  text: string;
  mittel: number;
  hinweis: string;
  lob: string;
}

/** Eine Runde am Glockenspiel: vier Satzglieder, je Glocke eines; `anfang` sind die Glocken, die zuerst klingen müssen. */
export interface Satzrunde {
  teil: string;
  aufgabe: string;
  woerter: readonly [string, string, string, string];
  anfang: readonly number[];
  hinweis: string;
}

export type Wegschritt = 'straight' | 'left' | 'right';

export interface Wegstrecke {
  teil: string;
  /** Englisches Ziel, steht auf dem Schild. */
  ziel: string;
  schritte: readonly Wegschritt[];
}

export interface Schatz {
  teil: string;
  /** Planquadrat: Spalte (A = 0, nach Osten) und Zeile (1 = 0, nach Süden). */
  feld: Zelle;
  karte: string;
  lob: string;
}

export interface Trennschritt {
  teil: string;
  label: string;
  /** Teile, die vorher erledigt sein müssen. */
  braucht: readonly string[];
  hinweis: string;
  lob: string;
}

export interface Uhrzeit {
  teil: string;
  englisch: string;
  stunde: number;
  minute: number;
  hinweis: string;
}

/** Ein Steinmännchen: vier Steine mit Breitenangaben in verschiedenen Einheiten; der breiteste kommt nach unten. */
export interface Stapelrunde {
  teil: string;
  steine: readonly { text: string; mm: number }[];
  hinweis: string;
}

/** Ein Blick durchs Fernrohr; `richtung` zählt im Uhrzeigersinn ab Norden (0) in Achtelschritten. */
export interface Peilrunde {
  teil: string;
  frage: string;
  richtung: number;
  hinweis: string;
  lob: string;
  /** Wohin man dabei in Wirklichkeit schaut (für die Prüfung). */
  schau: Ortspunkt;
}

/** Eine Messstelle mit Thermometer; `hoehe` ist die angenommene Höhe in Metern. */
export interface Messposten {
  teil: string;
  name: string;
  platz: Ortspunkt;
  hoehe: number;
  grad: number;
  text: string;
  hinweis: string;
  lob: string;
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
      /** Wie ein Stück heißt, das fertig wird (Standard beim Holz: „Dammstück“). */
      teilName?: string;
    }
  | { art: 'bestimmen'; funde: readonly AuftragsBestimmung[]; /** Teile, die ein anderes System meldet. */ extern?: readonly { teil: string; ausloeser: 'bahn' }[] }
  | { art: 'reihenfolge'; stationen: readonly (AuftragsZiel & { teil: string; text: string })[] }
  | { art: 'messen'; strecken: readonly AuftragsStrecke[] }
  | { art: 'ernte'; beete: readonly AuftragsBeet[]; waage: AuftragsZiel; teil: string }
  /** Ein vorhandenes System (Boot, Glockenlauf) meldet die Teile; die Welt braucht nur die Person. */
  /** `boden`: dieselben Teile (mit ihren Buchstaben) zum Einsammeln zu ebener Erde, als zweiter Weg ohne das andere System. */
  | { art: 'extern'; ausloeser: 'boot' | 'rast' | 'pferd'; teile: readonly string[]; buchstaben?: string; boden?: readonly { id: string; teil: string; platz: Ortspunkt }[] }
  | { art: 'sortieren'; look: 'kiste' | 'brief'; ziellook: 'stand' | 'briefkasten'; dinge: readonly AuftragsKiste[]; ziele: readonly AuftragsZiel[] }
  | { art: 'suchen'; funde: readonly AuftragsFund[] }
  /* Die Handgriffe der zweiten Welle (`handgriffe.ts`). */
  | { art: 'werfen'; linie: AuftragsZiel; runden: readonly Wurfrunde[] }
  /** `stelle.platz[1]` ist gleichgültig: Geangelt wird am Ufer bei diesem x. */
  | { art: 'angeln'; stelle: AuftragsZiel; fische: readonly Holzfisch[] }
  | { art: 'wiegen'; waage: AuftragsZiel; runden: readonly Waagerunde[] }
  | { art: 'trittsteine'; steine: readonly Trittstein[] }
  | { art: 'spiegel'; ursprung: Ortspunkt; zelle: number; quelle: Zelle; spiegel: readonly Lichtspiegel[]; fenster: readonly { teil: string; name: string; zelle: Zelle }[] }
  | { art: 'huetten'; tiere: readonly Herdentier[]; gatter: readonly Gatter[] }
  /* Die Handgriffe der dritten Welle (`handgriffe2.ts`). */
  | { art: 'pflegen'; toepfe: readonly Blumentopf[] }
  | { art: 'satz'; glocken: readonly [Ortspunkt, Ortspunkt, Ortspunkt, Ortspunkt]; runden: readonly Satzrunde[] }
  | { art: 'weg'; ursprung: Ortspunkt; weite: number; spalten: number; zeilen: number; start: Zelle; blick: 0 | 1 | 2 | 3; strecken: readonly Wegstrecke[] }
  | { art: 'graben'; ursprung: Ortspunkt; weite: number; groesse: number; schaetze: readonly Schatz[] }
  | { art: 'trennen'; tisch: AuftragsZiel; schritte: readonly Trennschritt[] }
  | { art: 'uhr'; turm: AuftragsZiel; zeiten: readonly Uhrzeit[] }
  /* Die Berg-Handgriffe der Hochalb (`handgriffe3.ts`). */
  | { art: 'stapeln'; turm: AuftragsZiel; bloecke: readonly Ortspunkt[]; runden: readonly Stapelrunde[] }
  | { art: 'peilen'; fernrohr: AuftragsZiel; runden: readonly Peilrunde[] }
  | { art: 'thermo'; posten: readonly Messposten[] };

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

const wurf = (n: number, rechnung: string, koerbe: readonly [number, number, number], ergebnis: number, hinweis: string): Wurfrunde => ({ teil: `wurf${n}`, rechnung, koerbe, richtig: koerbe.indexOf(ergebnis), hinweis });

const fisch = (zahl: number, warum: string, prim = false): Holzfisch => ({ zahl, warum, ...(prim ? { teil: `fisch${zahl}` } : {}) });

/** Sechs Steine auf einem Kreis mit 5 m Halbmesser um (70, 48). */
const stein = (teil: string, schild: string, wert: number, i: number): Trittstein => ({ teil, schild, wert, platz: [70 + Math.round(Math.sin((i * Math.PI) / 3) * 50) / 10, 48 - Math.round(Math.cos((i * Math.PI) / 3 + Math.PI) * 50) / 10] });

const schaf = (zahl: number, x: number, z: number): Herdentier => ({ teil: `schaf${zahl}`, zahl, platz: [x, z] });

const tierKiste = (id: string, wort: string, ziel: string, falsch: string, i: number): AuftragsKiste => ({ id, name: `Karte „${wort}“`, schild: wort, ziel, platz: [-1382 + i * 4.6, 1794], falsch, text: 'In welche Höhenstufe gehört das?' });

const PACKEN: Readonly<Record<string, string>> = { sun: 'Überlege: Wogegen hilft es? „Sun“ heißt Sonne.', cold: '„Cold“ heißt kalt: Was hält dich warm?', food: 'Das kann man essen oder trinken.' };
const packstueck = (id: string, wort: string, ziel: string, i: number): AuftragsKiste => ({ id, name: `Box „${wort}“`, schild: wort, ziel, platz: [-1030 + i * 3.6, 955], falsch: PACKEN[ziel]!, text: 'Which bag does it go into?' });

const fossil = (bild: 'ammonit' | 'belemnit' | 'seelilie', x: number, z: number, text: string, richtig: string, lob: string, falsch: Record<string, string>): AuftragsBestimmung => ({
  id: bild,
  teil: bild,
  name: 'Ein Fund im Gestein',
  bild,
  platz: [x, z],
  text,
  lob,
  antworten: (bild === 'ammonit' ? ['Schneckenhaus', 'Ammonit', 'Wurm'] : bild === 'belemnit' ? ['Belemnit', 'Blitzstein', 'Tierzahn'] : ['Palme', 'Farnblatt', 'Seelilie']).map((label) =>
    label === richtig ? { label, richtig: true as const } : { label, hinweis: falsch[label] ?? falsch['']! },
  ),
});

/** Felder mit Weltkoordinaten; alles andere (Gitterzellen, Werte) bleibt beim Verschieben, wie es ist. */
const ORTSFELDER = new Set(['platz', 'ursprung', 'ankunft', 'glocken', 'bloecke']);

const schiebe = (wert: unknown, dx: number, dz: number): unknown => {
  if (!Array.isArray(wert)) return wert;
  if (typeof wert[0] !== 'number') return wert.map((w) => schiebe(w, dx, dz));
  return [wert[0] + dx, (wert[1] as number) + dz, ...wert.slice(2)];
};

const versetze = (wert: unknown, dx: number, dz: number): unknown => {
  if (Array.isArray(wert)) return wert.map((w) => versetze(w, dx, dz));
  if (!wert || typeof wert !== 'object') return wert;
  return Object.fromEntries(Object.entries(wert).map(([k, v]) => [k, ORTSFELDER.has(k) ? schiebe(v, dx, dz) : versetze(v, dx, dz)]));
};

/** Stellt einen Auftrag samt allem, was dazugehört, so um, dass die Person bei `(x, z)` steht (#2452: übers Land verteilt). */
export const nach = (x: number, z: number, daten: AuftragsDaten): AuftragsDaten => versetze(daten, x - daten.geber.platz[0], z - daten.geber.platz[1]) as AuftragsDaten;

/** Der Auftrag am Glockenlauf rückt mit der Strecke (`stadt=neu`). */
const [VX, VZ] = PARCOURS_VERSATZ;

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
    ankunft: [14 + VX, -17 + VZ, -Math.PI / 2],
    geber: { name: 'Spatz Sprosse', figur: 'spatz', platz: [16 + VX, -15 + VZ] },
    mechanik: {
      art: 'extern',
      ausloeser: 'rast',
      teile: ['rast1', 'rast2', 'rast3', 'rast4'],
      buchstaben: 'BELL',
      // Zu ebener Erde südlich vom Glockengerüst, abseits der Bahnen; von Süden gesehen liest man von links nach rechts.
      boden: [15, 18, 21, 24].map((x, i) => ({ id: `boden${i + 1}`, teil: `rast${i + 1}`, platz: [x + VX, -44 + VZ] as const })),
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
  nach(-420, -74, {
    id: 'saeckchen',
    titel: 'Säckchenwerfen',
    hinweis: 'Zu Otter Oskar auf die Wiese im Südosten',
    ankunft: [68, 30, 0],
    geber: { name: 'Otter Oskar', figur: 'otter', platz: [64, 26] },
    mechanik: {
      art: 'werfen',
      linie: { id: 'linie', name: 'Wurflinie', platz: [68, 24] },
      runden: [
        wurf(1, '6 · 7', [36, 42, 48], 42, 'Denk an 6 · 6 und lege noch eine 6 dazu.'),
        wurf(2, '3 + 4 · 5', [23, 35, 60], 23, 'Punkt vor Strich: erst 4 · 5, dann plus 3.'),
        wurf(3, '(3 + 4) · 5', [23, 35, 27], 35, 'Zuerst die Klammer ausrechnen, dann mal 5.'),
        wurf(4, '48 : 6 + 2', [6, 10, 12], 10, 'Punkt vor Strich: erst 48 : 6, dann plus 2.'),
        wurf(5, '20 − 4 · 3', [48, 8, 17], 8, 'Punkt vor Strich: erst 4 · 3, dann von 20 abziehen.'),
      ],
    },
  }),
  {
    id: 'primfische',
    titel: 'Primzahl-Angeln',
    hinweis: 'Zu Ente Emil an die Echaz bei der Brücke',
    ankunft: [-20, 260, Math.PI],
    geber: { name: 'Ente Emil', figur: 'ente', platz: [-20, 265] },
    mechanik: {
      art: 'angeln',
      stelle: { id: 'angel', name: 'Angelstelle', platz: [-16, 0] },
      fische: [
        fisch(9, '9 = 3 · 3'),
        fisch(7, '7 hat nur die Teiler 1 und 7', true),
        fisch(15, '15 = 3 · 5'),
        fisch(2, '2 hat nur die Teiler 1 und 2', true),
        fisch(21, '21 = 3 · 7'),
        fisch(13, '13 hat nur die Teiler 1 und 13', true),
        fisch(27, '27 = 3 · 9'),
        fisch(23, '23 hat nur die Teiler 1 und 23', true),
        fisch(51, '51 = 3 · 17'),
        fisch(29, '29 hat nur die Teiler 1 und 29', true),
      ],
    },
  },
  nach(595, -576, {
    id: 'paketwaage',
    titel: 'Die Paketwaage',
    hinweis: 'Zu Eule Paula auf die Wiese im Westen',
    ankunft: [-68, -14, Math.PI],
    geber: { name: 'Eule Paula', figur: 'eule', platz: [-72, -8] },
    mechanik: {
      art: 'wiegen',
      waage: { id: 'balken', name: 'Balkenwaage', platz: [-68, -6] },
      runden: [
        { teil: 'waage1', pakete: 3, paket: 150, dazu: 0, wahl: [450, 150, 300] },
        { teil: 'waage2', pakete: 2, paket: 300, dazu: 100, wahl: [350, 300, 700] },
        { teil: 'waage3', pakete: 4, paket: 250, dazu: 200, wahl: [300, 1000, 250] },
      ],
    },
  }),
  nach(-93, -442, {
    id: 'zahlensteine',
    titel: 'Die Zahlensteine',
    hinweis: 'Zu Hase Hedda auf die Wiese im Südosten',
    ankunft: [70, 38, Math.PI],
    geber: { name: 'Hase Hedda', figur: 'hase', platz: [70, 40] },
    mechanik: {
      art: 'trittsteine',
      // Im Kreis und durcheinander: So kommt man an jeden Stein, ohne über andere zu laufen.
      steine: [stein('s050', '0,5', 0.5, 0), stein('s120', '1,2', 1.2, 1), stein('s020', '0,2', 0.2, 2), stein('s075', '0,75', 0.75, 3), stein('s025', '1/4', 0.25, 4), stein('s060', '3/5', 0.6, 5)],
    },
  }),
  nach(282, 945, {
    id: 'lichtspiegel',
    titel: 'Licht in die Laube',
    hinweis: 'Zu Dachs Dora auf die Wiese im Nordosten',
    ankunft: [64, -52, Math.PI],
    geber: { name: 'Dachs Dora', figur: 'dachs', platz: [63, -47] },
    mechanik: {
      art: 'spiegel',
      ursprung: [70, -42],
      zelle: 3.2,
      quelle: [-1, 1],
      spiegel: [
        { id: 'spiegelA', zelle: [1, 1], start: '\\' },
        { id: 'spiegelB', zelle: [1, 0], start: '/' },
        { id: 'spiegelC', zelle: [1, 2], start: '/' },
        { id: 'spiegelD', zelle: [2, 2], start: '\\' },
      ],
      fenster: [
        { teil: 'rot', name: 'Rote Laterne', zelle: [3, 0] },
        { teil: 'blau', name: 'Blaue Laterne', zelle: [-1, 0] },
        { teil: 'gelb', name: 'Gelbe Laterne', zelle: [2, -1] },
      ],
    },
  }),
  nach(-288, -539, {
    id: 'schafgatter',
    titel: 'Schafe ins Gatter',
    hinweis: 'Zu Schäfer Igel auf die Weide im Westen',
    ankunft: [-72, 8, Math.PI],
    geber: { name: 'Schäfer Igel', figur: 'igel', platz: [-76, 10] },
    mechanik: {
      art: 'huetten',
      tiere: [schaf(8, -78, 14), schaf(9, -74.5, 14), schaf(25, -71, 14), schaf(14, -67.5, 14), schaf(27, -76, 17.5), schaf(35, -69, 17.5)],
      gatter: [
        { id: 'gatter2', teiler: 2, platz: [-79, 25] },
        { id: 'gatter3', teiler: 3, platz: [-72, 25] },
        { id: 'gatter5', teiler: 5, platz: [-65, 25] },
      ],
    },
  }),
  nach(-501, 736, {
    id: 'blumentoepfe',
    titel: 'Durstige Blumen',
    hinweis: 'Zu Gärtnerin Biene auf die Wiese im Südwesten',
    ankunft: [-68, 44, 0],
    geber: { name: 'Gärtnerin Biene', figur: 'biene', platz: [-70, 40] },
    mechanik: {
      art: 'pflegen',
      toepfe: [
        { teil: 'topf-wasser', name: 'Topf 1', zustand: 'trocken', platz: [-75, 36], mittel: 0, text: 'Die Blätter hängen schlapp herunter, die Erde ist staubtrocken.', hinweis: 'Trockene Erde und schlappe Blätter: Was fehlt?', lob: 'Die Blätter richten sich wieder auf: Ihr hat Wasser gefehlt.' },
        { teil: 'topf-licht', name: 'Topf 2', zustand: 'dunkel', platz: [-71.5, 36], mittel: 1, text: 'Unter dem Eimer wächst ein langer, dünner, blasser Stängel.', hinweis: 'Blass und lang wird eine Pflanze, wenn sie im Dunkeln steht.', lob: 'Endlich Licht: Jetzt kann die Pflanze wieder grün werden.' },
        { teil: 'topf-salze', name: 'Topf 3', zustand: 'gelb', platz: [-68, 36], mittel: 2, text: 'Sie hat Licht und Wasser. Trotzdem sind die unteren Blätter gelb. Seit Jahren steht sie in derselben Erde.', hinweis: 'Licht und Wasser sind da. In alter Erde können die Mineralstoffe ausgehen.', lob: 'Kompost bringt Mineralstoffe. Die neuen Blätter wachsen kräftig grün.' },
        { teil: 'topf-luft', name: 'Topf 4', zustand: 'nass', platz: [-64.5, 36], mittel: 3, text: 'Der Untersetzer läuft über, die Erde ist ganz matschig. Die Pflanze lässt die Blätter hängen.', hinweis: 'Noch mehr Wasser hilft nicht: Im Matsch bekommen die Wurzeln keine Luft.', lob: 'Jetzt kommt wieder Luft an die Wurzeln.' },
      ],
    },
  }),
  nach(770, -164, {
    id: 'satzglocken',
    titel: 'Die Satzglocken',
    hinweis: 'Zu Küsterin Minka auf die Wiese im Nordwesten',
    ankunft: [-69, -27, 0],
    geber: { name: 'Küsterin Minka', figur: 'katze', platz: [-69, -31] },
    mechanik: {
      art: 'satz',
      glocken: [
        [-75, -37],
        [-71, -37],
        [-67, -37],
        [-63, -37],
      ],
      runden: [
        { teil: 'satz1', aufgabe: 'Läute einen Aussagesatz, der mit der Zeitangabe beginnt.', woerter: ['den Ball', 'am Abend', 'der Hund', 'bringt'], anfang: [1, 3], hinweis: 'Erst die Zeitangabe („Wann?“), dann gleich das Verb: Es steht an zweiter Stelle.' },
        { teil: 'satz2', aufgabe: 'Läute einen Aussagesatz, der mit „Den Kuchen“ beginnt.', woerter: ['backt', 'am Sonntag', 'den Kuchen', 'Oma'], anfang: [2, 0], hinweis: 'Nach „Den Kuchen“ kommt sofort das Verb. Erst dann, wer backt und wann.' },
        { teil: 'satz3', aufgabe: 'Läute eine Frage, auf die man mit Ja oder Nein antwortet.', woerter: ['die Katze', 'im Garten', 'mit dem Knäuel', 'spielt'], anfang: [3], hinweis: 'Bei einer Ja-Nein-Frage steht das Verb ganz vorn.' },
      ],
    },
  }),
  nach(-89, -561, {
    id: 'wegweisung',
    titel: 'Turn left, please!',
    hinweis: 'Zu Postman Pepper auf das Pflaster im Norden',
    ankunft: [13, -68, 0],
    geber: { name: 'Postman Pepper', figur: 'hund', platz: [13, -73] },
    mechanik: {
      art: 'weg',
      ursprung: [17, -79],
      weite: 4,
      spalten: 4,
      zeilen: 4,
      start: [1, 3],
      blick: 0,
      strecken: [
        { teil: 'bakery', ziel: 'bakery', schritte: ['straight', 'straight', 'left'] },
        { teil: 'school', ziel: 'school', schritte: ['right', 'right', 'straight'] },
        { teil: 'station', ziel: 'station', schritte: ['straight', 'right', 'straight', 'right'] },
      ],
    },
  }),
  nach(-274, -602, {
    id: 'schatzkarte',
    titel: 'Die Schatzkarte',
    hinweis: 'Zu Kapitänin Schildkröte auf die Wiese im Nordosten',
    ankunft: [66, -5, 0],
    geber: { name: 'Kapitänin Schildkröte', figur: 'schildkroete', platz: [66, -9] },
    mechanik: {
      art: 'graben',
      ursprung: [60.6, -26],
      weite: 3.2,
      groesse: 5,
      schaetze: [
        { teil: 'schatz1', feld: [1, 1], karte: 'Grabe im Planquadrat B2.', lob: 'Eine Muschel! Und darunter der nächste Hinweis.' },
        { teil: 'schatz2', feld: [3, 2], karte: 'Geh vom ersten Fund zwei Felder nach Osten und eins nach Süden.', lob: 'Ein alter Kompass! Darauf steht der letzte Hinweis.' },
        { teil: 'schatz3', feld: [0, 0], karte: 'Geh vom Kompass drei Felder nach Westen und zwei nach Norden.', lob: 'Die Schatzkiste! Voller glänzender Knöpfe.' },
      ],
    },
  }),
  nach(-395, 170, {
    id: 'trennstation',
    titel: 'Die Trennstation',
    hinweis: 'Zu Professor Quak auf die Wiese im Nordwesten',
    ankunft: [-62, -11, 0],
    geber: { name: 'Professor Quak', figur: 'frosch', platz: [-63, -15] },
    mechanik: {
      art: 'trennen',
      tisch: { id: 'labor', name: 'Labortisch', platz: [-65, -19] },
      schritte: [
        { teil: 'sieben', label: 'Sieben', braucht: [], hinweis: '', lob: 'Die Steinchen bleiben im Sieb: Sie sind größer als die Löcher.' },
        { teil: 'magnet', label: 'Magnet', braucht: [], hinweis: '', lob: 'Die Eisenspäne hängen am Magneten. Sand und Salz bleiben liegen.' },
        { teil: 'wasser', label: 'Wasser dazu', braucht: [], hinweis: '', lob: 'Das Salz löst sich im Wasser, der Sand nicht.' },
        { teil: 'filtern', label: 'Filtern', braucht: ['sieben', 'magnet', 'wasser'], hinweis: 'Zum Filtern muss das Salz gelöst sein, und Steinchen und Eisen sollen schon heraus sein.', lob: 'Der Sand bleibt im Filter. Das Salzwasser läuft durch.' },
        { teil: 'eindampfen', label: 'Eindampfen', braucht: ['filtern'], hinweis: 'Erst muss der Sand aus dem Wasser, sonst bleibt er beim Salz zurück.', lob: 'Das Wasser verdampft, das Salz bleibt zurück.' },
      ],
    },
  }),
  nach(-630, -215, {
    id: 'turmuhr',
    titel: 'What time is it?',
    hinweis: 'Zu Mr. Raven an die Uhr weit östlich vom Brunnen',
    ankunft: [76, 1, 0],
    geber: { name: 'Mr. Raven', figur: 'rabe', platz: [76, -4] },
    mechanik: {
      art: 'uhr',
      turm: { id: 'uhr', name: 'Turmuhr', platz: [73, -7] },
      zeiten: [
        { teil: 'zeit1', englisch: 'It’s half past seven.', stunde: 7, minute: 30, hinweis: '„Half past seven“: eine halbe Stunde nach sieben.' },
        { teil: 'zeit2', englisch: 'It’s quarter past three.', stunde: 3, minute: 15, hinweis: '„Quarter past three“: eine Viertelstunde nach drei.' },
        { teil: 'zeit3', englisch: 'It’s quarter to nine.', stunde: 8, minute: 45, hinweis: '„Quarter to nine“: eine Viertelstunde vor neun. Es ist also noch acht Uhr irgendwas.' },
        { teil: 'zeit4', englisch: 'It’s ten to six.', stunde: 5, minute: 50, hinweis: '„Ten to six“: zehn Minuten vor sechs. Die Stunde ist noch die fünf.' },
      ],
    },
  }),
  /* Die Aufträge in der Hochalb (#2452): alle außerhalb der Stadt, auf den ebenen Plätzen des Gebirges (`gebirge.ts`). */
  {
    id: 'steinmaennchen',
    titel: 'Steinmännchen am Pass',
    hinweis: 'Zu Wegwartin Gams auf die Passhöhe der Hochalb',
    ankunft: [-1196, 1416, Math.PI],
    geber: { name: 'Wegwartin Gams', figur: 'gams', platz: [-1196, 1421] },
    mechanik: {
      art: 'stapeln',
      turm: { id: 'turm', name: 'Steinmännchen', platz: [-1201, 1432] },
      bloecke: [
        [-1207, 1427],
        [-1195, 1427],
        [-1207, 1437],
        [-1195, 1437],
      ],
      runden: [
        { teil: 'mann1', steine: [{ text: '0,5 m', mm: 500 }, { text: '40 cm', mm: 400 }, { text: '6 dm', mm: 600 }, { text: '450 mm', mm: 450 }], hinweis: 'Rechne alle Breiten in Zentimeter um: 1 dm sind 10 cm, 10 mm sind 1 cm.' },
        { teil: 'mann2', steine: [{ text: '98 cm', mm: 980 }, { text: '1,05 m', mm: 1050 }, { text: '10 dm', mm: 1000 }, { text: '1 m 2 cm', mm: 1020 }], hinweis: '1 m sind 100 cm und 10 dm. Rechne alles in Zentimeter.' },
        { teil: 'mann3', steine: [{ text: '2 dm', mm: 200 }, { text: '1/4 m', mm: 250 }, { text: '28 cm', mm: 280 }, { text: '0,3 m', mm: 300 }], hinweis: 'Ein viertel Meter sind 25 cm, 0,3 m sind 30 cm.' },
      ],
    },
  },
  {
    id: 'gipfelblick',
    titel: 'Gipfelblick',
    hinweis: 'Zu Bergführer Kolk auf den Gipfel des Mutschelhorns',
    ankunft: [-1556, 1360, 0],
    geber: { name: 'Bergführer Kolk', figur: 'rabe', platz: [-1554.5, 1356] },
    mechanik: {
      art: 'peilen',
      fernrohr: { id: 'fernrohr', name: 'Fernrohr', platz: [-1556, 1353] },
      runden: [
        { teil: 'blick1', frage: 'Such die Stadt mit dem Marktbrunnen. Sie liegt genau zwischen Norden und Osten.', richtung: 1, hinweis: 'Zwischen Norden und Osten: Setze die beiden Namen zusammen.', lob: 'Da unten ist der Marktbrunnen!', schau: [0, 0] },
        { teil: 'blick2', frage: 'Such den Südzacken. Er liegt zwischen Süden und Osten.', richtung: 3, hinweis: 'Schau auf die Windrose: Süden ist gegenüber vom roten Norden, Osten ist rechts davon.', lob: 'Der Südzacken, gut gefunden!', schau: [-1150, 1720] },
        { teil: 'blick3', frage: 'Such das Seehorn. Es liegt genau gegenüber vom Nordosten.', richtung: 5, hinweis: 'Gegenüber von Norden ist Süden, gegenüber von Osten ist Westen.', lob: 'Das Seehorn. Du kennst deine Windrose!', schau: [-1800, 1720] },
      ],
    },
  },
  {
    id: 'wetterfrosch',
    titel: 'Kälter nach oben',
    hinweis: 'Zu Wetterfrosch Fridolin an die Talstation der Gondel',
    ankunft: [-1012, 966, Math.PI],
    geber: { name: 'Wetterfrosch Fridolin', figur: 'frosch', platz: [-1012, 971] },
    mechanik: {
      art: 'thermo',
      posten: [
        { teil: 'mess-tal', name: 'Messstelle Talstation', platz: [-1021, 968], hoehe: 500, grad: 20, text: 'Auf dem Zettel steht: „Hier unten sind es 20 °C.“', hinweis: 'Unten steht die Temperatur schon auf dem Zettel.', lob: '20 °C im Tal, eingetragen. Jetzt hinauf zur Passhöhe!' },
        { teil: 'mess-pass', name: 'Messstelle Passhöhe', platz: [-1177, 1431], hoehe: 1000, grad: 17, text: 'Stell dir vor, hier wärst du auf 1000 m. Unten auf 500 m sind es 20 °C, und je 1000 m höher wird es etwa 6 Grad kälter.', hinweis: '500 m höher ist die Hälfte von 1000 m, also auch nur die Hälfte von 6 Grad.', lob: 'Richtig: 3 Grad weniger, also 17 °C.' },
        { teil: 'mess-gipfel', name: 'Messstelle Gipfel', platz: [-1556.5, 1359.5], hoehe: 2000, grad: 11, text: 'Stell dir vor, hier wärst du auf 2000 m. Unten auf 500 m sind es 20 °C, und je 1000 m höher wird es etwa 6 Grad kälter.', hinweis: 'Von 500 m bis 2000 m sind es 1500 m: einmal 1000 m und noch die Hälfte.', lob: 'Richtig: 9 Grad weniger, also 11 °C. Brr!' },
      ],
    },
  },
  {
    id: 'hoehenstufen',
    titel: 'Wer wohnt wo am Berg?',
    hinweis: 'Zu Rangerin Senta auf die Almwiesen',
    ankunft: [-1370, 1772, Math.PI],
    geber: { name: 'Rangerin Senta', figur: 'hund', platz: [-1370, 1777] },
    mechanik: {
      art: 'sortieren',
      look: 'kiste',
      ziellook: 'stand',
      ziele: [
        { id: 'wald', name: 'Stand Bergwald', schild: 'BERGWALD', platz: [-1384, 1784] },
        { id: 'krumm', name: 'Stand Krummholz', schild: 'KRUMMHOLZ', platz: [-1377, 1784] },
        { id: 'matten', name: 'Stand Bergwiesen', schild: 'BERGWIESEN', platz: [-1370, 1784] },
        { id: 'schnee', name: 'Stand Fels und Schnee', schild: 'SCHNEE', platz: [-1363, 1784] },
      ],
      dinge: [
        tierKiste('buche', 'BUCHE', 'wald', 'Die Buche ist ein großer Laubbaum. Große Bäume wachsen unten.', 0),
        tierKiste('murmel', 'MURMELTIER', 'matten', 'Das Murmeltier gräbt seinen Bau in Bergwiesen voller Steine.', 1),
        tierKiste('latsche', 'LATSCHE', 'krumm', 'Die Latsche ist eine niedrige, buschige Kiefer. Sie bildet das Krummholz über dem Wald.', 2),
        tierKiste('hahnenfuss', 'HAHNENFUSS', 'schnee', 'Der Gletscher-Hahnenfuß hält es ganz oben aus, wo fast nichts mehr wächst.', 3),
        tierKiste('tanne', 'TANNE', 'wald', 'Die Tanne ist ein großer Nadelbaum. Große Bäume wachsen unten.', 4),
        tierKiste('enzian', 'ENZIAN', 'matten', 'Der Enzian blüht auf den Bergwiesen oberhalb der Bäume.', 5),
      ],
    },
  },
  {
    id: 'versteinert',
    titel: 'Versteinertes Meer',
    hinweis: 'Zu Professorin Uhu ins Gletscherkar der Hochalb',
    ankunft: [-1852, 1176, Math.PI],
    geber: { name: 'Professorin Uhu', figur: 'eule', platz: [-1852, 1181] },
    mechanik: {
      art: 'bestimmen',
      funde: [
        fossil('ammonit', -1864, 1192, 'Ein Stein mit einem eingerollten Gehäuse voller Kammern.', 'Ammonit', 'Richtig: Ammoniten waren Verwandte der Tintenfische und lebten in gekammerten Gehäusen.', { Schneckenhaus: 'Schau genau: Das Gehäuse ist in viele Kammern geteilt. So etwas hatte ein Verwandter der Tintenfische.', '': 'Ein eingerolltes Gehäuse mit Kammern: Wer wohnte darin?' }),
        fossil('belemnit', -1852, 1198, 'Etwas Gerades, Glattes mit einer Spitze. Früher nannte man so etwas „Donnerkeil“.', 'Belemnit', 'Richtig: Der „Donnerkeil“ ist der harte Teil aus dem Inneren eines Meerestiers, das wie ein Tintenfisch aussah.', { '': 'Vom Gewitter kommt der „Donnerkeil“ nicht. Es ist der harte Teil eines Tiers.' }),
        fossil('seelilie', -1841, 1192, 'Ein Stiel aus vielen kleinen Scheiben mit einer Krone aus Armen.', 'Seelilie', 'Richtig: Die Seelilie ist trotz ihres Namens ein Tier, verwandt mit Seestern und Seeigel.', { '': 'Die vielen Arme gehören zu einem Tier, das mit dem Seestern verwandt ist.' }),
      ],
    },
  },
  {
    id: 'rucksack',
    titel: 'Pack your backpack!',
    hinweis: 'Zu Mr. Marmot an die Talstation der Gondel',
    ankunft: [-1018, 934, Math.PI],
    geber: { name: 'Mr. Marmot', figur: 'murmel', platz: [-1018, 939] },
    mechanik: {
      art: 'sortieren',
      look: 'kiste',
      ziellook: 'stand',
      ziele: [
        { id: 'sun', name: 'Bag SUN', schild: 'SUN', platz: [-1028, 946] },
        { id: 'cold', name: 'Bag COLD', schild: 'COLD', platz: [-1021, 946] },
        { id: 'food', name: 'Bag FOOD AND DRINK', schild: 'FOOD', platz: [-1014, 946] },
      ],
      dinge: [
        packstueck('sunglasses', 'SUNGLASSES', 'sun', 0),
        packstueck('gloves', 'GLOVES', 'cold', 1),
        packstueck('water', 'WATER', 'food', 2),
        packstueck('cap', 'SUN CREAM', 'sun', 3),
        packstueck('hat', 'WOOL HAT', 'cold', 4),
        packstueck('sandwich', 'SANDWICH', 'food', 5),
      ],
    },
  },
];

export const auftragMitId = (id: string): AuftragsDaten | undefined => [...AUFTRAEGE, ...FEST_AUFTRAEGE, ...PFERD_AUFTRAEGE].find((a) => a.id === id);

/*
 * Die vier Vorbereitungen für „Das Fest“ (#2452) auf der Festwiese westlich vom Brunnen: dieselben Handgriffe wie bei den
 * Aufträgen, aber alle vier gehören zu **einem** Kapitel (`fest`, je ein Tat-Schritt in `chapters/fest.ts`), deshalb stehen
 * sie nicht in `AUFTRAEGE`. Die Kennung `fest` ist zugleich die Ankunft aus dem Quest-Buch.
 */
const balken = (id: string, achtel: number, schild: string, i: number): AuftragsSack => ({ id, name: `Stamm ${schild}`, schild, wert: achtel, platz: [-27 + i * 2.3, 12] });
const festkiste = (id: string, wort: string, ziel: string, falsch: string, i: number): AuftragsKiste => kiste(id, wort, ziel, falsch, [-49 + i * 2.6, 40]);

export const FEST_AUFTRAEGE: readonly AuftragsDaten[] = [
  {
    id: 'fest',
    titel: 'Das Fest: Säckchenwerfen',
    hinweis: 'Zu Bäckerin Gans auf die Festwiese westlich vom Brunnen',
    ankunft: [-14, 26, 0],
    geber: { name: 'Bäckerin Gans', figur: 'gans', platz: [-14, 23] },
    mechanik: {
      art: 'werfen',
      linie: { id: 'linie', name: 'Wurflinie', platz: [-17.5, 22] },
      runden: [
        wurf(1, '0,4 + 0,35', [0.39, 0.75, 0.79], 0.75, 'Häng eine Null an: 0,40 + 0,35. Rechne Hundertstel zu Hundertsteln.'),
        wurf(2, '1,5 − 0,65', [0.85, 0.9, 1.15], 0.85, 'Schreib 1,50 − 0,65 und rechne wie mit Geld.'),
        wurf(3, '3 · 0,7', [0.21, 2.1, 3.7], 2.1, '7 Zehntel dreimal sind 21 Zehntel.'),
        wurf(4, '4,8 : 6', [8, 0.8, 0.08], 0.8, '4,8 sind 48 Zehntel. Teile die Zehntel durch 6.'),
      ].map((r, i) => ({ ...r, teil: `sack${i + 1}` })),
    },
  },
  {
    id: 'fest-biber',
    titel: 'Das Fest: Tanzbühne',
    hinweis: 'Zu Baumeister Biber auf die Festwiese westlich vom Brunnen',
    ankunft: [-21, 15, 0],
    geber: { name: 'Baumeister Biber', figur: 'biber', platz: [-25, 9] },
    mechanik: {
      art: 'laden',
      look: 'stamm',
      einheit: 'm8',
      teilName: 'Bühnenteil',
      ziel: { id: 'rahmen', name: 'Bühnenrahmen', platz: [-18, 9] },
      dinge: [balken('achtel', 1, '1/8 m', 0), balken('viertel', 2, '1/4 m', 1), balken('dreiachtel', 3, '3/8 m', 2), balken('halb', 4, '1/2 m', 3), balken('fuenfachtel', 5, '5/8 m', 4), balken('dreiviertel', 6, '3/4 m', 5)],
      fuhren: [
        { teil: 'buehne1', wert: 9 },
        { teil: 'buehne2', wert: 13, anzahl: 3 },
      ],
    },
  },
  {
    id: 'fest-eule',
    titel: 'Das Fest: Festglocken',
    hinweis: 'Zu Küsterin Eule auf die Festwiese westlich vom Brunnen',
    ankunft: [-34, 29, 0],
    geber: { name: 'Küsterin Eule', figur: 'eule', platz: [-34, 25] },
    mechanik: {
      art: 'satz',
      glocken: [
        [-30, 25],
        [-27, 25],
        [-24, 25],
        [-21, 25],
      ],
      runden: [
        { teil: 'ruf1', aufgabe: 'Läute einen Aussagesatz, der mit der Zeitangabe beginnt.', woerter: ['die Gäste', 'heute Abend', 'tanzen', 'auf dem Platz'], anfang: [1, 2], hinweis: 'Erst die Zeitangabe („Wann?“), dann gleich das Verb: Es steht an zweiter Stelle.' },
        { teil: 'ruf2', aufgabe: 'Läute eine Frage, auf die man mit Ja oder Nein antwortet.', woerter: ['zum Fest', 'die Glocke', 'läutet', 'laut'], anfang: [2], hinweis: 'Bei einer Ja-Nein-Frage steht das Verb ganz vorn.' },
        { teil: 'ruf3', aufgabe: 'Läute einen Aussagesatz, der mit „Die Laternen“ beginnt.', woerter: ['trägt', 'zum Brunnen', 'die Laternen', 'Emmi'], anfang: [2, 0], hinweis: 'Nach „Die Laternen“ kommt sofort das Verb. Erst dann, wer trägt und wohin.' },
      ],
    },
  },
  {
    id: 'fest-igel',
    titel: 'Das Fest: Froschstand',
    hinweis: 'Zu Herrn Igel ans südliche Ende der Festwiese',
    ankunft: [-43, 43.5, 0],
    geber: { name: 'Herr Igel', figur: 'igel', platz: [-48, 33] },
    mechanik: {
      art: 'sortieren',
      look: 'kiste',
      ziellook: 'stand',
      ziele: [
        { id: 'wasser', name: 'Stand „Im Wasser“', schild: 'IM WASSER', platz: [-47, 36] },
        { id: 'wiese', name: 'Stand „In der Wiese“', schild: 'IN DER WIESE', platz: [-42, 36] },
        { id: 'jaeger', name: 'Stand „Jagt Frösche“', schild: 'JAGT FRÖSCHE', platz: [-37, 36] },
      ],
      dinge: [
        festkiste('jungfrosch', 'JUNGFROSCH', 'wiese', 'Junge Frösche sind gerade an Land gegangen und brauchen Verstecke.', 0),
        festkiste('laich', 'FROSCHLAICH', 'wasser', 'Die Eier liegen im flachen, warmen Wasser.', 1),
        festkiste('reiher', 'GRAUREIHER', 'jaeger', 'Dieser Vogel fängt Frösche.', 2),
        festkiste('heuschrecke', 'HEUSCHRECKE', 'wiese', 'Sie frisst Gras und wird selbst vom Frosch gefressen.', 3),
        festkiste('quappe', 'KAULQUAPPE', 'wasser', 'Sie atmet mit Kiemen.', 4),
        festkiste('natter', 'RINGELNATTER', 'jaeger', 'Diese Schlange frisst Frösche.', 5),
      ],
    },
  },
];

/*
 * „Reitstunde auf dem Gestüt“ (nur mit `?pferd=1`): eine Person am Gestüt für ein Kapitel mit mehreren Tat-Schritten; die
 * Teile meldet das Pferd. Die Plätze stehen in `pferd/marbach.ts`. Kennung wie das Kapitel.
 */
export const PFERD_AUFTRAEGE: readonly AuftragsDaten[] = [
  {
    id: 'reitstunde',
    titel: 'Reitstunde',
    hinweis: 'Zu Stallmeisterin Luchs auf das Gestüt Marbach, oben auf der Alb',
    ankunft: [GESTUET_ANKUNFT[0], GESTUET_ANKUNFT[1], Math.PI],
    geber: { name: 'Stallmeisterin Luchs', figur: 'katze', platz: STALLMEISTERIN },
    mechanik: { art: 'extern', ausloeser: 'pferd', teile: ['vertraut', 'putzen', 'schritt', 'trab', 'galopp', 'sprung-1', 'sprung-2', 'sprung-3', 'pfiff'] },
  },
];
