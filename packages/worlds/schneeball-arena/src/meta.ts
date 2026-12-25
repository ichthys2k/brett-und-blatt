import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/** Steckbrief der Schneeball-Arena (MOBA). Frei von three, React und DOM; Regeln: docs/spiele/strategie-spiele.md. */
export const meta: WorldInfo = {
  id: 'schneeball-arena',
  name: 'Schneeball-Arena',
  description:
    'Drei gegen drei auf dem verschneiten Marktplatz: Wähle Rosa Rössel, Bruno Turm, Dame Herzeline, Till Joker, Wanda Würfel oder Erna Ente, wirf Schneebälle, taue die Schneemänner von Team Blatt auf und hol dir die Teamfahne – allein mit Bots oder online mit bis zu drei Menschen je Team.',
  genre: 'strategy',
  players: { min: 1, max: 6 },
  cameras: ['topdown'],
  vrCamera: 'vrDiorama',
  hud: true,
  howToPlay: [
    'Ziel: Lasst die Teamfahne der anderen auftauen. Davor stehen auf jedem Weg zwei Schneemänner; ist einer der inneren geschmolzen, ist der Weg zur Fahne frei. Läuft die Zeit aus, zählt, wer mehr Fahnen gesammelt hat.',
    'Laufen: Rechtsklick auf den Boden, am Handy der linke Stick, am Controller der linke Stick. Deine Figur wirft von selbst auf alle in Reichweite; mit Rechtsklick auf eine Figur oder mit „Werfen“ suchst du dir ein Ziel aus.',
    'Jede Figur hat vier Fähigkeiten auf Q, W, E und R. Tippe die Taste an, dann geht es zum Mauszeiger; halte sie, um Reichweite und Form zu sehen, und lass los. Am Handy tippst du den Knopf an oder ziehst ihn in die Richtung, in die es gehen soll.',
    'Niemand scheidet aus: Wer nass ist, läuft zum Ofen, trocknet dort und spielt weiter. Am Ofen geht das Trocknen auch sonst am schnellsten; B bringt dich in fünf Sekunden heim.',
    'Kekse gibt es für nasse Helfer, geschmolzene Schneemänner und gute Laune im Wäldchen. In der Bude am Ofen tauschst du sie gegen Mützen, Handschuhe, Schal und Schlitten. Ein Vorschlag ist immer markiert, auf Wunsch kauft die Bude von selbst ein.',
    'Mit jeder Stufe bekommst du einen Punkt für eine Fähigkeit: Tippe auf das Plus darüber oder drücke Umschalt und die Taste.',
    'Tannen und Gebüsch verstecken dich, solange du nicht wirfst. In der Mitte stehen Kinderpunsch (macht flott) und Kakao (trocknet).',
    'Weitere Tasten: Y löst die Kamera von deiner Figur, Leertaste springt zurück, Pfeiltasten schieben, das Mausrad zoomt, Tab zeigt die Teams, G die Zurufe, Alt und Klick setzt ein Zeichen auf die Karte.',
    'Es gibt zwei Karten. Auf „Die große Kugel“ kommt immer wieder eine Riesen-Schneekugel: Stellt euch daneben und rollt sie zu den anderen. Stehen beide Teams dort, liegt sie still. Kommt sie an, fällt der vorderste Schneemann um.',
    'Online verständigt ihr euch mit festen Zeichen und kurzen Sätzen; freie Plätze übernehmen Bots.',
  ],
};
