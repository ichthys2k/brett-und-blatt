# Passwechsel, Laden und Fehlergrenze der Web-App (24.12.2026, Refs #2467)

- **Passwechsel sicher:** `apps/web/src/lib/passes.ts` schreibt beim Wechsel erst, liest zurück und löscht dann; scheitert der Speicher (`PassStorageError`), bleibt der alte Stand und `playerPass.ts` meldet es über `askAlert`. Fehler beim Abgleich gehen nicht mehr still verloren (`PassSecurity.tsx` zeigt „Nicht gesichert: …“, `packages/ui/src/sync/pass.ts`, `vault.ts` mit `SyncTooLargeError`).
- **Klassenpässe:** `classPassesCore.ts` prüft die Grenze von 120 Pässen vor dem Anlegen und kürzt nichts mehr.
- **Verbuchte Partien:** `passRecorder.ts` merkt sich Verbuchtes je Sitzung (`brett-und-blatt:verbucht`), damit ein Neuladen nichts doppelt zählt.
- **Start-Schale:** `apps/web/vite.config.ts` und `precache.ts` trennen Nachgeladenes in einen eigenen Teil (`nachlader`); der Build scheitert, wenn ein Stück der Start-Schale nicht vorab gespeichert wird. Erster Besuch 5,75 → 3,71 MB, Neuladen ohne Netz zeigt nach dem ersten Besuch die Startseite.
- **Updates:** Bau-Kennung aus `<meta name="bub-build">` (`lib/buildVersion.ts`, `appUpdate.ts`); in Welten und Partien wartet das Update (`lib/tableRoute.ts`).
- **Fehlergrenze am Spieltisch:** `screens/TableErrorBoundary.tsx` fängt Abstürze einer Spieloberfläche ab und legt die laufende Partie beiseite (`lib/setAsideGame.ts`), statt sie zu verlieren.
- **Kleineres:** Vorleser-Verzeichnis wird erst bei Bedarf geladen (`lib/vorleser.ts`); die WebGL-Prüfung in `packages/figur3d` und `packages/dice3d` merkt sich ihr Ergebnis.
- Tests: `apps/web/test/passSwitchStorage|passSwitchMessage|passSyncProblems|classPassesLimit|recordedList|startschale|nachladen|webglPruefung|vorleserFolge.test.ts`, `fehlergrenze.test.tsx`, `packages/ui/test/pass.test.ts`, `tests/update.test.ts`.
