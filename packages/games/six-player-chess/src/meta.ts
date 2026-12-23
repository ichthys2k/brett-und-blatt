import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'six-player-chess',
  name: 'Sechser-Schach',
  description: 'Schach zu sechst auf dem Sternbrett aus Sechsecken – jeder gegen jeden mit Punkten oder drei gegen drei.',
  emoji: '♟️',
  players: { min: 6, max: 6 },
  modes: ['solo', 'hotseat', 'online'],
  hints: true,
  confirmMoves: ['m'],
  patterns: ['open'],
  hiddenInformation: false,
  takeBack: true,
  ruleVersion: 1,
  howToPlay: [
    'Sechs Farben sitzen rund um das Sternbrett und ziehen im Uhrzeigersinn: Rot, Blau, Grün, Gelb, Lila, Türkis. Freie Plätze übernehmen Bots.',
    'Figuren auf Sechsecken: Der Turm zieht geradeaus über die Kanten, der Läufer schräg über die Ecken, die Dame beides, der König je ein Feld. Der Springer springt wie im Sechseck-Schach nach Glinski.',
    'Bauern ziehen ein Feld geradeaus (vom Start auch zwei) und schlagen auf drei schräge Felder. Im Zielarm gegenüber oder am fernen Rand werden sie zur Dame. Rochade und en passant gibt es nicht.',
    'Die Arme stehen leicht versetzt, deshalb sind schon zu Beginn Schläge möglich – also gleich aufpassen.',
    'Punkte: Bauer 1, Springer 3, Läufer 5, Turm 5, Dame 9 (umgewandelt 1), König 20, Matt 20. Wer pattgesetzt wird, bekommt selbst 20. Wer matt oder pattgesetzt ist, scheidet aus, seine Figuren verschwinden.',
    'Jeder gegen jeden: Wer als Letzter übrig bleibt, gewinnt – oder bei der Rundengrenze, wer unter den Verbliebenen die meisten Punkte hat.',
    'Teams: Rot, Grün, Lila gegen Blau, Gelb, Türkis. Ein Team gewinnt, wenn alle drei gegnerischen Könige ausgeschieden sind, sonst an der Rundengrenze nach Punkten.',
  ],
};
