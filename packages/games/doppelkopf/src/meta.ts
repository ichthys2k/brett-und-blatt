import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'doppelkopf',
  name: 'Doppelkopf',
  description:
    'Der strategische Kartenspiel-Klassiker nach den Turnierspielregeln (TSR) des DDV: 48 Karten, geheime Teams mit den Kreuz-Damen, Hochzeit, Solospiele und Sonderpunkte wie Fuchs und Karlchen.',
  emoji: '🎴',
  players: { min: 4, max: 5 },
  modes: ['solo', 'hotseat', 'online'],
  hints: true,
  autoMoves: ['play'],
  patterns: ['hidden'],
  hiddenInformation: true,
  ruleVersion: 5,
  howToPlay: [
    'Doppelkopf wird zu viert mit 48 Karten gespielt (9 bis Ass doppelt). Jeder Spieler erhält 12 Karten (am 5er-Tisch setzt der Geber jeweils aus).',
    'Teams: Wer eine Kreuz-Dame hat, spielt im Team „Re“, die beiden anderen spielen „Kontra“. Die Teams sind zu Beginn geheim und klären sich erst im Verlauf der Partie.',
    'Trümpfe im Normalspiel (von hoch nach tief): Herz-10 („Dulle“), Damen (Kreuz > Pik > Herz > Karo), Buben (Kreuz > Pik > Herz > Karo), dann Karo (Ass, 10, König, 9). Bei zwei identischen Karten sticht stets die zuerst gespielte!',
    'Vorbehalte: Vor Beginn kann jeder Spieler einen Vorbehalt anmelden: Hochzeit (beide Kreuz-Damen suchen Partner in den ersten 3 Stichen) oder Solospiele (Damen-, Buben-, Farbsoli oder Fleischlos). Ein Solo hat Vorrang vor der Hochzeit; unter mehreren Soli entscheidet die Sitzfolge.',
    'Pflichtsolo (Option): Jeder muss in der Serie ein Solo spielen. Das Pflichtsolo zählt nicht als Spiel der Serie, der Solist kommt heraus und der Geber gibt noch einmal. Reichen die übrigen Spiele nicht mehr, wird man „vorgeführt“ und muss sofort ein Solo wählen.',
    'Ansagen: „Re“ bzw. „Kontra“ darf man ansagen, solange man noch mindestens 11 Karten hält (als Antwort auf die Gegenpartei eine Karte später). Danach kann die eigene Partei absagen: „keine 90“ (ab 10 Karten), „keine 60“ (9), „keine 30“ (8), „schwarz“ (7). Bei einer Hochzeit erst nach dem Klärungsstich, die Fristen verschieben sich entsprechend.',
    'Gewinn: Re gewinnt ab 121 Augen, Kontra ab 120 von 240 Augen (hat nur Kontra angesagt, genügen Re 120). Wer absagt, muss sein Ziel erreichen: „keine 90“ heißt 151 Augen, „keine 60“ 181, „keine 30“ 211, „schwarz“ alle Stiche; die Gegenpartei gewinnt dann schon mit 90, 60, 30 Augen bzw. einem Stich.',
    'Punkte: Gewonnen 1, je 1 für „unter 90“, „unter 60“, „unter 30“ und „schwarz“ gespielt, „Re“ und „Kontra“ angesagt je 2, jede Absage 1, und je 1 für 120 Augen gegen „keine 90“ (90 gegen „keine 60“ usw.). Im Normalspiel und bei der Hochzeit mit Partner kommen Sonderpunkte dazu: gefangener Fuchs (Karo-Ass), Doppelkopf (Stich ab 40 Augen), Karlchen (Kreuz-Bube macht den letzten Stich) und „Gegen die Alten“, wenn Kontra gewinnt; sie werden gegeneinander verrechnet. Ein Solo zählt für den Solisten dreifach.',
    'Spielst du aus und sind dir aus deinem Blatt und den gefallenen Karten alle restlichen Stiche sicher und keine Absage mehr möglich ist, kannst du den Rest beanspruchen: Er wird von selbst ausgespielt und gewertet wie sonst.',
  ],
};
