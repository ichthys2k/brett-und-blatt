# 22.12.2026 – Klassenkarte und Profil beim App-Start

- `apps/web/src/lib/classes.ts`: neue Funktion `syncClassesOnStart`, einmal je Sitzung. Sie schickt Name, Bild und Wappen (`update`) und die Klassenkarte mit Stempeln (`card`) an alle gemerkten Klassen.
- `apps/web/src/lib/playerPass.ts`: ruft sie nach dem ersten Passabgleich auf (dann steht die Merkliste der Klassen auch auf einem neuen Gerät nach der Klassen-Anmeldung).
- Zuvor kamen Stempel und geänderte Profile erst nach einer Partie oder beim Öffnen der Klassenseite an. Gesendet wird dasselbe wie sonst, die Klasse filtert weiterhin je Abschnitt.
