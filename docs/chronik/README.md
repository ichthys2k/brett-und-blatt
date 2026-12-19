# Chronik-Einträge (neu)

Neuer Stand kommt **nicht mehr in `docs/CHRONIK.md`**, sondern als eigene kleine Datei hierher – so ändern zwei PRs nie dieselbe Stelle und es gibt keine Merge-Konflikte.

- Dateiname: `<JJJJ-MM-TT>-<kurzer-name>.md` (nur `a–z`, `0–9`, `-`), z. B. `2026-12-19-merge-queue.md`.
- Inhalt: genau ein Absatz im Stil der Chronik, `**Datum – Titel (Refs #…).** Text mit Dateipfaden …`.
- Vorschau und Prüfung: `node scripts/chronik-zusammenfuehren.mjs --pruefen`.
- Zusammenführen (nur beim Aufräumen, z. B. wöchentlich oder beim „deploy“, in einem eigenen Commit): `node scripts/chronik-zusammenfuehren.mjs`. Es setzt die Einträge (neueste zuerst) oben in `docs/CHRONIK.md` ein und löscht die Einzeldateien.
