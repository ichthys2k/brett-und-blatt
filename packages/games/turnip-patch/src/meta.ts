import type { GameInfo } from '@brett-und-blatt/engine';

/**
 * Steckbrief des Spiels. Die Plattform liest ihn für das Menü, ohne das ganze
 * Spiel zu laden – deshalb steht er in einer eigenen, kleinen Datei.
 */
export const meta: GameInfo = {
  id: 'turnip-patch',
  name: 'Rübenacker',
  description: 'Hasenrennen auf den Rübenhügel: Wer erreicht zuerst die Riesenrübe des Königs? Dreh die Rübe – unter dem Weg gehen Löcher auf und zu. Mit Maulwurf-Variante für die Kleinsten, ab 4 Jahren.',
  emoji: '🥕',
  players: { min: 2, max: 6 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['open'],
  hiddenInformation: true,
  privateViews: false,
  hints: true,
  ruleVersion: 3,
  howToPlay: [
    'Der Weg windet sich um den Rübenhügel. Wer zuerst einen Hasen oben an der Riesenrübe hat, gewinnt.',
    'Wer dran ist, zieht eine Karte: 1, 2 oder 3 Felder vorwärts für einen Hasen deiner Wahl. Besetzte Felder werden übersprungen und nicht mitgezählt.',
    'Drehrübe: Bei „Rübe drehen“ dreht sich die Scheibe unter dem Hügel. Löcher gehen auf und zu – ein Hase über einem offenen Loch fällt hinein und ist aus dem Spiel.',
    'Offene Löcher siehst du: Hüpf nicht hinein! Welche Löcher sich beim nächsten Drehen öffnen, weiß niemand.',
    'Maulwurf (Spielart für die Kleinsten): Gärtner Maulwurf taucht am Erdhügel auf, ein Hase dort muss zurück zum letzten freien Zaunpfahl. Den nächsten Hügel siehst du schon vorher.',
  ],
};
