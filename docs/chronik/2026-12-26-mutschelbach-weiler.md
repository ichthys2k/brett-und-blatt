### Mutschelbach: Ferne, Albtrauf, Bahnbrücken und sieben Weiler (26.12.2026)

- **Ferne ohne blaue Flächen:** Ursache waren noch nicht gebaute Kacheln über der großen Wasserebene, Tiefenflimmern weit weg und das 16-m-Raster, das Flussbetten übersprang. Ferne Kacheln werden zuerst grob gebaut, dahinter liegt eine Kulisse in einem Netz (`packages/worlds/mutschelbach/src/ui/Kulisse.ts`, `src/gelaende.ts`; nicht in VR).
- **Albtrauf Lichtenstein:** steiler Fels mit begehbarem Aufstieg an der Westflanke (`src/albtrauf.ts`); Dorf und freie Bauflächen bleiben im Tal, die Echazbahn führt als Zahnstange (ohne Gleise, gleichmäßig rund 16 %, `ZAHNSTANGE` in `src/trassen.ts`) westlich um den Fußweg herum bis zu einem ebenen Halt hinter dem Schloss.
- **Bahnbrücken:** fünf ebene Brücken ohne Gleise, wo die Trassen Echaz und Neckar queren (`src/bruecke.ts`, `src/brueckenOrte.ts`, `src/trassen.ts`).
- **Sieben Weiler:** Orschel-Hagen, Oferdingen, Sickenhausen, Degerschlacht, Reicheneck, Bronnweiler und Glems mit Portal, Ortsschild, Wegweiser und Schnellreise (`src/ortschaften.ts`, `src/doerferBau.ts`).
