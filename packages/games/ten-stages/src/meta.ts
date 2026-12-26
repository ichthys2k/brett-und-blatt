import type { GameInfo } from '@brett-und-blatt/engine';

/**
 * Steckbrief des Spiels. Die Plattform liest ihn für das Menü, ohne das ganze
 * Spiel zu laden – deshalb steht er in einer eigenen, kleinen Datei.
 */
export const meta: GameInfo = {
  id: 'ten-stages',
  // Eigener Name – „Phase 10“ ist eine Marke. Plan: docs/spiele/zehn-stufen.md
  name: 'Zehn Stufen',
  description: 'Rommé auf der Leiter: Jede Stufe verlangt eine Auslage – Drillinge, Folgen oder Karten einer Farbe. Wer zuerst oben ankommt, gewinnt.',
  emoji: '🪜',
  players: { min: 2, max: 6 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['hidden'],
  hiddenInformation: true,
  hints: true,
  ruleVersion: 1,
  howToPlay: [
    'Jeder bekommt 10 Karten. Im Zug ziehst du eine Karte vom Stapel oder nimmst die oberste Ablagekarte und wirfst am Ende eine Karte ab.',
    'Jede Stufe verlangt eine Auslage, etwa „2 Drillinge“ oder „Siebenerfolge“. Hast du sie beisammen, legst du sie auf einmal offen aus. Eine Gruppe darf auch mehr passende Karten enthalten als verlangt.',
    'Drilling = drei gleiche Zahlen, Folge = Zahlen der Reihe nach, Farbe = Karten einer Farbe. Joker ersetzen jede Karte, aber jede Gruppe braucht mindestens eine echte Karte.',
    'Liegt deine Auslage, darfst du passende Karten an eigene und fremde Auslagen anlegen.',
    'Wer alle Handkarten los ist, beendet die Hand. Wer seine Auslage geschafft hat, steigt eine Stufe auf; die anderen versuchen dieselbe Stufe noch einmal.',
    'Restkarten kosten Punkte: 1–9 je 5, 10–12 je 10, Aussetzen 15, Joker 25. Mit Aussetzen lässt du jemanden einen Zug auslassen.',
    'Wer zuerst die letzte Stufe schafft, gewinnt; schaffen es mehrere in derselben Hand, entscheiden die wenigeren Punkte.',
  ],
};
