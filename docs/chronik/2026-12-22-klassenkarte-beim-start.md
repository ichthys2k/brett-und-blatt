# 22.12.2026 – Klassenkarte und Profil beim App-Start

- `apps/web/src/lib/classes.ts`: neue Funktion `syncClassesOnStart`, einmal je Sitzung. Sie schickt Name, Bild und Wappen (`update`) und die Klassenkarte mit Stempeln (`card`) an alle gemerkten Klassen.
- `apps/web/src/lib/playerPass.ts`: ruft sie nach dem ersten Passabgleich auf (dann steht die Merkliste der Klassen auch auf einem neuen Gerät nach der Klassen-Anmeldung).
- Zuvor kamen Stempel und geänderte Profile erst nach einer Partie oder beim Öffnen der Klassenseite an. Gesendet wird dasselbe wie sonst, die Klasse filtert weiterhin je Abschnitt.
- Ursache für Kinder mit Klassenausweis: `createChildPass` (`apps/web/src/lib/classPasses.ts`) trägt das Kind nur auf dem Server ein, nicht in die Merkliste `klassenliste` seines Passes. Dort sah `loadClasses()` nichts, und weder Karte noch Profil gingen hinaus, bis das Kind die Klassenseite öffnete.
- `ConsoleClassLogin.tsx`: der Klassen-Login legt die Klasse beim Anmelden in die Merkliste des Passes (nur dieses Passes).
- `syncClassesOnStart` fragt zusätzlich bei den vom Login bekannten Klassen des Geräts mit dem eigenen Schlüssel nach und merkt nur die, in denen dieser Pass Mitglied ist (`view.me`). Andere Profile am Gerät bleiben außen vor.
