## 1.1.2027: Spieltische in den Vierteln der neuen Stadt (`stadt=neu`, #2577)

- 15 Spiele, die in Mutschelbach noch keinen Spieltisch hatten, bekommen in der neuen Stadt je einen Platz (4 m halbe Seite) mit Tisch, Bänken, sparsamem Schmuck, Miniaturwelt um den 3D-Tisch und Spielknopf. Der Markt bleibt frei.
  Gelehrtenhof: Rechenmauer, Teiler-Duell, Einer gegen die Klasse, Wort-Salat, Wortgitter. Abenteuerviertel: Teamstaffel, Der große Preis. Torviertel: Mehrheitsfrage, Mutscheltag. Kirchberg: Bibel-Quiz. Brettgasse (Biergarten): Schafkopf, Binokel, Tischpartie. Spielgärten: Tic-Tac-Toe, Maulwurfsgänge.
- Daten: `packages/worlds/mutschelbach/src/stadtNeu/spielPlaetze.ts` (Plätze, ohne Importe) und `src/spielorte/stadt.ts` (Tische, Schmuck, Miniatur). `schauplaetze(true)` ersetzt mit dem Schalter die sechs alten Stadtplätze; das Wirtshaus behält Skat. Teamstaffel und Tischpartie haben keinen 3D-Tisch und werden flach gespielt.
- Die Tische erscheinen mit `stadt=neu` immer, auch ohne `spielorte=1`. Ohne `stadt=neu` ändert sich nichts. Häuserzeilen bleiben, die Begrünung weicht den neuen Plätzen aus. Prüfung: `test/stadt-neu-spielorte.test.ts`.
