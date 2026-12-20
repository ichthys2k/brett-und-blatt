/*
 * Weihnachtsgebäck (W4, #889, Plan `docs/spiele/brezelbach-weihnacht.md` 4.2): acht Sorten der Weihnachtsbäckerei als
 * Sammlung. Jede Sorte wird in der Saison gekauft, lässt alle Gebäude 1 % mehr backen und **bleibt für immer** – auch
 * nach der Saison und nach jedem Aufstieg. Der Preis folgt dem Ertrag: so viele Minuten der eigenen Produktion
 * (mindestens der Sockelpreis, damit frühe Spielende mitmachen können).
 */

export interface Treat {
  id: string;
  name: string;
  emoji: string;
  /** Eine Zeile zum Gebäck. */
  text: string;
  /** Bit in der Sammlung (Bitmaske je Kassenbuch). */
  bit: number;
  /** Preis: so viele Minuten der eigenen Produktion … */
  minutes: number;
  /** … mindestens so viele Brezeln. */
  floor: number;
}

/** Jede gesammelte Sorte lässt alle Gebäude so viel Prozent mehr backen. */
export const TREAT_PERCENT = 1;

export const TREATS: readonly Treat[] = [
  { id: 'lebkuchen', name: 'Lebkuchen', emoji: '🍪', text: 'Dunkel, würzig und weich – der Klassiker der Weihnachtsbäckerei.', bit: 1, minutes: 10, floor: 500 },
  { id: 'spekulatius', name: 'Spekulatius', emoji: '🥠', text: 'Mürbe Platten mit Mandeln und Bildern aus dem Model.', bit: 2, minutes: 15, floor: 1_500 },
  { id: 'zimtstern', name: 'Zimtstern', emoji: '⭐', text: 'Nussiger Teig mit weißem Guss, sternförmig ausgestochen.', bit: 4, minutes: 20, floor: 5_000 },
  { id: 'vanillekipferl', name: 'Vanillekipferl', emoji: '🌙', text: 'Zarte Hörnchen, noch warm in Vanillezucker gewälzt.', bit: 8, minutes: 30, floor: 15_000 },
  { id: 'stollen', name: 'Stollen', emoji: '🍞', text: 'Schwer von Rosinen und Mandeln, dick mit Puderzucker bestäubt.', bit: 16, minutes: 45, floor: 50_000 },
  { id: 'printe', name: 'Printe', emoji: '🟫', text: 'Knusprig, flach und mit viel Gewürz – für den Teller und den Tee.', bit: 32, minutes: 60, floor: 150_000 },
  { id: 'bratapfel-brezel', name: 'Bratapfel-Mutschel', emoji: '🍎', text: 'Eine Mutschel mit Bratapfel, Zimt und Mandeln gefüllt.', bit: 64, minutes: 90, floor: 500_000 },
  { id: 'lebkuchenherz', name: 'Lebkuchenherz', emoji: '❤️', text: 'Mit Zuckerguss verziert, wie vom Weihnachtsmarkt.', bit: 128, minutes: 120, floor: 1_500_000 },
];

export const treatById = (id: string): Treat | undefined => TREATS.find((t) => t.id === id);
export const isTreatId = (id: string): boolean => treatById(id) !== undefined;

/** Alle Bits der Sammlung. */
export const TREAT_BITS = TREATS.reduce((sum, t) => sum | t.bit, 0);
