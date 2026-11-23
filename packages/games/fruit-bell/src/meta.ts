import type { GameInfo } from '@brett-und-blatt/engine';

/**
 * Steckbrief des Spiels. Die Plattform liest ihn für das Menü, ohne das ganze
 * Spiel zu laden – deshalb steht er in einer eigenen, kleinen Datei.
 */
export const meta: GameInfo = {
  id: 'fruit-bell',
  // Eigene Fassung in der Art von „Halli Galli“ (Marke von Amigo), Plan docs/spiele/obstglocke.md.
  name: 'Obstglocke',
  description: 'Reaktionsspiel: Reihum kommt eine Obstkarte – liegen genau fünf Früchte einer Sorte offen, schnell die Glocke läuten!',
  emoji: '🔔',
  players: { min: 2, max: 6 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['simultaneous'],
  hiddenInformation: true,
  // Nur die verdeckten Stapel sind geheim, alles andere liegt offen (geteilter Bildschirm).
  privateViews: false,
  ruleVersion: 1,
  howToPlay: [
    'Reihum wird von jedem Stapel eine Karte aufgedeckt. Sie zeigt 1 bis 5 Äpfel, Birnen, Trauben oder Möhren.',
    'Zähle die obersten offenen Karten aller Spieler zusammen: Liegen von einer Sorte genau fünf Früchte offen, läute die Glocke!',
    'Wer zuerst richtig läutet, bekommt alle offenen Karten unter seinen Stapel.',
    'Falsch geläutet? Dann gibst du jedem Mitspieler eine Karte (oder je nach Einstellung eine in die Mitte oder du musst eine Karte aussetzen).',
    'Wer keine Karten mehr hat, scheidet aus. Am Ende gewinnt, wer die meisten Karten hat.',
    'Marktschild: Die Zielzahl wechselt nach jedem Treffer – mal 4, mal 7. Paarglocke (für die Kleinsten): Läute, wenn zwei Karten genau gleich sind.',
    'Am Tablet bekommt jeder Mensch seine eigene Glocke. Läuten auch mit Leertaste, Enter oder der A-Taste.',
  ],
};
