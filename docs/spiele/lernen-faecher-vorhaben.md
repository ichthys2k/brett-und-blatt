# Lernen: weitere Fächer und vier neue Bausteine (Vorhaben #2019)

Stand: 19.12.2026. Umsetzungsplan zur Recherche [`lernen-weitere-faecher-recherche.md`](lernen-weitere-faecher-recherche.md) (#1733). **Alles hier ist Idee (`status: Idee`)**; freigeben (`status: Ready`) kann nur Cornelius, Schritt für Schritt. Das Vorhaben ist **optional und nachrangig**: Es läuft nur, wenn in der Woche Tokens übrig sind.

## Reihenfolge der Fächer

Geschichte → Erdkunde → Englisch → Biologie und Chemie → Latein und Französisch → Deutsch → Musik (Empfehlung der Recherche, Abschnitt 1). Die vier neuen Bausteine werden **kurz vor dem Fach** gebaut, das sie braucht:

| Baustein | Issue | Gebraucht von |
|---|---|---|
| Tippantwort (Wörter/Sätze) | #2021 | Englisch, Chemie, Latein, Französisch, Deutsch |
| Bild-Hotspot (Beschriften/Antippen) | #2023 | Biologie, Chemie, Erdkunde-Karte |
| Wortform-Tabelle | #2028 | Latein, Französisch |
| Notenbild | #2032 | Musik |

## Die Schritte

Aufwand in **Einheiten** (Klein = 1, M = 3, L = 5). Eine Einheit ist ein überschaubarer Sitzungsabschnitt; wie viele Tokens das sind, sieht man nach dem ersten Schritt (siehe „Eichen“). Die Modellempfehlung steht auch im jeweiligen Issue. Leitlinie (Projektregel „an günstige Modelle delegieren“): **Sonnet für Code und Inhalte, Opus nur für kurze Entwürfe, Haiku nur für mechanische Arbeit** (Formatieren, Schlagwörter, Testläufe), weil Fachinhalte und Lizenzen Sorgfalt brauchen.

| Tag | Issue | Schritt | Größe | Modell | Hängt an |
|---|---|---|---|---|---|
| Do | #2020 | Geschichte: Themenplan und Pakete | M | Sonnet | – |
| Do | #2021 | Baustein Tippantwort | M | Sonnet | – |
| Do | #2022 | Englisch: Wortschatz-, Satz-, Verbpakete | L | Sonnet | #2021 (weich) |
| Fr | #2023 | Baustein Bild-Hotspot | L | Opus (Entwurf), Sonnet | – |
| Fr | #2024 | Erdkunde: Themenplan und Pakete | M | Sonnet | – |
| Fr | #2026 | Biologie: Pakete und Bildbeschriftung | M | Sonnet | #2023 (Textteil sofort) |
| Fr | #2027 | Chemie: Periodensystem und Formeln | M | Sonnet | #2023, #2021 |
| später | #2025 | Erdkunde: Karte „Ort antippen“ | L | Sonnet | #2023, #2024 (hart) |
| später | #2028 | Baustein Wortform-Tabelle | L | Opus (Entwurf), Sonnet | – |
| später | #2029 | Latein | M | Sonnet | #2028 (hart) |
| später | #2030 | Französisch | M | Sonnet | #2028 (hart) |
| später | #2031 | Deutsch | M | Sonnet | #2021 (weich) |
| später | #2032 | Baustein Notenbild | L | Opus (Entwurf), Sonnet | – |
| später | #2033 | Musik | M | Sonnet | #2032 (hart) |

Summe: etwa 51 Einheiten. **Donnerstag** (Geschichte, Tippantwort, Englisch) sind 11, **Freitag** (Hotspot, Erdkunde, Biologie, Chemie) 14 Einheiten. Der Rest ist „nur bei Rest-Tokens“.

## So gibst du es weiter

1. Cornelius setzt **nur die Schritte des Tages** auf `status: Ready` (jeder Schritt einzeln, nie das Eltern-Issue #2019).
2. Ein Agent (beliebiger, auch anderes Modell) folgt [`.agent/workflows/issue-bearbeiten.md`](../../.agent/workflows/issue-bearbeiten.md): 🔒-Kommentar, eigener Zweig, Umsetzung nach „Fertig, wenn“, PR mit `Refs #<Nr>`, danach `status: Review`. Alles Nötige steht im Issue selbst (Ziel, Kästchen, Links, Modell).
3. Jeder Schritt ist **in sich abgeschlossen** und lässt `main` grün: Pakete ohne Baustein sind nutzbar, ein Baustein ohne Fach ist mit seinem Beispielpaket prüfbar. Wer mittendrin abbrechen muss (Token-Limit), schreibt den Stand ins Issue und gibt mit „🔓 Freigegeben: …“ ab.
4. Nach `main` geht nichts ohne Cornelius' Wort „deploy“.

## Eichen und Notbremse

- **Eichen:** Nach dem ersten Schritt (Geschichte, 3 Einheiten) notiert Cornelius den Tokenverbrauch; daraus ergibt sich, wie viele Einheiten für Do/Fr reichen. Die Reihenfolge der Tabelle bleibt, vorn abbrechen ist unschädlich.
- **Günstigste Reihenfolge bei knappen Tokens:** erst die Fachschritte ohne Baustein (Geschichte, Erdkunde-Pakete, Deutsch-Textteil), dann Tippantwort, dann die großen Bausteine (Hotspot, Wortform, Notenbild).
- **Nicht im Rahmen:** Physik (#1862/#1863) und Informatik (eigener Thread).

## Regeln für alle Schritte

- Fremdinhalte nur CC0, CC BY, CC BY-SA 4.0 oder gemeinfrei, nie NC/ND; Lizenz **vor** Übernahme gegen die Originalseite prüfen (die Tabelle der Recherche stammt aus Erinnerung) und in `THIRD_PARTY.md` eintragen. Lehrbuchvokabular, Duden, Oxford-Listen nicht übernehmen.
- Bildungsplan-Themen (Quelle bildungsplaene-bw.de, Abrufdatum nennen) in einem Themenplan je Fach, Vorbild [`mathe-lehrplan-bw.md`](mathe-lehrplan-bw.md).
- Pakete tragen Schlagwörter `fach::`, `klasse::`, `niveau::` (Lernen-Hub, [`lernen-hub.md`](lernen-hub.md)); Inhalte als Anki-Textdateien unter `content/` mit fester guid.
- Neue Pakete brauchen **Vorleser-MP3s** (deutsche Texte), sonst scheitert die CI-Prüfung `pruefen.mjs`; fremdsprachige Wörter gehören nicht zum Vorleser (`NOT_SPOKEN` in `scripts/vorleser/sammeln.mjs`). Rendern geschieht nur am Desktop, siehe [`vorleser.md`](vorleser.md).
- Tests: `corepack pnpm check`; bei neuer Oberfläche zusätzlich Rauchtest, bedienbar mit Controller.
