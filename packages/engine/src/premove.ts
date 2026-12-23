/*
 * Vormerken (#2358): Ein Spiel nennt aus der Sicht eines Platzes, welche Züge er sich schon wählen kann, während
 * andere dran sind. Das ist reiner Komfort des Geräts: Ob der Zug dann gilt, entscheidet allein das Regelwerk.
 */

export interface PremoveChoice<M> {
  move: M;
  /** Verständlich für sich allein (Figur, Ziel bzw. Karte). Ändert sich der Text, ist die Vormerkung hinfällig. */
  label: string;
  /** Zum Wählen in zwei Schritten: erst die Gruppe (Figur, Stein), dann `target`. */
  group?: string;
  target?: string;
}

export interface PremoveSpec<M> {
  choices: PremoveChoice<M>[];
  /** Kennung der laufenden Runde bzw. Gabe: Wechselt sie, verfällt die Vormerkung. */
  stamp: string;
}
