# Konsole in der Partie (Vorhaben #665, Phase 2)

Stand: 22.11.2026 (Plan angelegt, alle Schritte freigegeben; P1 in Arbeit). Vorgänger: [Konsole überall](konsole-ueberall.md) (#635, Phase 1, umgesetzt). Maße und Bausteine: [Styleguide](konsole-styleguide.md), Abschnitt 14.

> Außerdem möchte ich später dann auch innerhalb der einzelnen Spiele eine durchgängige UI haben, die sich an SteamOS orientiert. Das aber erst in der nächsten Phase. (Cornelius, 21.11.2026)

Der maßgebliche Stand der Aufgaben steht in den Issues (#665 und Unter-Issues #666–#677). Diese Seite erklärt den Zusammenhang und sammelt, was umgesetzt ist.

## 1. Worum es geht

Phase 1 hat alle Menüs neu aufgesetzt. Phase 2 bringt dieselbe Formensprache in die Partie: Spieltisch-Rahmen, Leisten, Fenster, Ergebnis, Online-Raum im Spiel, Lernrunde, Tisch-Bildschirm und zuletzt die Oberflächen der 56 Spiele.

## 2. Festlegungen

1. **Spielregeln, Spielstand, Bots, Protokoll und Zugtexte bleiben unberührt.** Spielbretter, Karten und Figuren behalten ihr Aussehen; umgestellt werden Knöpfe, Leisten, Anzeigen und Fenster.
2. **Nur in der Konsole:** Neue Regeln stehen unter `:root[data-shell='console']`; „Klassisch“ ist eingefroren (#635) und bleibt unverändert.
3. **Logik zuerst herauslösen**, dann darstellen (wie Phase 1): `GameTable` bekommt einen Hook, den beide Darstellungen nutzen.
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
