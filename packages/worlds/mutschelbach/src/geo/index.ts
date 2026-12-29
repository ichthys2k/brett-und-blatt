/*
 * Die Geografie von Mutschelland an einer Stelle: reine Daten und Formeln in Metern (x nach Osten, z nach Süden), ohne
 * three, DOM, React und Kenney-Teile. Wer Berge, Flüsse, Wege, Gebiete, Orte oder Höhen ändert, ändert sie hier.
 *
 * - `hoehe.ts`: die fertige Höhenfunktion (`buildRelief`) und ihre Fassung `HEIGHT_VERSION`
 * - `heimat.ts`: Achalm, Georgenberg, Roßberg, Echaz, Neckar, Albtrauf-Linie, Landstraßen, Burgweg
 * - `trauf.ts`, `albtrauf.ts`: Schichtstufe der Alb, Hochfläche beim Schlösschen Lichtenstein
 * - `landschaft.ts`, `hochflaeche.ts`, `suedkante.ts`: Schalter für die neue Landschaft, gebackener Umriss und Südrand ihrer Albhochfläche
 * - `hochalb.ts`: Gipfel, Grate, Plätze und Wege des Hochgebirges
 * - `ortschaften.ts`, `trassen.ts`, `bruecken.ts`: Orte, Bauflächen, Mühlkanal, Bahntrassen, Brückenstellen
 * - `stausee.ts`, `schlittenbahn.ts`: Stausee Glems, Verlauf der Schlittenbahn
 * - `tuebingen.ts`: Schlossberg, Spitzberg, Österberg, Ammertal und Schönbuch; Rand des Regenwalds am Neckar
 * - `kranz.ts`, `lage.ts`, `umriss.ts`: Küste, Grate zwischen den Ländern, Lage und Umriss der fernen Länder
 * - `ferne.ts`, `bambus.ts`, `regenwald.ts`, `wueste.ts`, `laender.ts`: Gelände und Wege der fernen Länder
 * - `boden.ts`: Bodenart und Waldgebiete
 * - `reiseziele.ts`: Ankunftsplätze der Schnellreise in den Landschaften
 *
 * Hierher gehört nicht, was zeichnet, baut oder kollidiert; das bleibt in `src/`. Die Dateien in `src/` reichen die
 * Namen weiter. Module in `geo/` importieren sich gegenseitig direkt (nicht über diese Datei) und von außen nur
 * `rng`, `linie`, `spec` und `schlitten/linie`.
 */
export * from './albtrauf';
export * from './ammerauen';
export * from './bambus';
export * from './boden';
export * from './bruecken';
export * from './ferne';
export * from './heimat';
export * from './hochalb';
export * from './hochflaeche';
export * from './hoehe';
export * from './kranz';
export * from './laender';
export * from './lage';
export * from './landschaft';
export * from './ortschaften';
export * from './regenwald';
export * from './reiseziele';
export * from './schlittenbahn';
export * from './stausee';
export * from './suedkante';
export * from './trassen';
export * from './tuebingen';
export * from './trauf';
export * from './umriss';
export * from './wueste';
