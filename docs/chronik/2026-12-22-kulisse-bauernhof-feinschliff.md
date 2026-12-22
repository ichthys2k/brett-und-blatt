# Probekulisse Bauernhof: weniger Last, Tiere besser zu erkennen

- Alle festen Kenney-Teile der Kulisse werden zu wenigen Netzen verschmolzen (`packages/tisch3d/src/kulissen/diorama/Fest.tsx`): Tic-Tac-Toe mit Bauernhof braucht gut 70 statt 114 Zeichenaufrufe.
- Die Tiere sind größer, näher am Tisch und schauen beim Stehen zur Kamera; die Mühlenflügel sind kleiner (`bauernhof.json`, `Leben.tsx`).
