/** Märchen-Begebenheiten am Weg. Jede Person wählt für sich; eine Wahl ohne Preis gibt es immer. */
export type Boon =
  | { kind: 'coins'; amount: number }
  /** Nimmt nie den letzten Mut. */
  | { kind: 'courage'; amount: number }
  | { kind: 'maxCourage'; amount: number }
  | { kind: 'snack' }
  | { kind: 'keepsake' }
  /** Eine zufällige neue Karte. */
  | { kind: 'card' }
  /** Verbessert eine zufällige Karte. */
  | { kind: 'upgrade' }
  /** Legt eine zufällige Startkarte ab. */
  | { kind: 'remove' };

export interface EventOption {
  id: string;
  label: string;
  boons: Boon[];
}

export interface EventDef {
  id: string;
  name: string;
  text: string;
  options: EventOption[];
}

const EVENT_LIST: EventDef[] = [
  {
    id: 'wishing-well', name: 'Der Wunschbrunnen', text: 'Aus dem Brunnen am Weg ruft es: „Wünsch dir was!“',
    options: [
      { id: 'coin', label: '20 Knappen hineinwerfen: +14 Mut', boons: [{ kind: 'coins', amount: -20 }, { kind: 'courage', amount: 14 }] },
      { id: 'call', label: 'Nur hineinrufen: +5 Mut', boons: [{ kind: 'courage', amount: 5 }] },
    ],
  },
  {
    id: 'lost-duckling', name: 'Das verirrte Entlein', text: 'Ein kleines Entlein findet den Teich nicht mehr.',
    options: [
      { id: 'carry', label: 'Heimtragen: −5 Mut, +45 Knappen', boons: [{ kind: 'courage', amount: -5 }, { kind: 'coins', amount: 45 }] },
      { id: 'point', label: 'Den Weg erklären: +15 Knappen', boons: [{ kind: 'coins', amount: 15 }] },
    ],
  },
  {
    id: 'berry-bush', name: 'Der Beerenbusch', text: 'Ein Busch hängt voller dicker Beeren.',
    options: [
      { id: 'nibble', label: 'Gleich naschen: +10 Mut', boons: [{ kind: 'courage', amount: 10 }] },
      { id: 'pick', label: 'Für unterwegs pflücken: ein Vorrat', boons: [{ kind: 'snack' }] },
    ],
  },
  {
    id: 'old-turtle', name: 'Die alte Schildkröte', text: 'Eine Schildkröte erzählt sehr, sehr langsam von früher.',
    options: [
      { id: 'listen', label: 'Zuhören: eine Karte wird besser', boons: [{ kind: 'upgrade' }] },
      { id: 'answer', label: 'Selbst etwas erzählen: +4 Mut höchstens', boons: [{ kind: 'maxCourage', amount: 4 }] },
    ],
  },
  {
    id: 'swaying-bridge', name: 'Die wackelige Brücke', text: 'Unter der Brücke glitzert etwas.',
    options: [
      { id: 'climb', label: 'Hinunterklettern: −7 Mut, ein Andenken', boons: [{ kind: 'courage', amount: -7 }, { kind: 'keepsake' }] },
      { id: 'cross', label: 'Weitergehen: +3 Mut', boons: [{ kind: 'courage', amount: 3 }] },
    ],
  },
  {
    id: 'patch-mouse', name: 'Die Flickmaus', text: 'Eine Maus mit Nadel und Faden bietet ihre Dienste an.',
    options: [
      { id: 'tidy', label: 'Ausmisten lassen: eine Startkarte weniger', boons: [{ kind: 'remove' }] },
      { id: 'sew', label: '30 Knappen zahlen: eine neue Karte', boons: [{ kind: 'coins', amount: -30 }, { kind: 'card' }] },
      { id: 'wave', label: 'Freundlich winken: +3 Mut', boons: [{ kind: 'courage', amount: 3 }] },
    ],
  },
  {
    id: 'echo-cave', name: 'Die Echohöhle', text: 'In der Höhle antwortet jemand auf jedes Wort, nur etwas frecher.',
    options: [
      { id: 'joke', label: 'Einen Witz hineinrufen: eine neue Karte, −4 Mut', boons: [{ kind: 'card' }, { kind: 'courage', amount: -4 }] },
      { id: 'sing', label: 'Leise singen: +6 Mut', boons: [{ kind: 'courage', amount: 6 }] },
    ],
  },
  {
    id: 'kite-tree', name: 'Der Drachen im Baum', text: 'Ein Papierdrachen hängt in den Zweigen, darunter wartet ein Mäusekind.',
    options: [
      { id: 'climb', label: 'Hochklettern: −6 Mut, +4 Mut höchstens', boons: [{ kind: 'courage', amount: -6 }, { kind: 'maxCourage', amount: 4 }] },
      { id: 'shake', label: 'Am Stamm rütteln: +12 Knappen fallen heraus', boons: [{ kind: 'coins', amount: 12 }] },
    ],
  },
  {
    id: 'sleepy-baker', name: 'Die müde Bäckerin', text: 'Der Teig geht schon über, und die Bäckerin ist eingenickt.',
    options: [
      { id: 'knead', label: 'Beim Kneten helfen: ein Vorrat, +10 Knappen', boons: [{ kind: 'snack' }, { kind: 'coins', amount: 10 }] },
      { id: 'wake', label: 'Sanft wecken: +8 Mut', boons: [{ kind: 'courage', amount: 8 }] },
    ],
  },
];

export const EVENTS: Record<string, EventDef> = Object.fromEntries(EVENT_LIST.map((e) => [e.id, e]));
