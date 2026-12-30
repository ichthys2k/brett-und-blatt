# Mutschelbach: weniger Rechenzeit auf schwachen Geräten

Nach den Kindle-Läufen (#2945): Ohne jede Szene schaffte der Kindle in Mutschelbach nur 10 Bilder je Sekunde. Am Rechner mit achtfach
gedrosseltem Prozessor nachgestellt (ohne Szene): vorher 1,9, nachher 8 Bilder je Sekunde. Auf echten Geräten noch nicht gemessen.

- **Minikarte** (`packages/worlds/mutschelbach/src/karte/`): Eine Teilaufgabe war 16 Bildzeilen lang und hielt schwache Geräte jeweils
  eine Viertelsekunde an. Jetzt je Zeile eine, auch die Höhen in Abschnitten, und nach langen Durchgängen ruht die Karte.
  „Sparsam“ zeichnet sie eine Stufe gröber.
- **Abstände zu Wegen und Flüssen** (`src/linie.ts`, `geo/kranz.ts`, `geo/suedkante.ts`, `geo/schlittenbahn.ts`): ferne Abschnitte
  werden übersprungen. Die Kartenbilder bleiben Byte für Byte gleich und entstehen etwa doppelt so schnell.
- **Physik** (`packages/physik3d/src/WorldPhysics.tsx`): `world.step()` nur noch, wenn feste Körper dazukamen oder wegfielen oder
  eine Plattform in der Nähe fährt; sonst wird nur der Collider der Figur nachgezogen. Gilt für alle Welten.
