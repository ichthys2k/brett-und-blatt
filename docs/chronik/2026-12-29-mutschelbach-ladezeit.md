**29.12.2026 – Mutschelbach lädt schneller, Benchmark „von oben“.**
Beim Laden kostete das Ausmessen der Fußwege für die Wegweiser die meiste eigene Rechenzeit (`holeSpielWelt` in Node 6,4 s):
Jede Strecke bestimmte die Höhen ihres Ausschnitts neu. `packages/worlds/mutschelbach/src/fuehrung.ts` merkt sich nun je Messreihe
Höhen und gesperrte Felder (`Merker`, genutzt von `baueWegweiser`); danach 0,9 s, die Schilder sind Zeichen für Zeichen gleich
(`test/fussweg.test.ts`). Die Benchmark-Station „von oben“ setzt die Kamera jetzt 45 m entfernt und 35 m hoch ohne Wand-Prüfung
(`ui/stage/frame/camera.ts`); ihre Werte sind mit früheren Läufen nicht vergleichbar.
