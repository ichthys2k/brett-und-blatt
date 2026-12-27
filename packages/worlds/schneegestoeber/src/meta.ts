import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/** Steckbrief von Schneeball Royale. Frei von three, React und DOM; Regeln: docs/spiele/schneegestoeber.md. */
export const meta: WorldInfo = {
  id: 'schneegestoeber',
  name: 'Schneeball Royale',
  description:
    'Aus dem Luftschiff abspringen, Ausrüstung suchen, mit Schneebällen werfen und dem Sturm ausweichen: Allein, zu zweit oder zu viert in einer verschneiten Berglandschaft nach echten Höhendaten der Schwäbischen Alb. Wer keine Wärme mehr hat, ist eingeschneit und kann aufgetaut werden. Im kleinen Schneekessel gibt es dazu kurze Schneeballschlachten: „Arena“, „Einfrieren und Auftauen“, „Schneeballvorrat“ und „Völkerball“.',
  genre: 'adventure',
  players: { min: 1, max: 32 },
  cameras: ['third'],
  vrCamera: 'vrDiorama',
  hud: true,
  experiment: true,
  howToPlay: [
    'Ziel: Als letztes Squad noch Wärme haben. Ein Treffer mit dem Schneeball kostet eine Wärmestufe; wer keine mehr hat, ist eingeschneit und wird zum Schneemann. Mitglieder deines Squads tauen dich wieder auf. Niemand wird verletzt.',
    'Sieben Spielarten: „Klassisch“ ist die lange Runde. Die „Kurze Runde“ hat eine kleinere Karte und einen schnelleren Sturm und dauert meist sechs bis neun Minuten. Bei „Gemeinsam gegen Bots“ sind alle am Tisch ein Team gegen Bot-Squads: Ihr seht euch auf der Karte, taut euch auch über Squads hinweg auf und gewinnt zusammen, wenn zuletzt noch jemand von euch dabei ist. Die „Arena“, „Einfrieren und Auftauen“, „Schneeballvorrat“ und „Völkerball“ spielen im kleinen Schneekessel, ohne Luftschiff und Sturm.',
    'Einfrieren und Auftauen: zwei Teams. Wer eingeschneit ist, bleibt es, bis jemand aus dem Team auftaut. Sind alle eines Teams eingeschneit oder ist die Zeit um (dann gewinnt das Team, in dem mehr noch warm sind), ist der Durchgang entschieden. Drei Durchgänge gewinnen.',
    'Schneeballvorrat: Ein Treffer schneit ein. Du trägst höchstens drei Bälle und füllst nur an den Schneehaufen nach. Wer einen Ball fängt, hat den Beutel wieder voll.',
    'Völkerball: zwei Teams, ein Bach dazwischen. Wer getroffen wird, wirft von hinter dem Feld der anderen weiter und kommt mit einem Treffer zurück. Wer fängt, bleibt drin. Schneebälle kommen von selbst, höchstens drei. Ist ein Feld leer (oder die Zeit um und eines hat weniger Leute), ist der Durchgang entschieden. Drei Durchgänge gewinnen.',
    'Arena: Vier Minuten zwischen Burg, Häusern und Hügeln, jeder für sich oder in zwei Teams, ohne Luftschiff und Sturm. Wer jemanden einschneit, bekommt einen Punkt. Eingeschneite stehen nach ein paar Sekunden an anderer Stelle wieder auf und sind kurz geschützt. Die meisten Punkte gewinnen.',
    'Zu Beginn fliegst du im Luftschiff über die Landschaft. Öffne die Karte, tippe dein Ziel an und springe mit „Absprung“ ab. Im Gleitflug kannst du noch lenken.',
    'Laufen: W A S D oder linker Stick. Umsehen: Maus ziehen, Komma und Punkt, rechter Stick oder mit dem Finger wischen. Das Mausrad holt die Kamera näher, bis du durch die Augen deiner Figur schaust.',
    'Rennen: Umschalt oder L3, am Finger den Stick ganz drücken. Springen: Leertaste oder A, auch auf Kisten und Mauern. Ducken: Z oder B; geduckt bist du kleiner und hinter niedriger Deckung schwerer zu sehen und zu treffen.',
    'Werfen: Linksklick, F oder RT. Der Bogen am Boden zeigt, wohin der Ball fliegt. Fangen: Q, Rechtsklick oder RB im richtigen Augenblick, wenn ein Ball auf dich zufliegt.',
    'Neue Schneebälle: stehen bleiben und R drücken (oder T, am Controller Steuerkreuz hoch, am Finger der Knopf in der Leiste). Aufgehoben wird von selbst, wenn du darüber läufst. Tauschen bei vollem Beutel, Auftauen und Mütze einlösen: R (oder H), am Controller LT.',
    'Leiste: 1 bis 6 nimmt einen Platz in die Hand, noch einmal wendet ihn an; am Finger reicht Antippen. C legt den gewählten Platz auf den Boden. E oder am Controller Y öffnet den Beutel, dort lässt sich auch alles ablegen. Wer wirft, klappt den Regenschirm ein.',
    'Bergauf bist du langsamer, auf Wegen schneller; an Felswänden rutschst du ab. Mit dem Gleitschirm springst du von einer Kante ins Tal: hinstellen, hinunterschauen, benutzen. Fällst du hoch über dem Boden, halte die Sprungtaste: Dann öffnet sich ein Notschirm; loslassen klappt ihn ein.',
    'Schlitten stehen an Orten und Wegen: R oder LT steigt auf und wieder ab. Lenke mit den Lauftasten oder dem Stick, nach hinten bremst. Bergab bist du viel schneller als zu Fuß, bergauf bleibt der Schlitten stehen. Andere hören ihn. Auf dem Hörnerschlitten ist Platz für zwei: Wer hinten sitzt, kann werfen.',
    'Der Sturm zieht sich in Kreisen zusammen. Die Karte zeigt den Kreis und den nächsten. Draußen wird dir kalt.',
    'Zeigen: V setzt eine Marke, die nur dein Squad sieht (gemeinsam gegen Bots euer ganzes Team). G öffnet feste Sätze wie „Hierhin!“. Freitext gibt es nicht.',
  ],
};
