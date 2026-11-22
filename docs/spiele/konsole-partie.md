# Konsole in der Partie (Vorhaben #665, Phase 2)

Stand: 22.11.2026 (alle Schritte freigegeben, Deploy je PR nach grüner CI; P1–P9 und P11 umgesetzt). Vorgänger: [Konsole überall](konsole-ueberall.md) (#635, Phase 1, umgesetzt). Maße und Bausteine: [Styleguide](konsole-styleguide.md), Abschnitt 14.

> Außerdem möchte ich später dann auch innerhalb der einzelnen Spiele eine durchgängige UI haben, die sich an SteamOS orientiert. Das aber erst in der nächsten Phase. (Cornelius, 21.11.2026)

Der maßgebliche Stand der Aufgaben steht in den Issues (#665 und Unter-Issues #666–#677). Diese Seite erklärt den Zusammenhang und sammelt, was umgesetzt ist.

## 1. Worum es geht

Phase 1 hat alle Menüs neu aufgesetzt. Phase 2 bringt dieselbe Formensprache in die Partie: Spieltisch-Rahmen, Leisten, Fenster, Ergebnis, Online-Raum im Spiel, Lernrunde, Tisch-Bildschirm und zuletzt die Oberflächen der 56 Spiele.

## 2. Festlegungen

1. **Spielregeln, Spielstand, Bots, Protokoll und Zugtexte bleiben unberührt.** Spielbretter, Karten und Figuren behalten ihr Aussehen; umgestellt werden Knöpfe, Leisten, Anzeigen und Fenster.
2. **Nur in der Konsole:** Neue Regeln stehen unter `:root[data-shell='console']`; „Klassisch“ ist eingefroren (#635) und bleibt unverändert.
3. **Ein Tisch, zwei Aussehen:** `GameTable` bleibt eine Komponente mit einer Logik; die Konsole setzt die Klasse `kns-table` und gestaltet die Bereiche über Haken (`bub-play-head`, `bub-play-side`, `bub-play-bar`, `bub-play-controls` …) in `console.css`. Wo sich Verhalten unterscheidet (Rückfragen, Menü „⋯“, Leisten), wird es dort umgeschaltet, ohne Logik zu verdoppeln.
4. **Bausteine in `packages/ui/src/konsole/`**; fehlt einer, kommt er dorthin und auf die Schauseite.
5. **Hochformat zuerst prüfen**, dann Querformat; Controller, Maus und Finger.

## 3. Bestandsaufnahme (22.11.2026)

- Kein Teil der Partie nutzt bisher `kns-`; angeglichen sind nur Tastenleiste und Bildschirmtastatur (U15).
- `screens/Play.tsx` (1.136 Zeilen), darin `GameTable` (≈ 950 Zeilen) für Partie, Online-Raum und Tisch-Bildschirm; Layout über `tableLayout` (`ring | side | bar | rail`).
- Fenster und Leisten: `Ceremony`, `RoundSummary`, `CustomCardsOverlay`, `CardInspect`, `SoundControl`, `HowToOverlay`, `ModeratorPanel`, `VoiceMenu`, `ReactionMenu`/`SignalToasts`, `AfterGameBar`, `TakeBackBar`, `DrawOfferBar`, `Replay`, `Notes`, `MoreMenu`, `PieceSetQuick`, `MoveCarouselBar`.
- Browser-Rückfragen nur noch in `Play.tsx` und `ModeratorPanel.tsx`.
- Spiel-Oberflächen: 383 eigene Knöpfe in 53 von 58 Spielen, eigene Fenster in 10 Spielen.

## 4. Schritte

| Schritt | Issue | Inhalt | Braucht |
|---|---|---|---|
| P1 | #666 | Bausteine für den Spieltisch | – |
| P2 | #667 | Spieltisch-Rahmen | P1 |
| P3 | #668 | Rückfragen und Menü „⋯“ | P1, P2 |
| P4 | #669 | Leisten der Partie | P1, P2 |
| P5 | #670 | Fenster der Partie | P1 |
| P6 | #671 | Siegerehrung und Rundenübersicht | P1 |
| P7 | #672 | Online-Raum in der Partie | P2–P5 |
| P8 | #673 | Lernrunde | P1 |
| P9 | #674 | Großansicht | – |
| P10 | #675 | Spiel-Oberflächen (P10a Spielstube, P10b Kartentisch, P10c Festsaal, P10d Schreibstube) | P1–P5 |
| P11 | #676 | Tisch-Bildschirm und Beamer | P2 |
| P12 | #677 | Abschluss | alle |

## 5. Umgesetzte Schritte

- **P1 Bausteine (#666, 22.11.2026):** `KnsGameBar`, `KnsIconButton`, `KnsToolbar`, `KnsSheet`, `KnsSeatRow` in `packages/ui/src/konsole/table.tsx`; `KnsDialog` bekommt `layerClassName`; Schauseite „Spieltisch“; Styleguide Abschnitt 14; Test `packages/ui/test/konsole-table.test.tsx`.
- **P2 Spieltisch-Rahmen (#667, 22.11.2026):** `screens/Play.tsx` setzt in der Konsole `kns-table` am Tisch und Haken an Kopfzeile (`bub-play-head`), Seitenleiste/Schublade (`bub-play-side`, `data-drawer`), eingeklappter Leiste/Schiene (`bub-play-bar`, `data-orientation`), Menüknopf, Statuszeile und Steuerung; `MoreMenu` (`bub-more-menu`) und `PieceSetQuick` (`bub-pieceset-quick`) ebenso. Aussehen in `console/console.css` nach den Bausteinen aus P1: Kopfzeile wie `KnsGameBar`, Zeichen-Knöpfe rund wie `KnsIconButton`, Spielerliste wie `KnsSeatRow`, Schublade wie `KnsSheet`. Abweichung vom Issue: kein eigener Hook `useGameTableModel` und keine zweite Tisch-Komponente – eine Darstellung mit Konsolen-Aussehen verdoppelt nichts und lässt „Klassisch“ unberührt.
- **P3 Rückfragen und Menü „⋯“ (#668, 22.11.2026):** Aufgeben, Neu starten und Zur Lobby (`screens/Play.tsx`) sowie Neu starten, Zur Lobby, Platz räumen und Entfernen (`components/ModeratorPanel.tsx`) fragen über `askConfirm` mit Handlungs-Knöpfen; `tests/konsole-routen.test.ts` erlaubt `window.confirm` jetzt nirgends mehr. `MoreMenu` öffnet in der Konsole eine Schublade (`KnsSheet`, Knöpfe über die volle Breite, `bub-more-sheet`); ein Knopf schließt sie, das Aufklappfeld Figurensatz nicht.
- **P4 Leisten der Partie (#669, 22.11.2026):** Bitten und Angebote (`bub-draw`: Zurücknehmen online, Remis in den Spielen), Hinweise über dem Spielfeld (`bub-play-notice`: kein Tipp, Handansicht, Platz zurücknehmen), Revanche/Abstimmung (`bub-after`), Notizblock (`bub-notes`), Nachspielen (`bub-replay-bar`) und Zug-Karussell (`bub-carousel-bar`) bekommen in `console/console.css` das Aussehen von `KnsBanner`, `KnsButton` und `KnsIconButton`. Abweichung vom Issue: Bitten bleiben an ihrem Platz (über bzw. neben dem Spielfeld) statt in einem eigenen Stapel; Notizen und Nachspielen bleiben Flächen über dem Spielfeld statt Schublade – beide brauchen den Platz des Spielfelds.
- **P5 Fenster der Partie (#670, 22.11.2026):** Regeln (`components/HowTo.tsx`, `HowToOverlay`) als `KnsDialog` mit der Liste der Spielseite; Ton (`components/SoundControl.tsx`) öffnet in der Konsole `console/ConsoleSoundSheet.tsx` – Schublade mit denselben Zeilen wie Optionen → Ton, Playlist (`KnsChoiceRow`), laufendem Stück (⏭) und „Alle Stücke“ (Musikliste im `KnsDialog`). Moderation, Kartensatz (Anki), Musikliste, Sprachchat und Reaktionen behalten ihren Aufbau und bekommen über `bub-game-panel` das Aussehen von `KnsDialog`; Reaktionen anderer (`bub-signal`) wie kleine Meldungen. Abweichung: Moderation, Sprachchat und Reaktionen nicht als eigene Konsolen-Zeilen neu gebaut (viel Online-Logik, kaum Nutzen gegenüber dem angeglichenen Aussehen).
- **P6 Ergebnis (#671, 22.11.2026):** Siegerehrung (`components/Ceremony.tsx`) und Rundenübersicht (`RoundSummary` aus `packages/ui`) behalten Aufbau, Wertung und Bewegung; in der Konsole bekommen Karte, Titel (`--kns-hero`), Plätze (wie `KnsSeatRow`), Schließen (44 px) und die nächsten Schritte (große Knöpfe, „Spielfeld ansehen“ als stiller Knopf) ihr Maß aus `console/console.css`. A steht wie bisher auf der Hauptaktion (Revanche bzw. Nochmal).
- **P9 Großansicht (#674, 22.11.2026):** `CardInspect` behält Inhalt, Größenregeln und Auslöser (X am Controller – steht schon in der Tastenleiste –, Taste `i`, Rechtsklick, Schweben, langes Drücken); in der Konsole bekommt das Fenster das Aussehen von `KnsDialog` (`console/console.css`).
- **P8 Lernrunde (#673, 22.11.2026):** `Session` (`screens/Learn.tsx`, in der Konsole in `ConsoleLearnPack` eingebettet) bekommt Haken (`bub-learn-session`, `bub-learn-status`, `bub-learn-answers`) und in `console/console.css` Konsolen-Maße: „Antwort zeigen“ und die vier Bewertungen als große Knöpfe (8 u hoch), „Aufhören“ als stiller Knopf. A zeigt die Antwort bzw. wählt die fokussierte Bewertung (Vorgabe „Gut“), das Steuerkreuz wechselt. Abweichung vom Issue: kein eigener Hook `useLearnSession` – die Darstellung ist dieselbe Komponente, nur im Konsolen-Maß.
- **P7 Online-Raum in der Partie (#672, 22.11.2026):** Zustände des Raums (verbinden, nicht gefunden, entfernt, veraltet, verlassen) als Konsolen-Seite im Rahmen (`Notice` in `screens/Room.tsx`, Laden über `ConsoleLoading`); Turnier-Warteseite als `KnsPage` mit `KnsSeatRow`; Hinweis, Fehler und „Verbindung wird wiederhergestellt“ wie `KnsBanner` (`bub-room-banner`); Serienstand als Hinweis (`bub-play-notice`), Raum-Code am Tisch (`bub-play-invite`). Spielleitung, Plätze und Beitrittsanfragen liegen in der Seitenleiste bzw. Schublade und nutzen deren Knopf-Stil aus P2. Geprüft mit lokalem Spieleserver: Raum eröffnen, zweites Gerät setzt sich, Partie starten, Menü am Handy.
- **P11 Tisch-Bildschirm und Beamer (#676, 22.11.2026):** Lobby des Tisch-Bildschirms (`screens/Display.tsx`: Plätze `bub-display-seat` mit Akzentrand, Raum-Code, Vollbild-Knopf `bub-display-full`, Wiederverbinden als `bub-room-banner`) und Turnier-Beamer (`bub-beamer` in `screens/Tournament.tsx`) mit den Formen und Farben der Konsole; die großen, mitwachsenden Schriftgrößen für die Entfernung bleiben. Die Partie auf dem Tisch-Bildschirm nutzt den Spieltisch aus P2. Geprüft mit lokalem Spieleserver (1920 × 1080).
- **P10a Spielstube (#675, Pilot, 22.11.2026):** Leitfaden im Styleguide (Abschnitt 15) und gemeinsame Klassen `bub-game-button`, `bub-game-primary`, `bub-game-icon` in `packages/ui/src/konsole/konsole.css`; markiert in Schach (Chronik, Hinweise, Rückschau, Editor), Vierer-Schach (Werkzeugleiste, Remis-Anspruch, Umwandlung abbrechen, Chronik, Editor), Go (Passen, Weiterspielen, Wertung annehmen, SGF speichern/laden, SGF-Fenster als `bub-game-panel`), Dame (Verlauf), Sternhalma (Passen, Drehen), Drachentürme (Passen). Gomoku, Mühle, Reversi, Ultimate Tic-Tac-Toe und Tic-Tac-Toe haben keine eigenen Aktionsknöpfe; die Pfeile über den Spalten in Vier in einer Reihe gehören zum Brett und bleiben. Nach Durchsicht durch Cornelius folgen Kartentisch, Festsaal und Schreibstube.
- **P10b Kartentisch (#675, 22.11.2026):** Aktionsknöpfe aller 17 Kartenspiele markiert (Gebote und Ansagen in Skat, Schafkopf, Doppelkopf, Binokel – farbige Gebote als Hauptaktion –, Einsätze in Poker, Ziehen/Sortieren/„Eins!“ in Eins!, Mau-Mau, Elf zuerst!, Drachenspiel mit Deckbau und Solo, Narrenhof mit Atelier, Quartett, Schwarzer Peter, Kartenblitz, Speed, Präsident). Fenster mit hellem Grund (Poker, Mau-Mau) tragen `bub-game-panel`; die dunklen bzw. gemalten Fenster von Eins!, Drachenspiel und Narrenhof behalten ihr Aussehen (helle Schrift auf eigenem Grund). Tipp-Markierungen über die Fläche (`go-hinted`, `ds-hinted`, `sparkle`) erscheinen in der Konsole als Hauptaktion. Ausnahme Mau-Mau: Die Knöpfe am Tisch (Ziehen/Passen, „Mau“) bleiben unmarkiert, weil der Stapel mit 5 Plätzen bei 1024 × 768 sonst zu klein wird (Rauchtest). Markiert mit einem Skript nach festen Regeln je Spiel (`bub-game-button` an die erste Klasse des Knopfs), danach von Hand nachgezogen.
- **P10c Festsaal (#675, 22.11.2026):** Aktionsknöpfe in 18 der 23 Spiele markiert (Wortgitter, Wort-Salat, Kategorien-Sprint, Verboten!, Wer bin ich?, Bibel-Quiz, Schätzmeister, Zeitstrahl, Nicht ärgern!, Marktplatz, Domino, Farbe & Form, Schiffe versenken, Mäxle, Würfelblock, Tiefflug, Bingo, Wölfe im Schafspelz). Spielsteine, Tasten, Antwortkarten und Felder bleiben Teil des Spiels; Rübenacker, Mehrheitsfrage, Fix gefunden!, Paare finden und Galgenmännchen haben keine eigenen Aktionsknöpfe. Neu in `konsole.css`: `bub-game-danger` (heikle Aktion, z. B. „Zweifeln“ in Mäxle) und Hervorhebungen, die ein Spiel je nach Lage setzt (`wg-primary`, `ff-primary`, `bb-ws-btn-submit`, `mkt-btn-main`, `bg-ready`, Tipps `mkt-btn-hint`, `mx-hint`), dazu Umschalter `lf-button-on` wie gedrückt.
- **P10d Schreibstube (#675, 22.11.2026):** Zielzahl und Rechenmauer (Hauptaktion „einloggen“ bzw. „Mauer prüfen & einloggen“); die Tasten der Enten-Rallye und die Felder im Teilergitter gehören zum Spiel und bleiben. Damit ist P10 vollständig.

## Abschlussprüfung (P12, #677, 22.11.2026)

**Gesamtprobe der Partie** (`node scripts/konsole-gesamtprobe.mjs --partie`, in der CI mit `--stichprobe`: Schach, Go, Skat, Poker, Drachenspiel, Wortgitter, Mäxle, Marktplatz, Zielzahl): jedes spielbare Spiel per `autostart` in vier Größen (390 × 844, 844 × 390, 1280 × 800, 1920 × 1080) mit Controller und Finger. Geprüft werden Breite, Ziele ab 44 px am Tisch (Kopfzeile, Leisten, Fenster und `bub-game-button`; die Felder und Steine des Bretts misst `controller-audit.mjs`), Namen aller Bedienelemente und Konsolenfehler. Ergebnis: 58 Partien × 4 Größen × Controller und Finger = 464 Aufrufe, alle ohne Befund; Stichprobe der CI etwa 2 Minuten, alle Spiele etwa 12 Minuten. Versteckte Auswahlfelder (`sr-only`, z. B. Figurensätze) zählen mit der Fläche ihres Labels.

**Barrierefreiheit am Tisch:**

| Prüfung | Ergebnis |
|---|---|
| Tastatur allein | Schach 26, Skat 17, Mäxle 7 Ziele mit Tab erreichbar, alle mit sichtbarem Fokusrahmen; Esc schließt Fenster. |
| Kontrast Spielknöpfe (Text ≥ 4,5 : 1, Rand ≥ 3 : 1) | `bub-game-button` 13,0–15,8; Hauptaktion 6,0–9,2 (Rand 5,3–8,3); Gefahr 5,4–7,0 (Rand 4,8–6,9) in Schlicht und Taverne, hell und dunkel. Der Rand normaler Knöpfe ist wie bei `KnsButton` nur zart; erkennbar sind sie an Fläche und Schrift. |
| Schriftgrad 200 % | Schach, Skat, Mäxle, Wortgitter, Zielzahl, Poker bei 390 × 844 und 1280 × 800: nichts breiter als das Fenster, kein Knopf abgeschnitten. |
| `prefers-reduced-motion` | Die Konsole fügt dem Tisch keine eigenen Übergänge hinzu; Schublade und Fenster ruhen wie in Phase 1, Bewegungen der Spiele folgen deren eigener Einstellung. |
| Bildschirmleser (Stichprobe) | Je Partie genau eine Hauptüberschrift (Spielname), ein `main`, Ansagebereiche (`aria-live`) für Zug und Meldungen, der Platz am Zug mit `aria-current`. „So geht's“ als Fenster mit `aria-modal`, Namen und Fokus darin. |

Offene Mängel: keine.

**Entscheidung zu #664 (Cornelius, 22.11.2026):** Wenn „Klassisch“ entfernt wird, fällt auch die klassische Partie weg, nicht nur die Menüs. Danach gibt es nur noch die Konsole; die Spiele behalten ihr eigenes Aussehen der Bretter, Knöpfe und Fenster kommen aus den `bub-game-*`-Klassen.
