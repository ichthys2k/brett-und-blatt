# Issue-Status: Labels als einzige Quelle (19.12.2026)

- `scripts/projekt-abgleich.mjs`: neue Funktion `normalizeState` bringt GitHubs Offen/Geschlossen mit den `status:`-Labels in Einklang. Als erledigt geschlossen → `status: Done`, „not planned“/Duplikat → `status: Zurückgestellt`, `status: Done` an offenem Issue → schließen, nach `Done` wieder geöffnet → `status: Idee`. Das Projekt-Feld folgt danach wie bisher (und umgekehrt: Karte im Board ziehen setzt das Label, höchstens 5 Minuten Verzug).
- `CLAUDE.md` und `.agent/workflows/issue-bearbeiten.md`: Regel „eine Quelle: die Labels“.
