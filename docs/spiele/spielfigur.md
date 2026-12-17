# Spielfigur: Kind und Tierbegleiter (#1579)

Wunsch Cornelius (14.12.2026): ein vollwertiger Avatar-Baukasten wie bei Anton oder Roblox, mit großer Auswahl an Kleidung und Zubehör, bearbeitet in Brett & Blatt und angezeigt auch am Familienbildschirm. Die Figuren sollen flexibel animiert und in verschiedenen Spielen als Spielcharakter einsetzbar sein, die Tierbegleiter ebenso (animiert, anziehbar, stylebar, spielbar). Konzept mit Recherche (Vorbilder, offene Bausteine, Lizenzen): https://claude.ai/artifact/MDxLrv2UPoCFwxK456XkkC

## Grundsätze

- **Ein Text, kein Bild.** Die Figur ist eine kurze Beschreibung in fester Reihenfolge (`player-figure.ts`), wie das Wappen. Jeder Zeichner (Web, Familienbildschirm, später Sprite-Blatt, 3D, SNES) liest dieselbe Beschreibung; Unbekanntes fällt auf die Vorgabe zurück.
- **Kind und Tier sind ein System.** Gleiche Gelenknamen (`body`, `head`, `armL`, `armR`, `legL`, `legR`, `tail`), gleiche Clips, gleiches Zubehör (Hut, Brille, Halsteil sitzen beim Tier über einen Ankerpunkt am Kopf). Das Passtier (Emoji, Ölbild) bleibt Name im Raum und Wappentier.
- **Teile hängen an Gelenken.** Jede Form ist eine kleine SVG-Funktion in `packages/ui/src/figure/figureSvg.ts`, eingehängt in die Gelenkgruppe, zu der sie gehört. Neue Teile bewegen sich deshalb ohne Zusatzarbeit mit.
- **Kinderregeln.** Aussehen, Farben, Tierart und Fell sind immer frei. Zubehör kommt mit Partien, Stempeln, Siegen und Pokalen (Regeln als Daten in `NEED`), bleibt frei, weil die Zähler nur wachsen. Seit 15.12.2026 (#1603) gibt es einen Laden im Baukasten: Die Figur startet schlicht (`FIGURE_START`), Kleidung und Zubehör kauft man mit Backzeit (Brezeln, Mindestpreis 5 je Minute, Besitz im Brezelbach-Gerätebuch `shop`) oder später mit Sterne-Wertmarken; Stufen schlicht/schön/selten = 60/180/600 Minuten bzw. 9/27/90 Sterne (`player-figure-shop.ts`). Ehrenteile (Krone, Rüstung, Flügel …) sind nicht käuflich, Gesichter, Statur und Farben bleiben frei. Nichts für Echtgeld, kein Zufall, keine Rückgabe, nichts verfällt. Gesperrtes ist sichtbar und sagt, was fehlt. Keine Schadens- oder Umfall-Animationen; wer rausfliegt, bekommt `heimlaufen`.
- **Von kindlich bis Teenager, im Stil der Welt** (14.12.2026): Statur `klein`/`kind`/`gross` (Kopf um das Kinn skaliert, „groß“ ohne Pausbacken), Brauen und lässige Blicke geben Haltung. Kleidung und Zubehör kommen aus dem Märchen-Königreich der Stilbibel (Narrenhof, Drachenspiel, Taverne), nicht aus der Gegenwart: keine Hoodies, Turnschuh-Marken, Kopfhörer oder Skateboards. Neue Farben aus der Tavernenpalette (Gold, Weinrot, Tannengrün, Nachtblau, Samtviolett).
- **Ohne Lesen bedienbar.** Bildreiter, Kacheln mit der ganzen Figur, Farbkleckse, Zufall, Zurück, Vorlesen (Kinderstimme, sonst Browserstimme).

## Dateien

| Was | Wo |
| --- | --- |
| Beschreibung, Parser, Freischalten, Zufall, Skelett, Clips | `packages/engine/src/player-figure.ts`, Test `packages/engine/test/player-figure.test.ts` |
| Zeichnen (SVG mit Gelenkgruppen), Ausschnitte | `packages/ui/src/figure/figureSvg.ts` |
| Komponente mit Clips (Web Animations, ruhig bei „Bewegung reduzieren“) | `packages/ui/src/figure/PlayerFigure.tsx`, Test `packages/ui/test/player-figure.test.tsx` |
| Speicher (`brett-und-blatt:spielfigur`, Passwechsel, Einstellungsblock `spielfigur`) | `apps/web/src/lib/figureStore.ts`, `passes.ts`, `settingsBlock.ts` |
| Baukasten im Pass (Reiter „Stempel“, Knopf „Spielfigur bauen“) | `apps/web/src/console/pass/ConsoleFigure.tsx` |
| Reaktionsrad: Startreaktionen, 8 Plätze, Sanitizer (#1585) | `packages/engine/src/player-figure-wheel.ts`, Test `packages/engine/test/player-figure-wheel.test.ts` |
| Reaktionsrad: Speicher (`brett-und-blatt:reaktionsrad`, Passwechsel, Einstellungsblock `reaktionsrad`) und Fenster im Baukasten (Knopf „Reaktionsrad“) | `apps/web/src/lib/wheelStore.ts`, `apps/web/src/console/pass/ConsoleReactionWheel.tsx` |
| Prüfstand aller Clips (ohne Menüplatz, nur für die Abnahme; #1678) | `#/figuren`, `apps/web/src/console/figuren/ConsoleFigures.tsx` |
| Baupläne der Klötzchen-Figur, Gesicht als Pixelbild, Clips abtasten (#1587) | `packages/engine/src/player-figure-blocks.ts`, `player-figure-face.ts`, `sampleFigureClip` in `player-figure-clips.ts`, Test `packages/engine/test/player-figure-blocks.test.ts` |
| Klötzchen-Figur in 3D (three.js, nachgeladen) | `packages/figur3d` (`buildFigure3d`, `FigureStage`; leicht: `@brett-und-blatt/figur3d/light`), Test `packages/figur3d/test/figur3d.test.ts` |

## Bewegungen für Spiele (#1583)

- **Katalog:** `FIGURE_CATALOG` in `packages/engine/src/player-figure-clips.ts` nennt 98 Bewegungen in fünf Stufen (1 Kernsatz, 2 Bewegung, 3 Kampf und Zauber, 4 Alltag/Arbeit/Musik, 5 Tier). Ein Spiel ruft immer `figureClipFor(name)`; noch nicht gebaute Bewegungen spielen ihren Ersatz (`stand`). Stufe 1 ist vollständig gebaut. Recherche je Genre: https://claude.ai/artifact/3irxcbEoMr75Le55EZEhWr
- **Clip-Format:** neben `tracks` auch `events` (Zeitpunkte für Regel und Klang, `PlayerFigure.onEvent`), `face` (Gesichter `zu`, `weit`, `froh`, `angestrengt`), `fx` (Sterne, Herzen, Idee, Zzz, Noten, Funken, Glanz, Staub), `hold` (Ball, Würfel, Karte, Stab, Becher, Buch, Kiste), `layer` (ganz, oben, gesicht), `root` (Weg je Durchlauf) und `pet` (Ersatz für das Tier).
- **Skelett:** Unterarme (`foreArmL/R`, Ellbogen bei y 172) und Unterschenkel (`shinL/R`, Knie bei y 220) nur beim Kind. Die Zeichnung schneidet Arm und Bein über Schnittmasken (`figureSvg(…, { idPrefix })`, je Bild eindeutig) und legt eine Scheibe in Ärmel- bzw. Hosenfarbe über die Fuge. Unterarme liegen in einer zweiten Ebene vor Körper und Kopf. Anker: `FIGURE_ANCHORS`.
- **Tests:** Einmalige Clips enden in der Grundhaltung, Schleifen enden, wie sie beginnen; Ereignisse, Gesichter, Effekte liegen im Durchlauf; jeder Katalogname ist abrufbar, für Kind und Tier.
- **Prüfstand:** `#/figuren` zeigt jede Stufe des Katalogs mit sechs Figuren und die gehörten Ereignisse.

## Klötzchen-Figur in 3D (#1587)

Umsetzungsplan: https://claude.ai/artifact/3BzdyFqwPu1wtfxfxFX9Uz (Vorhaben #1587), Recherche https://claude.ai/artifact/9oh3wrpEcp15VB4oQLmVb5. 3D steht neben 2D, ersetzt es nicht.

- **Baupläne (Phase 1):** `figureBlocks(spec, 'person' | 'pet', { head, bot })` liefert Skelett (`rig`, Drehpunkte in Modellkoordinaten), Quader (`blocks`: Gelenk, Maße, Mitte, Drehung, Anstrich mit Farbe, Muster, Gesicht, Durchsicht, Leuchten) und Anker (Hand, Brust, Kopf, Füße, Rücken, Sitz). Maße in Bildpunkten einer Klötzchenseite (16 = ein Block), y oben, Blick nach +z, links wie im 2D-Bild. Jede Form jedes Platzes hat eigene Klötzchen (Test). `FIGURE_BAUPLAENE` nennt die Grundformen; gebaut sind `mensch` und `vierbeiner`, Vogel, Kriecher, Schwimmer und Krabbler stehen als Skelett bereit. Fabelköpfe (`FIGURE_HEADS`: Fuchs, Bär, Hase, Katze, Drache) und der Aufziehschlüssel der Bots (`bot`) sind Optionen, noch nicht Teil des gespeicherten Textes (kommt mit Phase 5).
- **Gesicht:** `figureFacePixels(spec, { face, background })` malt Augen, Brauen und Mund als 16 × 16-Pixelbild (Formen als Textbildchen), `petFacePixels` die Knopfaugen des Tieres; auch die Clip-Gesichter.
- **Zeichner (Phase 3):** `buildFigure3d(spec, { quality: 'einfach' | 'schoen', who, head, bot })` – hart mit Würfeln für Handys, rund mit abgerundeten Würfeln für starke Geräte (`figure3dQuality()`), Toon-Licht in drei Stufen von oben links, Umriss holzbraun `#3f2a18` als Rückseiten-Hülle. `pose(clip, ms)` spielt dieselben Clips wie die 2D-Figur: `sampleFigureClip` tastet die Schlüsselbilder mit derselben weichen Kurve ab, Drehung wird Drehung um z, Versatz mal `unitsPerPixel`; Effekte, Gegenstände und Clip-Gesichter werden eingeblendet.
- **Bewegungsformat v2 (Phase 2):** Schlüsselbilder kennen zusätzlich `rx` (nach vorn kippen) und `ry` (um die Hochachse drehen), nur für 3D. `FigureClip.forward` nennt Gelenke, deren `rot` in 3D ein Schwingen nach vorn ist (`WALK` bei Gehen und Laufen: Arme gegengleich zu den Beinen, Knie nur nach hinten, Tier im Kreuzgang); `sampleFigureClip(clip, ms, { depth: true })` rechnet das um. Die 2D-Figur bleibt unverändert.
- **Mischer (Phase 4):** `mixFigurePoses(unten, oben, schicht, gewicht)` legt eine Bewegung der Schicht `oben` (Kopf, Arme) oder `gesicht` über eine ganze (oben winken, unten gehen; `FIGURE_LAYER_BONES`), `blendFigurePoses` blendet beim Clipwechsel über. `FigureStage` blendet jeden Wechsel 220 ms über und nimmt `over`/`overPlay` für die obere Schicht; im Prüfstand „Mischer: unten weitergehen“.
- **Anzeige:** `FigureStage` (React, eine Leinwand, Ziehen bzw. Pfeiltasten drehen, ruhig bei „Bewegung reduzieren“). Im Pass schaltet „🧊 In 3D“ um; der Prüfstand `#/figuren` hat „2D / 3D hart / 3D rund“, Figurwahl, Fabelköpfe und Aufziehschlüssel.

## Figur im Spieleraum (#1587, Phase 5)

Im Pass schaltet „Meine Spielfigur im Raum zeigen“ `raum:1` im Figurtext. Dann schickt die Web-App die Beschreibung mit `hello` und `setName` (`figureForRoom` in `apps/web/src/lib/figureStore.ts`); der Server nimmt sie nur geprüft in Normalform an (`figureField` in `packages/online/src/names.ts`) und zeigt sie allen als `MemberInfo.figure`. Die Lobby zeigt sie neben Wappen und Namen (`MemberFigure` in `apps/web/src/console/lobby/LobbyRows.tsx`). Protokoll: `docs/protokoll.md`.

## Reaktionsrad (#1585, Stufe A)

Acht Plätze, belegt aus einem Startpaket von 12 Reaktionen (Winken, Jubeln, Klatschen, Lachen, Staunen, Daumen hoch, Traurig, Nachdenken, Tanzen, Herz, Okay, Gute Nacht; `FIGURE_REACTIONS`, jede mit Katalog-Clip, nicht gebaute Bewegungen spielen ihren Ersatz). `sanitizeWheel` verwirft unbekannte Kennungen und füllt auf 8 Plätze auf. Im Baukasten öffnet „Reaktionsrad“ ein Fenster mit 2 × 4 Schaltflächen: Antippen spielt die Reaktion an Kind und Begleittier, „Plätze belegen“ legt eine andere Reaktion auf den gewählten Platz. Bei „Bewegung reduzieren“ bleibt die Figur stehen, die Beschriftung nennt die Reaktion. Noch nicht: Online-Übertragung, Tänze im Takt, Begegnungen, Grundbewegungs-Plätze.

## Grundbewegung, Blinzeln, „Weniger Bewegung“ (#1585, Stufe A, Schritt 2)

- **Plätze:** `FIGURE_MOTION_SLOTS` (`packages/engine/src/player-figure-motion.ts`) nennt für stehen, gehen, laufen, springen, fallen, landen, klettern, kriechen, schwimmen und sitzen je einen Katalognamen; `figureMotion(slot, who)` liefert den Clip (fehlende Bewegungen spielen über `figureClipFor` ihren Ersatz), `figureStandVariants(who)` die Langeweile-Bewegungen von „stehen“ (`FIGURE_IDLE`).
- **Blinzeln:** Eine ruhende Figur (`idle`, Clip `stehen`, Kind sichtbar) blendet alle 3–6 s für 120 ms das Gesicht `zu` über das normale ein (`PlayerFigure`, Web Animations, keine neuen Zeichner). Nicht bei „Bewegung reduzieren“.
- **Weniger Bewegung:** Eigener Schalter neben `prefers-reduced-motion`. UI-Paket: `figureReduced()`/`setFigureCalm()` (`packages/ui/src/figure/calm.ts`), von `PlayerFigure` und `useFigureIdle` gefragt; Web-App: `apps/web/src/lib/figureCalmStore.ts` (`brett-und-blatt:figur-ruhig`, „1“ = an, im Pass-Abgleich wie das Reaktionsrad), Schalter im Fenster „Reaktionsrad“. Ausdrücklich angetippte Bewegungen (`force`) laufen weiter.
- **Blick zum Ziel:** Neue Prop `gaze?: { x, y }` an `PlayerFigure` (-1…1, x rechts, y unten; Kind und Tier). Die Augen liegen in einer eigenen Gruppe `data-gaze` (Kind in `data-face="normal"`, Tier um `petEyes`) und verschieben sich per CSS-Transform um höchstens `GAZE_MAX` (Kind 3, Tier 1,5 SVG-Einheiten) in 150 ms; die Richtung kommt als CSS-Variablen `--gaze-x/-y` am Bild, daher kein Neuzeichnen und kein Konflikt mit Blinzeln und Clips. Bei „Weniger Bewegung“ springt der Blick ohne Gleiten. Hilfsfunktion `gazeOffset` (`packages/ui/src/figure/gaze.ts`, klemmt und ist NaN-sicher). Noch von keiner Oberfläche benutzt.
- **Offen (spätere Schritte):** Online, Tänze, Begegnungen.

## Ein Spiel nutzt die Figur

```tsx
<PlayerFigure spec={figur} clip="jubeln" play={zaehler} who="both" view="all" size={96} />
```

`clip` wählt die Bewegung, `play` zählt hoch zum Wiederholen, `who` lässt nur Kind oder nur Tier bewegen, `person`/`pet` blendet eine Hälfte aus. Gäste und Bots bekommen `figureFromSeed(name)`.

## Stand und nächste Schritte

1. ✅ Grundlage und Baukasten im Pass (#1579): 8 Hauttöne, 7 Frisuren, 5 Augen, 5 Münder, 6 Brillen, 9 Kopfbedeckungen, 5 Oberteile, 4 Unterteile, 3 Schuhe, 5 Extras, 4 Tierarten mit Fell, Muster und eigenem Zubehör, 9 Clips.
2. ✅ Cooler und passender zur Welt (14.12.2026): Statur, Ohren (Elfenohren), Brauen, 3 lässige Blicke, 3 Münder, 5 Frisuren (Seitenscheitel, Undercut, hoher Zopf, Wuschelkopf, Stoppel); Narrenhof (Narrenkappe, Narrenwams, Narrenstrümpfe, Schnabelschuhe, Narrenzepter, Halskrause, Maske), Fantasy aus dem Drachenspiel (Drachenhörner, Drachenflügel, Zauberrobe, Zauberstab, Stirnreif, Amulett, Babydrache als Begleiter), Abenteuer (Kapuze, Waldläufermantel, Lederwams, Wappenrock, Barett, Kopftuch, Augenklappe, Monokel, Reithose, Pluderhose, Stulpenstiefel, Laute).
3. ✅ Bewegungen für Spiele, Schritte 1 bis 3 (#1583): Clip-Format, Skelett mit Ellbogen und Knien, Kernsatz mit 25 Clips, Katalog mit 98 Bewegungen. Weiter laut #1583: Seitenansicht und Stufe 2 (Rübenhügel), Stufe 3 (Drachenspiel-Helden), Stufe 4 und 5, Sprite-Blatt-Export; Spielerchip im Sitzring braucht die Figur im Online-Protokoll.
3a. ✅ Klötzchen-Figur in 3D, Phasen 1 und 3 (#1587): Baupläne, Pixelgesicht, three.js-Zeichner hart und rund, Vorschau im Pass und im Prüfstand. Seit dem zweiten PR auch Bewegungsformat v2 und Mischer. Weiter laut #1587: Einbau in die Spiele, Spielwiese, Export (JS-Paket, glTF, Sprites), Ausdruck online.
3b. ✅ Begleiter = Passtier (14.12.2026): Der Tierbegleiter ist immer das Tier des Passbilds, alle 76 Passtiere in 2D und als Klötzchen (`player-figure-pets.ts`). Im 2D-Bild sind alle Begleiter gleich groß wie die Passbilder, im 3D zeigt sich die echte Größe (Maus bis Elefant).
3c. ✅ Begleiter am Tisch, Prototyp (#1600, 14.12.2026): Passtier neben dem Spielerchip mit Reaktionen (Button Quiz), Siegerehrung mit Tier, Platz 1 in 3D. Weiter: `companionReaction` für weitere Spiele (Plan `begleittier-prototyp.md`, Arbeitspaket 6).
4. Familienbildschirm: Feld im Briefkasten (gleicher Weg wie Passbild und Dorfstand), Renderer in die Startseite kopieren.
5. Seitenansicht je Teil (gespiegelt) für Laufspiele.
6. Geschenk-Gutscheine vom Familienrat (Teil freischalten über den Briefkasten).
7. Spielerchip und Sitzring, dann Rübenhügel als erstes Testgelände; danach Flüsterwald, Mensch ärgere dich nicht, Turmklettern (Sprite-Blatt).
8. Mehr Teile: Kenney „Modular Characters“ (CC0, 425 Teile) als Grundstock prüfen (von der Cloud aus war kenney.nl nicht erreichbar); Tier-Grundformen aus dem Tierbaukasten der Startseite übernehmen.

**Klassen-Schalter für den Laden (15.12.2026, #1603):** Die Leitung einer Klasse kann „Laden für die Spielfigur“ abschalten (`ClassState.shop`, Schalter in der Klassenseite, Gerätemerker `brett-und-blatt:klassen-figurenladen`, `shopAllowed()`). Aus: Der Schalter Schrank/Laden verschwindet, Käufe sind gesperrt; Besitz und getragene Teile bleiben. Ehrenteile sind nie käuflich; Wertmarken tragen nur die Stufe, keine Personendaten.

**Rübenacker mit Passtier (15.12.2026, #1587, Wunsch Cornelius):** Mit „Begleiter am Tisch“ an laufen statt der Hasen die Passtiere der Spieler den Hügel hinauf (Ring in der Spielerfarbe zeigt, wem sie gehören). Mechanik: `GameUi.companionPieces` füllt `BoardProps.seatFigures` (aus `companionSpec` in `Play.tsx`), das Spiel zeichnet `PlayerFigure` im Pass-Tier in einem `foreignObject`. Aus: die gemalten Hasen wie bisher. Weitere Spiele können denselben Weg nehmen.

**Laufen statt Gleiten (15.12.2026, #1583, Wunsch Cornelius):** Ändert sich der Platz einer Figur auf dem Brett, läuft sie den Weg ab statt hinüberzugleiten: `useFigureWalk` (`packages/ui/src/figure/useFigureWalk.ts`) bewegt die Gruppe per Web Animations Feld für Feld in gleichmäßigem Tempo (`walkPlan`, 260 Bildpunkte/s, 0,32–4 s) und meldet `walking` und `facing`. Solange sie unterwegs ist, spielt `PlayerFigure` den Clip `laufen` endlos (neue Eigenschaft `loop`), die Figur lehnt sich in Laufrichtung und trabt mit kleinen Sprüngen im Schritttakt. Erstes Spiel: Rübenacker (Passtier läuft über alle Felder bis zum Ziel, jubelt an der Rübe, steht sonst ruhig). Bei „Bewegung reduzieren“ springt die Figur wie bisher. Weitere Spiele nutzen denselben Haken; eine Seitenansicht fehlt noch.

**Leerlauf (15.12.2026, #1583, Wunsch Cornelius):** Hat eine Figur nichts zu tun, steht sie nicht starr: Sie atmet (`stehen`) und spielt alle 6–14 s (zufällig, damit Nachbarn nicht im Gleichtakt zappeln) eine kleine Bewegung aus `FIGURE_IDLE` – Kind: umschauen, gähnen, strecken, am Kopf kratzen, nicken, winken; Tier: umschauen, gähnen, strecken, schnüffeln, wedeln, hüpfen. Neu gebaut: `umschauen`, `gaehnen`, `strecken`, `kratzen` (Katalog Stufe 4) sowie `schnueffeln` und `wedeln` (bisher Ersatz). Technik: `useFigureIdle`/`nextIdleClip` (`packages/ui/src/figure/useFigureIdle.ts`), eingeschaltet mit `PlayerFigure idle` bei `clip="stehen"`. Im Einsatz: Rübenacker (Passtier zwischen den Zügen), Begleiter am Tisch (zwischen Reaktionen), Pass, Belohnungen im Pass, Mitglieder im Spieleraum. Bei „Bewegung reduzieren“ bleibt es still.

**3D-Begleiter im 3D-Tisch (15.12.2026, #1583, Wunsch Cornelius):** Mit „Begleiter am Tisch“ zeigt der 3D-Modus des Rübenackers die Passtiere als Klötzchen-Figuren statt der Hasen-Modelle, mit Ring in der Spielerfarbe. Ein Stein gehört einem Platz über `PieceLook.owner`; `TableView` bekommt `seatFigures` (aus `Play.tsx` über `Table3D`) und zeichnet dort `PetPiece` (`packages/tisch3d/src/figures/PetPiece.tsx`, baut die Figur mit `buildFigure3d`). Bewegung: `AnimatedPiece` mit `walker` läuft im neuen Stil `walk` (`motion.ts`: Feld für Feld, gleichmäßig nach Weglänge, `WALK_SPEED` 0,15 Tischeinheiten/s, Blick in Laufrichtung über `yaw`) und meldet das über `PieceWalkContext`; die Figur spielt dabei `laufen`, sonst Leerlauf aus `FIGURE_IDLE`; nach dem Lauf behält sie ihre Laufrichtung (Nachtrag 15.12.2026: kein Zurückdrehen zur Kamera). Andere Spiele bekommen 3D-Begleiter, sobald ihre Tischbeschreibung `owner` setzt.

**Reaktionen am Online-Tisch (17.12.2026, Refs #1585, Stufe A):** Online geht nur die Kennung, nie Bewegungsdaten: `{ type: 'react', emoji, clip? }` trägt zusätzlich die id einer Reaktion aus `FIGURE_REACTIONS` (`isClipId`: Kleinbuchstaben, Ziffern, `-`, höchstens 24 Zeichen, sonst fällt nur `clip` weg), der Server reicht es im `signal` mit weiter; Ratenbegrenzung und Stummschaltung gelten wie beim Emoji. Jede Reaktion hat ein Emoji aus `REACTIONS` (`FigureReaction.emoji`, `reactionEmoji`, Rückfall 👍), das als Pflichtfeld mitgeht. Im Reaktionsmenü (`ReactionMenu`) erscheinen mit Spielfigur zusätzlich die acht Reaktionen des eigenen Rads; empfangene Clips merkt `apps/web/src/lib/figureSignals.ts` je Mitglied, `MemberFigure` (Spieleraum) spielt sie ab. Bei „Bewegung reduzieren“ bleibt es beim Emoji-Signal. Offen: Figuren am Spieltisch selbst (nur im Spieleraum gezeigt), 3D-Tisch/VR.
