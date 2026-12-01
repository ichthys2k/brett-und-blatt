/** Rangfolge der Pokerhände, hoch nach niedrig (Hand-Tabelle am gewöhnlichen und am ruhigen Tisch). */
export const HAND_RANKINGS = [
  { name: 'Royal Flush', desc: 'A–K–D–B–10 in einer Farbe (höchster Straight Flush)' },
  { name: 'Straight Flush', desc: 'Fünf aufeinanderfolgende Karten derselben Farbe' },
  { name: 'Vierling', desc: 'Vier Karten desselben Rangs (z. B. 4× Dame)' },
  { name: 'Full House', desc: 'Drilling plus Paar (z. B. 3× Zehn und 2× Ass)' },
  { name: 'Flush', desc: 'Fünf beliebige Karten derselben Farbe' },
  { name: 'Straße', desc: 'Fünf aufeinanderfolgende Ränge (Ass zählt hoch oder als 1)' },
  { name: 'Drilling', desc: 'Drei Karten desselben Rangs' },
  { name: 'Zwei Paare', desc: 'Zwei verschiedene Paare plus Beikarte' },
  { name: 'Paar', desc: 'Zwei Karten desselben Rangs' },
  { name: 'Höchste Karte', desc: 'Keine Kombination – die höchste Einzelkarte entscheidet' },
];
