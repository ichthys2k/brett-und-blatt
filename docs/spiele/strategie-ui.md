# Strategie-UI: eine Oberfläche für Strategie, Aufbau, Fabrik und Welt-Editor

Stand 21.12.2026. Konzept und klickbarer Prototyp: https://claude.ai/artifact/YJu5yK1ZuKuk9f8Hppcgth. Baut auf `packages/hud` auf (`SelectionPanel`, `CommandCard`, `Minimap`, `SelectionLayer`, `RadialMenu`, `light/select.ts`, `HudSpec`), Zonenordnung in [`hud-genres.md`](hud-genres.md), Editor in [`welt-editor.md`](welt-editor.md). Gewaltfrei, keine Waffen.

## Entscheidungen (Cornelius, 21.12.2026)

1. **Minikarte unten links** in den Modi Befehlen, Fabrik und Werkstatt (Fußleiste Karte | Auswahl | Raster); das Leuteband bleibt oben rechts.
2. **Kamera mit Pfeiltasten, Bildschirmrand und Mittelklick**, nicht mit WASD, weil das Raster W A S D belegt.
3. **Schnellring plus Flächenwerkzeug plus feste Schnellleiste** (anpinnbare Lieblingsbefehle, wie Factorios Schnellleiste).
4. **Symbole zuerst als Striche**, der Aufkleberstil (`packages/ui/src/icons/farbig`) folgt später.
5. **Erste Nutzer:** Sammelfieber (Befehlen) und der Weltbau-Editor (Werkstatt, `packages/weltbau`, nur Desktop).

## Leitsätze

- Knöpfe sind Symbole; Zahlen neben Symbolen; Name, Taste, Kosten und Sperrgrund als Tipp (Hover, Antippen und Halten, Fokus) und im `aria-label`. Gesperrt heißt mit Grund („Es fehlen 2 Holz“).
- Eine Fußleiste je Modus, nur der Inhalt wechselt. Befehlsraster 3 × 3 auf `KeyboardEvent.code` `KeyQ KeyW KeyE / KeyA KeyS KeyD / KeyZ KeyX KeyC` (Beschriftung nach echtem Layout, bei QWERTZ Y X C). Oben links der häufigste Befehl.
- Gruppen 1–4: Umschalt+Ziffer merkt, Ziffer ruft, zweimal Ziffer springt die Kamera hin. Leertaste springt zum letzten Ereignis.
- Erst planen, dann tun: Geisterbild mit Einrasten und Kollisionsfarbe, alles mit Rückgängig (100 Schritte).
- Ebenen auf Karte und Bühne: eine Farbe, eine Bedeutung; Lücken werden gezeigt; die passende Ebene schaltet sich beim Wählen eines Bauwerks ein.
- Verben: Gehen, Halten, Sammeln, Bauen, Heimbringen, Zone, Ping, Folgen, Reparieren. Keine Gewaltwörter (`HUD_VIOLENCE_WORDS`).

## Modi

| Modus | Auswahl | Raster | Schnellring |
|---|---|---|---|
| Befehlen | Helfer, Tiere | Gehen, Halten, Sammeln, Bauen, Heimbringen, Zone, Ping | Sammeln hier, Gehen, Halten, Ping, Zone, Heimbringen |
| Fabrik / Aufbau | Bauwerke, Maschinen | Band, Maschine, Truhe, Planen, Bauen lassen, Drehen, Pipette, Rückgängig, Entfernen | Pipette, Drehen, Kopieren, Entfernen, Plan, Rückgängig |
| Werkstatt | Teile, Gruppen | Auswählen, Setzen, Haus, Straße, Gelände, Fläche, Pipette, Rückgängig, Wiederholen | Duplizieren, Drehen, Entfernen, Pipette, Fläche, Rückgängig |

Schnellring: Rechtsklick 0,25 s halten (Maus), langes Drücken (Finger), LB halten (Controller), Taste `F` bleibt offen. Flächenwerkzeug: Rahmen, später Pinsel; Ergebnis ist eine Zone (Sammeln, Bauen, Gelände). Schnellleiste: eine Reihe mit höchstens sechs anpinnbaren Befehlen, Umschalt+1 bis 6 bei Fabrik und Werkstatt (in Befehlen gelten Ziffern für Gruppen).

## Neue Bausteine

Rein in `packages/hud/src/light/`: `deck.ts` (Zonen, Raster-Belegung), `hotgrid.ts`, `area.ts`, `plan.ts` (Geister, Einrasten, Kollision), `layers.ts`, `history.ts`. React in `packages/hud/src/`: `CommandDeck`, `IconTip`, `QuickRing`, `QuickBar`, `AreaTool`, `GhostLayer`, `ToolRail`, `Palette`, `Inspector`, `StatSpark`, `MapLayers`. Alle melden nur Wünsche (`onIntent`). `HudSpec` bekommt `deck`; `hudContractChecks` prüft: höchstens neun Raster-Plätze, `aria-label` und Sperrgrund je Knopf, keine Gewaltwörter, Tasten nach Position ohne Doppelbelegung.

## Etappen

- **S0** diese Spezifikation und Issues.
- **S1** `CommandDeck`, `hotgrid`, `IconTip`, Symbolsatz „Befehle“ (Strich, rund 45).
- **S2** Karte: Ebenen, große Karte, Ping, Kamera-Lesezeichen, Ereignissprung, Rechtsklick-Befehl.
- **S3** `QuickRing`, `QuickBar`, `AreaTool`.
- **S4** Planen: Geisterbilder, Einrasten, Pipette, Kopieren, Drehen, Spiegeln, Bauplan-Bibliothek.
- **S5** Werkstatt: `ToolRail`, `Palette`, `Inspector`, Verlauf; Weltbau-Oberfläche wechselt auf die Bausteine.
- **S6** `StatSpark`, Ereignisleiste, Engpasshinweise in Worten.
- **S7** Touch (Raster 3 × 2, Lasso), Controller (Kreisauswahl, Ring), Proben; VR-Tafeln später.

## Bausteine für RTS und MOBA (21.12.2026)

Für [Farbenland und Schneeball-Arena](strategie-spiele.md), alle in `packages/hud` (Rechnungen und Typen in `src/light/strategy.ts`). Sie lesen keinen Weltzustand (Werte hinein, Rückrufe hinaus), nehmen dem Spiel keinen Fokus und brauchen keine `HudRoot`.

| Baustein | Zweck |
|---|---|
| `StratFrame`, `useStratForm` | Rahmen für Desktop (Fußleiste, mit `footer="floating"` ohne; für die Arena empfohlen), Handy quer und hoch; freie Fläche reicht Zeiger durch. Kartengröße: `stratMapSize(form)` |
| `AbilityBar` | Fähigkeiten mit Abklingkranz, Rang, „+“; auf dem Touchscreen Ziehen zum Zielen, zurück in die Mitte oder auf „Abbrechen“ verwirft; `compact` = Daumenbogen mit Hauptknopf |
| `ResourceBar`, `ScoreBar` | Vorräte; Teamanteile (oder `leftText`/`rightText`) mit Uhr |
| `ProductionPanel`, `UnitCards`, `ControlGroups` | Warteschlange, Figurenkarten (ab 13 je Art), Gruppen |
| `AlertStrip` | Meldungen mit `pushAlert` (Sperrzeit je Art, höchstens vier), `dismissAlert`, `expireAlerts` (Zeiten in ms) |
| `StrategyMap` | Gelände, Farbe, Nebel, Zeichen, Kamerarahmen, Zurufe; Farben als `#rgb`/`#rrggbb`; `version` bei Rasteränderungen erhöhen, `bounds`/`teamColors` stabil halten |
| `PhraseWheel` | feste Zeichen und Sätze fürs eigene Team, kein Freitext |
| `TeamBoard`, `ShopWindow` | Teamtafel ohne Punkte einzelner; Bude mit Sperrgrund in Worten |

Mehrere Teile in einem Platz des Rahmens stapelt die Klasse `hud-stack`. Die Strichsymbole (Vorräte, Gebäude, Figuren, Fähigkeiten, Ausrüstung, `karo`, `blatt`) stehen in `light/symbols.ts`.
