/*
 * Mutschelland: die acht Zacken der Reutlinger Mutschel sind acht Epochen (#2081, Plan `docs/spiele/mutschelland.md`).
 * Jeder Aufstieg (Stadtrecht, `rankOf`) beendet einen Durchlauf und füllt eine Zacke; nach acht Zacken gibt es den
 * Goldenen Stern. Reine Anzeige-Schicht: sie ändert weder Tempo noch Preise noch den gespeicherten Stand.
 * Jahreszahlen und Ereignisse stammen aus der Stadtgeschichte Reutlingens, die Zunftangaben sind Sage und nicht belegt.
 */

export interface Epoch {
  id: string;
  /** Name der Epoche (der Zacke). */
  name: string;
  /** Jahreszahl oder Zeitraum, wie er in Reutlingen belegt ist. */
  years: string;
  /** Rang der Stadt in dieser Epoche. */
  rank: string;
  /** Zunft, deren Zeichen die Zacke ziert. */
  guild: string;
  /** Ein Satz für das Sammelbuch. */
  text: string;
}

export const EPOCHS: readonly Epoch[] = [
  { id: 'burg', name: 'Burgsiedlung', years: 'um 1030', rank: 'Burgweiler', guild: 'Bäcker', text: 'Unter der Burg auf dem Berg backt die erste Mutschelstube.' },
  { id: 'markt', name: 'Marktrecht', years: 'um 1180', rank: 'Marktflecken', guild: 'Krämer', text: 'Der Kaiser verleiht das Marktrecht, der Marktbrunnen plätschert.' },
  { id: 'reich', name: 'Reichsstädtchen', years: 'um 1240', rank: 'Reichsstädtchen', guild: 'Müller', text: 'Mauer und Mühle am Bach: Mutschelland untersteht nur dem Kaiser.' },
  { id: 'zunft', name: 'Zunftstadt', years: '1343 bis 1374', rank: 'Zunftstadt', guild: 'Gerber und Färber', text: 'Die Handwerker reden im Rat mit, jede Zunft hat ihr Zeichen.' },
  { id: 'reformation', name: 'Reformationsstadt', years: 'ab 1524', rank: 'Reformationsstadt', guild: 'Kloster', text: 'Die Predigt wird deutsch, und Brot und Kelch gehen an alle.' },
  { id: 'neuaufbau', name: 'Neuaufbau', years: 'nach 1726', rank: 'Neue Stadt', guild: 'Schmiede und Bauleute', text: 'Nach dem großen Feuer bauen alle gemeinsam die Stadt neu auf, sogar eine ganz schmale Gasse.' },
  { id: 'fabrik', name: 'Fabrikstadt', years: 'ab 1859', rank: 'Fabrikstadt', guild: 'Weber und Maschinen', text: 'Die Eisenbahn kommt, Webstuhl und Werkstatt surren.' },
  { id: 'gross', name: 'Großstadt', years: 'ab 1988', rank: 'Großstadt', guild: 'Alle Zünfte', text: 'Viele Stadtteile, ein Fest für alle: der Stern ist voll.' },
];

/** Anzahl der Zacken der Mutschel. */
export const ZACKEN = EPOCHS.length;

export interface StarView {
  /** Gefüllte Zacken (0 … 8): abgeschlossene Durchläufe. */
  filled: number;
  /** Die Epoche, in der man gerade backt; `null`, wenn der Stern voll ist. */
  current: Epoch | null;
  /** Alle acht Zacken gefüllt: Goldener Stern. */
  golden: boolean;
  /** Jubiläen: Aufstiege nach dem Goldenen Stern. */
  beyond: number;
}

/** Epochen-Stand zu `rank` Aufstiegen (`rankOf(state)`). */
export function starOfRank(rank: number): StarView {
  const r = Math.max(0, Math.floor(Number.isFinite(rank) ? rank : 0));
  const filled = Math.min(ZACKEN, r);
  return { filled, current: filled < ZACKEN ? EPOCHS[filled]! : null, golden: filled >= ZACKEN, beyond: Math.max(0, r - ZACKEN) };
}
