## 23.12.2026 – Figurensatz „Papier“ (Probe mit Schach, Dame, Ludo)

Aufkleber-Figuren mit dickem weißem Rand im Stil des Drachenei-Papiertheaters, selbst gezeichnet:
`scripts/grafik/papierfiguren.mjs` schreibt sie als SVG nach `packages/games/{chess,checkers,ludo}/src/ui/figuren/paper-*.svg`;
den Ludo-Kegel zeichnet das Spiel selbst in der Spielerfarbe (auch statt des Avatars, denn „Papier“ ist immer ausdrücklich gewählt).
Der Rand ist in Bildschirm-Pixeln angegeben und damit bei kleinen Figuren im Verhältnis am breitesten.
Wählbar unter den Figurensätzen; Standard bleibt Holz. Bei Schach und Dame schaltet die Wahl auf das flache Brett.
