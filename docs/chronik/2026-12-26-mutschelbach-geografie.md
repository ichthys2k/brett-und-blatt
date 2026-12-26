## Mutschelbach: Gelände nach der echten Reutlinger Lage (Etappe 1, ohne Dörfer)

Umgesetzt am 26.12.2026 in `packages/worlds/mutschelbach/src/`:

- Echaz neu (Süden nach Nordwesten) und Neckar im Norden (`geografie.ts`), Brücken über Echaz und Neckar (`brueckenOrte.ts`, `bruecke.ts`).
- Achalm nach Osten samt Burg, Burgweg, Biom, Tieren, Stempel und Greifenhorst; Georgenberg und Roßberg.
- Stausee Glems nordöstlich der Achalm, Krone auf 20 m (`stausee/form.ts`); Oststraße nördlich daran vorbei.
- Bestandsschutz-Funktionen rechnen mit der eingefrorenen alten Lage (`altGeografie.ts`). Für Gebautes im neu geformten Gelände gibt es noch keine eigene Schutzstufe.
- Flugbahnen und Sprungziele des Raums in `packages/online/src/mutschelbach.ts` angepasst.
