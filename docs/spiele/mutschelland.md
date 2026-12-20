# Mutschelland – Reutlingen als Welt für Brezelbach

Stand 20.12.2026, Vorhaben [#2081](https://github.com/ichthys2k/brett-und-blatt/issues/2081). Recherche, Quellen und Konzept (Geschichte, Zünfte, Reformation, Mutschel, World Building, Biome): https://claude.ai/artifact/FfVuMSV3bWYfGesHAYzQSZ

**Leitidee:** gleiche Welt, Reutlinger Herz. Die Stadt heißt Mutschelbach, das Spiel, das Land und die 3D-Welt Mutschelland; die Mutschel (acht Zacken) ersetzt die Brezel; die Tiere bleiben.

## Stufen

1. **Umetikettieren (umgesetzt, Chronik 2026-12-20).** Sichtbare Texte; Bezeichner, Routen und Pass-Block bleiben „brezelbach“.
2. **Acht Epochen (Anzeige umgesetzt: Mutschelstern im Backbuch, `packages/brezelbach/src/epochs.ts`; Rest offen).** Acht Durchläufe = acht Zacken: Burgsiedlung (um 1030), Marktrecht (um 1180), Reichsstädtchen (um 1240), Zunftstadt (1343/1374), Reformation (1524), Neuaufbau nach dem Stadtbrand (1726), Fabrikstadt (ab 1859), Großstadt (ab 1988); danach Goldener Stern. Gebäudenamen und Bilder (Salzsiederei → Gerberei an der Echaz, Brücke → Tübinger Tor, Jahrmarkt → Schwörtagsfest, Hofbäckerei → Reichsbäckerei) kommen mit neuen gemalten Bildern; Mutscheltag-Event; Reutlingen-Lernpaket. Tempo per Simulation (`packages/brezelbach/test/balancing.sim.test.ts`) prüfen.
3. **3D-Landschaft und Biome.** Regionen Achalm, Spreuergasse, Gönningen, Echaz, Pomologie; langfristig Biom-Karte, Streaming und Server-Sichtbereiche. Baut auf dem Kenney-Umbau von Brezelbach 3D auf.

## Offen

- Zunftnamen und Deutung der Zacken (Quellen widersprechen sich) mit Heimatmuseum oder Stadtarchiv prüfen; im Spiel als Sage kennzeichnen.
- Neue Bilder: Mutschel als Klickobjekt, Währungssymbol (ersetzt 🥨), Gebäude der Stufe 2.
- Keine Firmennamen, kein 1:1-Stadtwappen, kein Alkohol im Bild.
