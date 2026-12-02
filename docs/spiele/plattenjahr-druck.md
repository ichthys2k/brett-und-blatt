# Plan: Plattenjahr zum Ausdrucken – QR-Karten und Scanner

Dez 2, 2026 · Umgesetzt (D1–D5), in Prüfung · [Issue #1112](https://github.com/ichthys2k/brett-und-blatt/issues/1112) · gehört zu [Plattenjahr](plattenjahr-privat.md) (#759, #1104)

## Kurzfassung

Plattenjahr soll sich als Kartenspiel ausdrucken lassen: vorne ein QR-Code, hinten Jahr, Titel und Interpret. Gespielt wird am echten Tisch nach den Plattenjahr-Regeln; ein Handy scannt die Karte und spielt das Lied über Spotify ab, ohne den Titel zu zeigen.

## Entscheidungen (02.12.2026, Cornelius)

- **Kartengenerator statt fertiger Karten:** ein unverlinkter Knopf „Karten drucken“ im Spiel. Jeder erzeugt Karten aus der eigenen Playlist am eigenen Gerät. Keine fertigen PDFs, keine Liedliste im Repo oder auf der Seite (eine veröffentlichte Edition-1-Liste wäre eine Kopie der Auswahl eines Kaufspiels).
- **Eigener Scanner** statt direkter Spotify-Links (die Spotify-App zeigt Titel und Cover sofort).
- **Beidseitiger Druck (Duplex).**
- **Zusatzbögen:** Spielanleitung und Marken (keine Startkarten).

## Karten

- Quadratisch **6 × 6 cm**, 12 je A4-Bogen (3 × 4), Schnittmarken.
- **Vorderseite:** QR-Code, Schriftzug „Plattenjahr“, kleine Kartennummer (zum Wiederfinden bei Jahreskorrekturen).
- **Rückseite:** Jahr groß, darunter Titel und Interpret.
- **Duplex:** Spalten der Rückseite gespiegelt (Wenden über die lange Kante). **Probeseite zum Ausrichten** mit Versatz-Regler in Millimetern, gespeichert am Gerät.
- **QR-Inhalt:** `https://spiele.lipponer.de/#/plattenjahr/k/<Spotify-Kennung>`. Mit der normalen Handykamera gescannt, öffnet sich ebenfalls die Abspielseite statt Spotify.
- Quelle: das in der Einrichtung geladene Deck mit Jahren nach dem bekannten Vorrang (eigene Korrektur, Edition 1, Albumjahr). Lieder mit Jahr 0 werden nicht gedruckt.
- **Gemischt (02.12.2026, Cornelius):** Vor jedem Druck werden die Karten zufällig gemischt (`shuffleForPrint`), sonst verrieten Nummer und Platz auf dem Bogen die Reihenfolge der Playlist.
- Druck über ein eigenes Fenster wie bei den Klassenkarten (`printChildCards` in `apps/web/src/lib/classPasses.ts`), QR-Codes mit `uqr` (schon im Projekt). Keine neue Fremdbibliothek.

## Scanner

- Unverlinkte Route `#/plattenjahr/scanner` (und `#/plattenjahr/k/<Kennung>` für einzelne Karten). In `consoleTabs.ts` eintragen und als Seite mit oder ohne Rahmen ausweisen (`apps/web/test/consoleTabs.test.ts`, `tests/konsole-routen.test.ts`).
- Kamera bleibt an (`startScan` aus `apps/web/src/lib/qrScan.ts` mit eigenem `accept` für den Kartenlink). Lied startet an zufälliger Stelle (30–60 s), Knöpfe „Nochmal“, „Stopp“, „Nächste Karte“. **Kein Titel, kein Cover.** Aufgedeckt wird die echte Karte.
- **Voraussetzung Spotify Connect:** Das Web Playback SDK läuft nicht in Handy-Browsern. Der Scanner startet das Lied daher über Connect auf einem gewählten Gerät:
  - Lautsprecher, Fernseher oder PC: alles bleibt verdeckt (empfohlen).
  - Spotify-App auf demselben Handy: App und Sperrbildschirm zeigen den Titel, deshalb Hinweis „Handy umdrehen“.
- Anmeldung am Handy einmal über die vorhandene PKCE-Anmeldung; Rückleit-Adressen sind schon eingerichtet.

**Umgesetzt (D2):** Seite `apps/web/src/screens/RecordScanner.tsx` (ohne Rahmen, nachgeladen, Stile `recordScanner.css`, Präfix `pjs-`), Route `recordScanner` in `router.ts` (`#/plattenjahr/scanner`, `#/plattenjahr/k/<Kennung>`), Kartenlinks in `packages/games/record-year/src/card-link.ts` (`cardPath`, `trackFromQr`; liest auch `open.spotify.com/track/…` und `spotify:track:…`). Ohne Spotify-Verbindung verweist die Seite auf die Einrichtung; das Gerät lässt sich dort auch wählen.

**Umgesetzt (D3):** `packages/games/record-year/src/print.ts` (`layoutSheets`, `cardsHtml`, `testSheetHtml`; QR-Codes mit `uqr`, Fehlerkorrektur M), in der Einrichtung die Zeile „Karten drucken“ mit Versatz rechts/unten (±10 mm in 0,5-mm-Schritten, gespeichert in `bub-plattenjahr:druckversatz`), „Probeseite drucken“ und „N Karten drucken“. Die Probeseite trägt nummerierte Kreuze und die Anleitung zum Ausrichten. Drucken mit Größe 100 % (nicht „an Seite anpassen“). Ein Test liest jeden erzeugten QR-Code mit jsQR zurück.

## Zusatzbögen

- **Spielanleitung (1 Seite):** Reihe, Einwurf, Ansage mit „Gilt“/„Gilt nicht“, Stufen, Startmarken. Aus denselben Texten wie die Kurzanleitung im Spiel (`src/meta.ts`), damit nichts auseinanderläuft.
- **Marken:** runde Spielmarken zum Ausschneiden, genug für 8 Personen in der Stufe Profi (5 je Person).

**Umgesetzt (D4):** `rulesAndTokensHtml` in `src/print.ts`, Knopf „Anleitung und Marken“ unter „Karten drucken“. Anleitung (eine Seite) mit Kurzanleitung aus `src/meta.ts`, Tischregeln, Startmarken-Tabelle aus `startTokens` und QR-Code zum Scanner; Markenbogen mit 48 runden Marken (24 mm). Einseitig drucken.

## Schritte

| Schritt | Inhalt |
| --- | --- |
| **D1 Spotify Connect** ✅ 02.12. | Geräteauswahl in `apps/web/public/spotify/bruecke.js` (kann `devices` und `play` mit `device` schon) und in der Oberfläche; nützt auch dem Spiel am Bildschirm. |
| **D2 Scanner** ✅ 02.12. | Routen, Kamera, Abspielen über Connect, ohne Titelanzeige. |
| **D3 Kartendruck** ✅ 02.12. | Reine, getestete Funktion für die Aufteilung auf Bögen (Spiegelung, Versatz), Druckfenster mit QR-Codes, Probeseite, Knopf unter „Jahre prüfen“. |
| **D4 Anleitung und Marken** ✅ 02.12. | Die beiden Zusatzbögen. |
| **D5 Prüfungen** ✅ 02.12. | Test, der jeden erzeugten QR-Code mit `jsqr` zurückliest; Druckvorschau im Browser; `corepack pnpm check`. Probedruck und Spielen mit Spotify macht Cornelius. |

## Was bleibt

- Weiterhin **unverlinkt**: keine Bibliothek, kein Changelog, keine Bildschirmfotos.
- **Spotify-Risiko** wie im [Plan Plattenjahr](plattenjahr-privat.md): Ratespiele sind laut Spotify-Regeln verboten. Eine gesperrte Client-ID macht auch die gedruckten Karten stumm; lesbar bleiben sie.
- Nicht für den Unterricht (Spotify-Konto, echte Liedtexte).
