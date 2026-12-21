# 21.12.2026 – CI schlanker für schnellere PRs

- `scripts/ci-umfang.mjs`: schlanker Umfang (`CI_SCHLANK`, `--schlank`) für PR und Push auf `main`: Rauchtest nur für direkt geänderte Spiele, sonst Stichprobe von höchstens 12 (eine Gruppe statt vier); Konsolen-Proben nur bei Änderungen an der Konsole (`KONSOLE_KERN`). Volle Prüfung unverändert.
- `.github/workflows/ci.yml`: Vollprüfung jetzt jede Nacht (23:17 UTC) statt sonntags; Zwischenspeicher für Playwright-Chromium in Rauchtest, Konsolen-Proben und Bildschirmfotos; ungenutzter `merge_group`-Trigger entfernt.
- `tests/ci-umfang.test.ts`: Fälle für den schlanken Umfang. `CLAUDE.md` nachgezogen.
- Bewusst nicht umgesetzt: gemeinsamer Build als Artefakt (jeder Läufer baut ohne Klänge selbst, laut Kommentar im Workflow schneller als ein Artefakt).
