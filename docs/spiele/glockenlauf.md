# Glockenlauf – Parcours in der Lobbystadt Mutschelbach

Stand: 23.12.2026 · im Kirchviertel von `#/welt/mutschelbach`, Menü → Schnellreise → „Glockenlauf (Parcours)“

## Idee

Ein Minispiel wie in den Wartelobbys anderer Spiele: Es steht mitten in der Lobby, man braucht weder Raum noch Menü, andere
sieht man nebenbei mitturnen. Wer durch den Startbogen läuft, dessen Uhr läuft. Wer nur spazieren geht, darf überall üben.
Kein Schaden, kein Ausscheiden; beim Lauf setzt eine Landung auf dem Boden an den letzten Rastplatz zurück.

## Strecke (Runde um die Marienkirche)

1. Stufen und zwei Lücken, 2. Bröckelplatten, 3. Drehbalken (Südbahn, nach Osten).
4. Eis, Mühlenband mit Hürde, Kriechtunnel, Trampolin (Ostbahn, nach Norden).
5. Fahrende Karren, Klopfergasse (Nordbahn auf 3,5 m Höhe, nach Westen).
6. Glockengerüst: Kante greifen, Sprungfeder, Leiter. Oben ist das Ziel; von dort gleitet man zurück (Sprung halten).

Vier Rastplätze, eigene Bestzeit, Geist des eigenen besten Laufs, drei Sterne ab 60 s Richtzeit. Acht versteckte Mutscheln:
Wandsprung-Kamin, Wasserbecken, Wandlauf-Wand, Ausguck über dem Aufwind, Hecht-Sims und drei Verstecke. An der oberen Ecke
führt eine Leiter zum Üben direkt hinauf.

Nicht enthalten: Doppelsprung (er ist eine Fähigkeit der ganzen Welt und würde die Stadt verändern), Gegner und Schalterrätsel.

## Code

- `packages/worlds/mutschelbach/src/parcours.ts`: Geometrie, Hindernisse, Rastplätze, Ablauf (rein).
- `ui/Parcours.tsx`: Darstellung und Lauf; `ui/WorldStage.tsx`: Physik, HUD (`RunTrack`, `ResultCard`), Menü.
- `test/parcours.test.ts`: ein Testläufer schafft die Strecke mit der echten Physik, dazu Nebenwege und Sturzregel.
  Nach jeder Änderung an der Geometrie laufen lassen.
- `bausperren.ts` hält die Bahnen für den Welt-Editor frei.

Gespeichert wird nur auf dem Gerät: Bestzeit (`brett-und-blatt:bestzeiten`), gefundene Mutscheln
(`brett-und-blatt:glockenlauf-mutscheln`), Geist (`brett-und-blatt:glockenlauf-geist`).

## Grenzen und Ideen

Die Hindernisse laufen nach der Geräteuhr; weicht sie ab, sieht ein Mitspieler die Klopfer etwas versetzt. In VR sind Schilder,
Geist und Aufwind-Ringe aus, und gezeichnet wird erst in der Nähe. Mögliche nächste Schritte: Klassen-Bestenliste, Meldung
„Glocke geläutet“ für die anderen, Klänge je Station.
