# Welt-Editor für Mutschelbach (#2116)

Stand 20.12.2026. Plan als Artefakt: https://claude.ai/artifact/HQzeHXBC8WFvqNREs99RfK. Entscheidung Cornelius 20.12.: nur Desktop (Maus und Tastatur), Etappen E0 bis E3 über Nacht.

## Aufbau
- **`packages/weltbau`** (rein, ohne three und DOM): Änderungsdokument `WeltBau v1` (`neu`, `weg`, `bewegt`, `gruppen`) über dem erzeugten Ergebnis einer Welt (`BasisTeil[]` und `BasisBlocker[]`). `anwenden` liefert Teile mit Kennung und die neu gerechneten Blocker. Kennungen erzeugter Teile sind stabil (`h:<Hash aus Herkunft, Modell, Lage, Drehung>`, doppelte `#2`), eigene heißen `n1`, `n2` …
- **Regeln:** `lesen` übernimmt nur Gültiges (bekannte Kenney-Modelle, Zahlen im Weltradius 1400 m, Skala 0,05 bis 60, höchstens 3000 neue Teile, 30000 entfernte, 3000 verschobene, 300 Gruppen); `schreiben` höchstens 600 000 Zeichen. `platzHinweise`: außerhalb der Welt ist hart, Bauverbotszonen (Tore, Marktplatz, Startpunkt, Spielorte) und Überschneidung fester Teile sind nur Hinweise.
- **Blocker:** neues festes Teil bekommt einen Blocker aus seiner Box; wird ein festes erzeugtes Teil entfernt, bewegt oder ersetzt, fällt je Teil der größte Blocker in dessen Box weg (jedes feste Teil hat genau einen).
- **Bearbeiten (`ops.ts`):** setzen, entfernen, verschieben, drehen (um die Mitte, wie three.js), skalieren, duplizieren, ersetzen, gruppieren; erzeugte Bauwerke (`haus-N`, Achalm, Marienkirche, Tore) werden als Ganzes gewählt (`gruppeVon`). Rückgängig und Wiederholen über Schnappschüsse (`verlauf.ts`, 100 Schritte).
- **Bauen:** `haus` (Grundriss in Zellen, Stockwerke, Stil, Dach, Tür, Kamin; gleiche Aufstellung wie die Stadthäuser), `dachFuer`, `vorlageAus`/`stempeln`, `hexTauschen` (Wiese, Acker, Sand, Wasser, Hügel, Felshügel, Berg), Straßenpinsel (`strasseMalen`, `strasseWeg`), Palette `palette()` aus dem Manifest (ohne Mini Characters und Nature Kit).
- **Oberfläche:** `apps/web/src/console/mutschelbach/weltbau/` (`ConsoleWeltbau.tsx`, `Szene.tsx`, `werkzeuge.ts`, `typen.ts`), Route `#/mutschelbach/bauen` (`paths.mutschelbachBau`), nur bei feinem Zeiger und ab 1024 px Breite. Gezeichnet wird je Rasterzelle ein `KenneyMerged`; eine Änderung baut nur Zellen neu, deren Inhalt sich geändert hat (`useZellen`).
- **Speicher je Gerät:** `apps/web/src/lib/weltbauStore.ts` (`brett-und-blatt:weltbau:mutschelbach`, Vorlagen unter `…:vorlagen`), Export und Import als JSON-Datei. `bearbeiteteWelt` rechnet Teile, Blocker und Kollision; die Begehung `#/mutschelbach` nutzt sie.

## Bedienung
Werkzeuge 0 bis 9, Z, U und N (Auswählen, Teil setzen, Haus bauen, Straße malen, Straße weg, Gelände formen, Vorlage, Fläche, Pipette); rechte Maustaste dreht die Kamera, mittlere schiebt, Rad zoomt, WASD/Pfeile schieben, Q/E drehen; R dreht, Bild ↑/↓ hebt und senkt um eine halbe Zelle, +/− skaliert, Entf löscht, Strg+D kopiert, Strg+Z/Y rückgängig/wiederholen, Esc zurück.

## Grenzen und Offenes
- **Teilen per Link (E4, erste Stufe):** „Teilen“ legt den Bau im Browser verschlüsselt unter `/pakete/<Kennung>` ab (dieselbe Ablage wie geteilte Lernpakete, der Server sieht nur Datensalat; Schlüssel nur im Link `#/mutschelbach/bauen?k=…`, Schreibgeheimnis nur auf dem Gerät, ein Jahr ohne Abruf, dann weg; `apps/web/src/lib/weltbauTeilen.ts`). Der Empfänger bekommt eine Rückfrage „Geteilten Bau laden?“, der eigene Bau ist mit Rückgängig zurückholbar. Ohne eigenen `FREIGABEN`-Schalter, weil nichts Lesbares und nichts je Kind auf dem Server liegt. Noch nicht: gemeinsames Bauen, Live-Ansicht fremder Städte in der Mehrspieler-Welt.
- Die Spielbühne `WorldStage` (Mehrspieler, `#/welt/mutschelbach`) zeigt die Änderungen seit #2116 über den Haken `setzeWeltBearbeiter`/`holeSpielWelt` (`packages/worlds/mutschelbach/src/welt.ts`, Anbindung `apps/web/src/lib/weltbauAnbindung.ts`, geladen von `loadWorldUi`); es sind aber nur die Änderungen dieses Geräts: jeder Mitspieler sieht seine eigene Stadt, bis es einen Server-Speicher gibt (E4).
- Mini Characters fehlen in der Palette (Meshopt).
- Kollision bleibt Boxen im Grundriss; Teile auf Höhe (Stockwerke) sind für Figuren nicht begehbar.
- Lasso: Ziehen auf freier Fläche (Werkzeug „Auswählen“) wählt alle Teile, deren Mitte im Rahmen liegt (ohne Hexkacheln), Umschalt fügt hinzu. Keine Feinjustage der Höhe außer Stufen.
- Handy, Controller und VR-Bearbeiten sind ausdrücklich nicht vorgesehen.

## Neustart der Stadt (28.12.2026)

Auf Cornelius' Wunsch kommt Mutschelbach wieder ganz aus der Weltgenerierung. Die gemeinsame Baustelle liest ihre Einträge seitdem unter `e2:` (`weltbau/src/leitung.ts`), die Standardstadt unter `welt-standard/mutschelbach-2.json`, der Entwurf je Gerät unter `brett-und-blatt:weltbau:2:…`. Der alte Bau liegt unverändert unter `e:`, `welt-standard/mutschelbach.json` und dem früheren Geräteschlüssel. Einladungen gelten weiter.

Den Bestandsschutz (#2249: alter Boden unter Gebautem) gibt es nicht mehr. Wer das Gelände oder die Generierung ändert, muss um nichts herumbauen; die Prüfsummen in `packages/worlds/mutschelbach/test/lage.test.ts` werden dann neu eingetragen. Was später im Editor gebaut wird, kann durch solche Änderungen in der Luft oder im Boden stehen.

## Standardstadt für alle (21.12.2026)

Der Betreiber kann einen Bau im Editor „Für alle veröffentlichen“ (Betreiber-Schlüssel, siehe `docs/betreiber.md`); `loadWorldUi` holt ihn vor dem Laden der Mehrspieler-Welt (`apps/web/src/lib/weltbauAnbindung.ts`, `weltbauStandard.ts`), damit alle dieselbe Stadt sehen. Läuft die gemeinsame Baustelle, übernimmt das Veröffentlichen den Bau auch dorthin (der alte Stand wird gesichert). Ohne veröffentlichten Stand gelten die lokalen Änderungen des Geräts. „Stand aller laden“ holt den veröffentlichten Bau zum Weiterbauen. Die Entwurfsbegehung `#/mutschelbach` zeigt weiter nur die eigenen Änderungen. Ändert sich der Generator, bleibt der Bau an die Basis `mutschelbach-1` gebunden.

## Immersive Oberfläche (22.12.2026)

Die Welt füllt das ganze Fenster (`position: fixed`, kein Rahmen). Alles andere schwebt darüber:
- **Unten:** Werkzeugleiste nur mit Symbolen (Taste als Hinweis), darüber die Aktionsleiste zur Auswahl bzw. zum Setzen (Drehen, Kopieren, Löschen, Höher, Tiefer, Größer, Kleiner, Dach, Gruppe, Ersetzen, Original, fest, Raster).
- **Links:** vier Schubladen (Teile, Haus, Gelände, Vorlagen) legen sich über die Welt; Teile erscheinen als 3D-Vorschaubilder (`vorschau.ts`) ohne Beschriftung, der Name steht im Tooltip. Ein Werkzeugwechsel öffnet die passende Schublade.
- **Oben:** Menü (Text: Lobby, Ausprobieren, Teilen, Export, Veröffentlichen …), Rückgängig/Wiederholen, Karte, Vollbild. Meldungen erscheinen als schwebender Hinweis.
- **Einstieg:** Weltmenü der Lobby „Stadt bearbeiten“ (nur Desktop) öffnet `#/mutschelbach/bauen?x=&z=` an der eigenen Position; im Editor führt „Zurück in die Lobby“ zurück.
- **Gelände-Werkzeuge:** Platz ist `data-testid="weltbau-gelaende-slot"` in der Gelände-Schublade (Pinselgröße, Stärke).
## Terraforming (22.12.2026)

`packages/weltbau/src/gelaende.ts`: Änderungen am Gelände liegen als optionales Feld `gelaende` im Dokument (nur Unterschiede zur Höhenfunktion `relief.ts`, Meterraster, Blöcke zu 32 × 32 Punkten, höchstens 1800 Blöcke, Höhe 5-cm-Stufen, Gesamthöhe −20 bis 160 m). Werkzeuge der Pinsel-API: Heben, Senken, Glätten, Einebnen (auf die Höhe unter dem Zeiger), Boden malen/löschen, Rampe zwischen zwei Punkten; Größe, Stärke und weicher Rand sind Parameter, Rückgängig über `Strich`. Die Welt bekommt das Feld über `reliefMitFeld` + `mitRelief`; Bäume (`from: 'wald'`) wachsen mit, Stadt und Bauten bleiben auf ihrer Höhe. Bedienung: Werkzeug 6 bzw. Schublade „Gelände“ (Anheben mit Umschalt zum Absenken, Absenken, Glätten, Einebnen, Rampe, Boden malen), Größe/Stärke/weicher Rand in der schwebenden Leiste, + und − ändern die Größe. Offen: Pflaster, Stadt und gesetzte Teile folgen späteren Geländeänderungen nicht (neu gesetzte Teile stehen auf dem Boden unter dem Zeiger).

## Gemeinsame Baustelle (22.12.2026)

Schüler bauen mit persönlichem Einladungslink live an der öffentlichen Stadt (PC und iPad); alle anderen sehen in der Lobby jede Änderung. Entscheidungen Cornelius 22.12.: direkt in der öffentlichen Stadt ohne Veröffentlichen, rund 10 Bauende, Rücknahme je Person und Zeitraum.

- **Abgleich** (`packages/weltbau`, `live.ts`/`abgleich.ts`): Das Dokument als einzelne Einträge (Teil, entferntes und verändertes Teil, Gruppe, Geländeblock). Geschickt werden nur geänderte Einträge; der Server ordnet sie. Je Eintrag zählt der letzte Schritt, Gelände wird punktweise zusammengeführt. Eigenes Rückgängig nimmt nur zurück, was noch so dasteht.
- **Server** (`leitung.ts`, Adapter `apps/server/src/baustelle.ts`, Durable Object `BuildSite`): WebSocket `/baustelle` (erste Nachricht `hallo`, mit Einladung bauen, ohne zusehen), Betreiber-Aufrufe `POST /betreiber/baustelle`.
- **Schutz:** Zonen 32 × 32 m mit 400 Punkten Baubudget (klein 1, mittel 2, groß 4), geschützte Flächen um Startplatz, Tore, Portale und Tische (`world-mutschelbach/bausperren`), wer in einem neuen Teil steht, wird daneben gesetzt.
- **Spielansicht:** Die Bühne holt die Welt bei Änderungen neu (höchstens alle 1,5 s); `KenneyMerged` baut nur geänderte Zellen.
- **Offen:** Bauen als Figur im Spiel (Etappe 2, nutzt `BaustellenVerbindung`), Werkbank für Vorlagen (Etappe 3), Klassenstadt als öffentliche Stadt plus eigene Änderungen, Detailstufen für Handys, Messung des Baubudgets auf echten Geräten, Test am echten iPad.

## Fläche füllen (22.12.2026, Etappe 1 des Ausbaus)

Ausbaukonzept: https://claude.ai/artifact/J6TSXkqQvY62QdPHvq6chB. Grundsatz: Absichten speichern statt Einzelteile.

- **Gebiete** (`flaechen.ts`, Feld `flaechen` im Dokument, live als `f:<x>,<z>`): Zellen zu 4 m mit Art, Dichte 1–3 und Zufallsvariante; `anwenden` streut daraus Teile mit den Kennungen `s:<x>_<z>_<i>`. Handarbeit an ihnen steht in `weg`/`bewegt` und fällt nur beim Ummalen, Wegnehmen oder Neuwürfeln der Zelle weg. Höchstens 2500 Zellen; die Arten sind Daten (`FLAECHEN_ARTEN`) und hängen an keiner Welt.
- **Linien** (`linien.ts`): Zaun entlang der Zellkanten, Fluss als Kacheln, die sich selbst verbinden. Beides sind normale Teile.
- **Bedienung:** Werkzeug 0 (Gebiet, Umschalt nimmt weg), Z (Zaun), U (Fluss, Umschalt nimmt weg), Schublade „Natur“.

## Stimmung (22.12.2026, Etappe 2 des Ausbaus)

- **Daten** (`packages/weltbau/src/atmosphaere.ts`): `stimmung` (Tageszeit und Wetter der ganzen Stadt, fehlt = heller Tag) und `wirkungen` (`{id, a, p, r}`, höchstens 200, je Art Kosten im Baubudget). Live als `a:stadt` und `e:<id>`.
- **Darstellung** (`packages/welt3d/src/atmosphaere/Atmosphaere.tsx`): ersetzt die festen Lichter einer Szene; Teilchen nur als Punkte, Licht ohne echte Lampen, höchstens 14 Wirkungen mit Teilchen zugleich.
- **Klänge:** nur `umgebung-voegel`, `umgebung-grillen`, `umgebung-froesche`, `wasser-bach`, `wetter-regen`, höchstens zwei zugleich, nur in der Mehrspieler-Welt.
- **Bedienung:** Werkzeug N; ein Klick auf ein Teil setzt die Wirkung oben darauf (Rauch auf den Schornstein), Umschalt nimmt die nächste weg.
- **Offen:** VR und echte Handys ungemessen; Stimmung je Landschaft kommt mit dem Landschaftssatz.

## Bewohner und Tiere (Etappe 3 des Ausbaus)

Werkzeug „Bewohner und Tiere“ (Taste `l`, Pfote). Man setzt ein **Revier**: Art (Bewohner oder eines von zehn Tieren), Anzahl, Radius und bei Bewohnern einen der acht festen Sätze. Freitext und eigene Namen gibt es nicht.

- **Gespeichert wird nur das Revier** (`WeltBau.wesen`, gemeinsames Bauen: Einträge `l:<id>`). Wo wer gerade ist, rechnet `packages/weltbau/src/wesen.ts` aus Kennung und Uhr: Alle Geräte sehen dasselbe, es geht nichts übers Netz.
- **Bewegung:** gerade Wege innerhalb des Reviers, nie durch Festes oder Wasser (sonst über den Mittelpunkt). Bewohner setzen sich manchmal auf eine Bank, Tiere fressen.
- **Antwort auf die eigene Figur:** Bewohner drehen sich her, winken und zeigen ihren Satz; scheue Tiere weichen aus (Rehe und Füchse früh, Hunde kaum).
- **Grenzen:** 80 Reviere, je Revier 3 Bewohner bzw. 6 Tiere, gezeichnet werden nur die nächsten 8 Bewohner und 24 Tiere in 45 m Umkreis. Im Baubudget einer Zone zählt ein Bewohner 30, ein Tier 10.
- **Modelle:** Kenney „Cube Pets“ (CC0) für die Tiere; Bewohner sind eigene Avatarfiguren mit festem Aussehen je Kennung.

Offen: VR und Handy sind nicht geprüft; Bewohner haben noch keine Tagesabläufe (morgens Markt, abends daheim).

## Aufträge (Etappe 4 des Ausbaus)

Werkzeug „Aufträge“ (Taste `j`, Stern). Art, Titel, Gegenstand und „wenn geschafft, dann“ kommen aus festen Listen; die Stationen setzt man mit Klicks.

| Art | Stationen | So geht es |
|---|---|---|
| Rundgang | 2 bis 6 | alle besuchen, Reihenfolge egal |
| Suche | 1 bis 6 | Marken sind erst aus 12 m zu sehen |
| Botengang | 2 | an der ersten abholen, an der zweiten abgeben |
| Entlaufenes Huhn | 1 bis 6 | das Huhn wechselt alle 10 Minuten den Platz und bleibt nach dem Fund 10 Minuten weg |

- **Regeln:** `packages/weltbau/src/auftraege.ts` (`WeltBau.auftraege`, gemeinsames Bauen: `q:<id>`), Darstellung `packages/welt3d/src/auftraege/`. Höchstens 20 Aufträge, je Station 10 Punkte im Zonenbudget.
- **Belohnung:** nur ein Stempel. Nichts verfällt, es gibt kein Scheitern und keine Rangliste (Leitplanken in `quests.md`).
- **Wenn, dann:** optional eine Wirkung (etwa Schmetterlinge) an der letzten Station, sichtbar nur für die Person, die den Auftrag geschafft hat.
- **Stand:** je Gerät (`brett-und-blatt:stadtauftraege`), nicht je Pass. Ändert jemand die Stationen, fängt der Auftrag neu an.
- **Quest-Buch:** Jeder erstmals geschaffte Auftrag meldet `worldEvent` `auftrag`; die Quest „Unterwegs in Mutschelbach“ gibt nach dreien den Stempel „Stadthelfer“.

Offen: Ketten über mehrere Aufträge, eigene Auslöser außer „geschafft“, VR.

## Prüflauf (Etappe 5 des Ausbaus)

Im Menü des Editors: **Stadt prüfen** (`packages/weltbau/src/pruefen.ts`). Gemeldet werden Aufträge mit zu wenigen Stationen, Stationen, die vom Startplatz zu Fuß nicht erreichbar sind (Wegsuche im Meterraster, Springen und Klettern zählen nicht), Reviere ohne freien Platz und volle Zonen. Ein Klick auf eine Meldung fliegt dorthin. Es wird nichts geändert.

Offen: Leistungskarte je Zone, Notizen vor Ort.

## Sichtweiten am Handy (23.12.2026)

Am Handy und Tablet (Finger statt Maus) zeichnet die Stadt Gepflanztes knapper (`packages/worlds/mutschelbach/src/sicht.ts`): Gras und Blumen nur bis 45 m, zwei von drei Bäumen bis 70 m, jeder dritte so weit wie bisher. Häuser, Mauern und Rechner bleiben unverändert. Gemessen mit der veröffentlichten Stadt im Handyformat am Startplatz: 455.000 auf 364.000 Dreiecke, 130 auf 119 Zeichenaufrufe (leere Stadt: etwa 284.000). Auf echten Geräten noch nicht geprüft.

## Freies Drehen (23.12.2026)

Teile drehen sich in jedem Winkel: Schrittweite 1, 5, 15, 45 oder 90 Grad (R, Umschalt+R andersherum, Standard 15) oder freie Gradzahl im Feld daneben, beim Setzen und für die Auswahl. Schräg gedrehte feste Teile bekommen eine Kollision aus kleinen Stücken. Häuser-Werkzeug und Vorlagen drehen weiter in Vierteln. Gebautes bleibt unverändert. Ein noch offenes älteres Fenster rundet Winkel, die es selbst anfasst, auf 90 Grad.

## Neue Stadt im Editor (2.1.2027)

Editor, „Ausprobieren“ und Bühne bauen dieselbe Grundlage (`ui/stadt.tsx` in `world-mutschelbach`: erzeugte Welt, Spielorte, neue Stadt); die Änderungen liegen darüber. Nicht bearbeitbar: Fachwerkhäuser (Zeilen und Brettgasse), Tübinger Tor, Spieltische und Brücken. Einträge eines älteren Baus an Teilen, die es in der neuen Stadt nicht mehr gibt, bleiben im Dokument und wirken nicht. Offen: Die geschützten Flächen des Spieleservers (`bausperren.ts`) nennen noch die alten Plätze von Toren und Tischen.
