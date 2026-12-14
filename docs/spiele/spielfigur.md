# Spielfigur: Kind und Tierbegleiter (#1579)

Wunsch Cornelius (14.12.2026): ein vollwertiger Avatar-Baukasten wie bei Anton oder Roblox, mit großer Auswahl an Kleidung und Zubehör, bearbeitet in Brett & Blatt und angezeigt auch am Familienbildschirm. Die Figuren sollen flexibel animiert und in verschiedenen Spielen als Spielcharakter einsetzbar sein, die Tierbegleiter ebenso (animiert, anziehbar, stylebar, spielbar). Konzept mit Recherche (Vorbilder, offene Bausteine, Lizenzen): https://claude.ai/artifact/MDxLrv2UPoCFwxK456XkkC

## Grundsätze

- **Ein Text, kein Bild.** Die Figur ist eine kurze Beschreibung in fester Reihenfolge (`player-figure.ts`), wie das Wappen. Jeder Zeichner (Web, Familienbildschirm, später Sprite-Blatt, 3D, SNES) liest dieselbe Beschreibung; Unbekanntes fällt auf die Vorgabe zurück.
- **Kind und Tier sind ein System.** Gleiche Gelenknamen (`body`, `head`, `armL`, `armR`, `legL`, `legR`, `tail`), gleiche Clips, gleiches Zubehör (Hut, Brille, Halsteil sitzen beim Tier über einen Ankerpunkt am Kopf). Das Passtier (Emoji, Ölbild) bleibt Name im Raum und Wappentier.
- **Teile hängen an Gelenken.** Jede Form ist eine kleine SVG-Funktion in `packages/ui/src/figure/figureSvg.ts`, eingehängt in die Gelenkgruppe, zu der sie gehört. Neue Teile bewegen sich deshalb ohne Zusatzarbeit mit.
- **Kinderregeln.** Aussehen, Farben, Tierart und Fell sind immer frei. Zubehör kommt mit Partien, Stempeln, Siegen und Pokalen (Regeln als Daten in `NEED`), bleibt frei, weil die Zähler nur wachsen. Kein Laden, keine Spielwährung, kein Zufall, nichts verfällt. Gesperrtes ist sichtbar und sagt, was fehlt. Keine Schadens- oder Umfall-Animationen; wer rausfliegt, bekommt `heimlaufen`.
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
| Prüfstand aller Clips | `#/figuren`, `apps/web/src/console/figuren/ConsoleFigures.tsx` |

## Ein Spiel nutzt die Figur

```tsx
<PlayerFigure spec={figur} clip="jubeln" play={zaehler} who="both" view="all" size={96} />
```

`clip` wählt die Bewegung, `play` zählt hoch zum Wiederholen, `who` lässt nur Kind oder nur Tier bewegen, `person`/`pet` blendet eine Hälfte aus. Gäste und Bots bekommen `figureFromSeed(name)`.

## Stand und nächste Schritte

1. ✅ Grundlage und Baukasten im Pass (#1579): 8 Hauttöne, 7 Frisuren, 5 Augen, 5 Münder, 6 Brillen, 9 Kopfbedeckungen, 5 Oberteile, 4 Unterteile, 3 Schuhe, 5 Extras, 4 Tierarten mit Fell, Muster und eigenem Zubehör, 9 Clips.
2. ✅ Cooler und passender zur Welt (14.12.2026): Statur, Ohren (Elfenohren), Brauen, 3 lässige Blicke, 3 Münder, 5 Frisuren (Seitenscheitel, Undercut, hoher Zopf, Wuschelkopf, Stoppel); Narrenhof (Narrenkappe, Narrenwams, Narrenstrümpfe, Schnabelschuhe, Narrenzepter, Halskrause, Maske), Fantasy aus dem Drachenspiel (Drachenhörner, Drachenflügel, Zauberrobe, Zauberstab, Stirnreif, Amulett, Babydrache als Begleiter), Abenteuer (Kapuze, Waldläufermantel, Lederwams, Wappenrock, Barett, Kopftuch, Augenklappe, Monokel, Reithose, Pluderhose, Stulpenstiefel, Laute).
3. Familienbildschirm: Feld im Briefkasten (gleicher Weg wie Passbild und Dorfstand), Renderer in die Startseite kopieren.
4. Seitenansicht je Teil (gespiegelt) für Laufspiele.
5. Geschenk-Gutscheine vom Familienrat (Teil freischalten über den Briefkasten).
6. Spielerchip und Sitzring, dann Rübenhügel als erstes Testgelände; danach Flüsterwald, Mensch ärgere dich nicht, Turmklettern (Sprite-Blatt).
7. Mehr Teile: Kenney „Modular Characters“ (CC0, 425 Teile) als Grundstock prüfen (von der Cloud aus war kenney.nl nicht erreichbar); Tier-Grundformen aus dem Tierbaukasten der Startseite übernehmen.
