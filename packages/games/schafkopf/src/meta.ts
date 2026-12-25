import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'schafkopf',
  name: 'Schafkopf',
  description:
    'Das traditionelle bayerische Kartenspiel für vier Spieler mit bayerischem Blatt: Sauspiel mit geheimem Partner, Wenz und Farbsolo nach den Regeln der Schafkopfschule.',
  emoji: '🎴',
  players: { min: 4, max: 4 },
  modes: ['solo', 'hotseat', 'online'],
  hints: true,
  autoMoves: ['play'],
  patterns: ['hidden'],
  hiddenInformation: true,
  ruleVersion: 7,
  howToPlay: [
    'Schafkopf wird zu viert mit 32 Karten (langes Blatt) oder 24 Karten (kurzes Blatt) im bayerischen Bild gespielt: Eichel, Gras, Herz und Schellen. Jeder erhält 8 Karten (kurz: 6 Karten).',
    'Spielansage: Reihum ab Vorhand sagt jeder „weiter“ oder „ich würde spielen“. Wollen mehrere spielen, gilt die Rangfolge Sauspiel < Wenz < Farbsolo (mit Zusatzspielen: Sauspiel < Bettel < Geier und Wenz < Farbwenz < Farbsolo). Ob es ein Tout wird, sagt erst an, wer den Zuschlag hat; an der Rangfolge ändert das nichts.',
    'Sauspiel (Rufspiel): Der Spieler ruft eine Sau (Eichel, Gras oder Schellen), die er nicht selbst besitzt, aber von deren Farbe er mindestens eine Karte hat. Wer die gerufene Sau hält, ist sein geheimer Partner!',
    'Trumpf: Im Sauspiel und Farbsolo sind die vier Ober (Eichel > Gras > Herz > Schellen), die vier Unter und die Trumpffarbe (im Sauspiel Herz) Trumpf. Im Wenz nur die vier Unter.',
    'Bedienpflicht & Rufsau: Die angespielte Farbe muss bedient werden (Ober und Unter zählen als Trumpf). Wird die Ruffarbe angespielt, muss die Rufsau zugegeben werden. Davonlaufen ist ab 4 Karten der Ruffarbe erlaubt.',
    'Ziel: Die spielende Partei gewinnt mit mindestens 61 Augen (zusammen 120 Augen). Ein Sauspiel zählt 10, ein Solo 50 Punkte (der Solist bekommt bzw. zahlt dreifach). Je 10 Punkte dazu gibt es für Schneider (Spieler mit höchstens 30, Gegner mit weniger als 30 Augen), Schwarz (Verlierer ohne Stich) und jeden Laufenden: die lückenlos höchsten Trümpfe, die die spielende Partei hat oder die ihr fehlen, ab 3 (Wenz und Geier ab 2). Tout zählt doppelt, jedes Stoßen verdoppelt.',
    'Spielst du aus und sind dir aus deinem Blatt und den gefallenen Karten alle restlichen Stiche sicher, kannst du den Rest beanspruchen: Er wird von selbst ausgespielt und gewertet wie sonst.',
  ],
};
