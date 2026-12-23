import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/** Steckbrief von Farbenland (Echtzeit-Strategie). Frei von three, React und DOM; Regeln: docs/spiele/strategie-spiele.md. */
export const meta: WorldInfo = {
  id: 'farbenland',
  name: 'Farbenland',
  description:
    'Team Brett gegen Team Blatt: Sammle Farbe und Holz, baue Farbmühlen und Werkstätten und schick Bauern, Pinselbuben und Springer los. Wer am Ende mehr Fläche eingefärbt hat, gewinnt – allein gegen Bots oder online mit bis zu drei Menschen je Team.',
  genre: 'strategy',
  players: { min: 1, max: 6 },
  cameras: ['topdown'],
  vrCamera: 'vrDiorama',
  hud: true,
  howToPlay: [
    'Ziel: Färbt mehr Boden ein als das andere Team. Nach 6 oder 12 Minuten zählt die Fläche; wer 20 Sekunden lang 70 % der Karte hält, gewinnt sofort.',
    'Wählen: Mit der Maus ziehst du einen Rahmen, mit dem Finger tippst du Figuren oder eure Häuser an oder schaltest „Auswählen“ ein und umkreist sie; „Abwählen“ hebt die Auswahl auf. Ein Doppelklick nimmt alle derselben Art.',
    'Losschicken: Rechtsklick (am Handy antippen) auf eine Blume oder einen Baum sammelt, auf den Boden geht hin, auf fremde Figuren wirft Wasser, auf fremde Gebäude färbt sie um. Mit Umschalt hängst du Befehle aneinander.',
    'Bauern sammeln und bauen: Farbmühlen färben ihr Umland und bringen Farbe, Hütten schaffen Plätze, die Werkstatt stellt Pinselbuben und Springer her, die Burg Turmwagen, Dame und Verbesserungen.',
    'Niemand scheidet aus: Wer nass ist, läuft nach Hause, trocknet dort und spielt weiter. Brunnen und die Dame trocknen Freunde schon unterwegs.',
    'Auf eigener Farbe laufen deine Figuren schneller, auf fremder langsamer. Fremde Gebäude werden nicht abgerissen, sondern umgefärbt und gehören dann euch.',
    'Tasten: Q W E, A S D und Y X C drücken die neun Knöpfe unten rechts. Umschalt und 1 bis 4 merkt eine Gruppe, 1 bis 4 ruft sie. Pfeiltasten schieben die Kamera, das Mausrad zoomt, die Leertaste springt zur letzten Meldung, M öffnet die Karte, G die Zurufe.',
    'Online teilen sich bis zu drei Menschen ein Team, seine Figuren und seine Vorräte. Ihr verständigt euch mit festen Zeichen auf der Karte und kurzen Sätzen; freie Plätze übernehmen Bots.',
  ],
};
