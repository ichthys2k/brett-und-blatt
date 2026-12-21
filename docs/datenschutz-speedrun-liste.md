# Datenschutz: Bestenliste der Speedruns in der Klasse

**Von Cornelius am 21.12.2026 freigegeben** (Text in `LegalTexts.tsx`, Datenschutzseite). Stand 21.12.2026 (Issue #2064, Vorhaben #1758, Funktion #1765). Der Text ist für Lehrkräfte, Eltern und Kinder geschrieben. Er wird erst veröffentlicht (Datenschutzseite `apps/web/src/components/LegalTexts.tsx`, Elternbereich), wenn Cornelius ihn freigibt. Der Schalter `speedrun-liste` in `packages/online/src/features.ts` bleibt bis dahin aus; `FREIGABEN` in `apps/server/wrangler.jsonc` wird nicht angefasst.

## Worum es geht

In den Lauf-Strecken der Welten (Bewegungslabor, Gipfelhüpfer, Lieferlauf in Brezelbach 3D) misst die App deine Zeit. Wenn die Leitung deiner Klasse die Rangliste eingeschaltet hat, kann deine **beste Zeit je Strecke** in der Bestenliste deiner Klasse erscheinen. Nur Mitglieder der Klasse sehen sie. Es gibt keine Liste über Klassen hinweg, keine öffentliche Liste und keine Liste ohne Klasse.

Zwei Schalter müssen beide an sein: der Betreiber-Schalter `speedrun-liste` und die Vorgabe „Rangliste“ der Klassenleitung (Standard aus). Wer nicht in einer Klasse ist oder wessen Klasse die Rangliste nicht eingeschaltet hat, schickt nie etwas ab.

## Was an den Server geht

Nur wenn du einen Lauf in einer Klasse mit eingeschalteter Liste beendest und die Zeit melden lässt:

- die Strecke und das Profil (z. B. „Gipfelhüpfer Brückenschlucht, präzise“),
- deine **Zeit** in Millisekunden und die Zahl der Rücksprünge (Neustarts am letzten Fähnchen),
- die **Aufzeichnung deiner Eingaben** während des Laufs (Richtung, Sprung, Hecht, Leiter als Zahlenfolge, höchstens 32 000 Zeichen, meist unter 2 KB). Sie dient dem Server nur, um zu prüfen, dass die Zeit zur Aufzeichnung passt, und der Leitung, eine verdächtig schnelle Zeit anzusehen. Sie enthält keinen Ton, kein Bild, keinen Text und keine Mitspieler;
- zu Beginn des Laufs eine Startmeldung (der Server merkt sich seine eigene Uhrzeit dafür).

Dein Name in der Liste ist **der Name deiner Klassenkarte** (kein Klarname, kein Konto) mit dem Bild der Klassenkarte.

**Was nie gespeichert oder gezeigt wird:** Geräte-Kennungen, Standort, Mikrofon, die Zeiten anderer Klassen, deine Zeiten außerhalb der Klasse, Chat. Die Liste zeigt die besten zehn und deinen eigenen Platz, ohne Aufzeichnungen und ohne Kennungen.

## Wo etwas gespeichert wird und wie lange

- **Auf dem Spieleserver, im Speicher deiner Klasse:** je Strecke und Gerät nur die **Bestzeit** (Zeit, Zeitpunkt, Rücksprünge, Hinweis „wird geprüft“, Aufzeichnung). Eine schlechtere Zeit ersetzt sie nicht.
- **Verlässt du die Klasse oder wirst entfernt:** deine Zeiten werden gelöscht. **Löst die Leitung die Klasse auf:** alles wird gelöscht. Eine Klasse ohne Aktivität wird nach einem Jahr gelöscht (wie die Klassenkarten).
- **Auf deinem Gerät:** deine Bestzeiten bleiben dort für dich, auch ohne Klasse (`brett-und-blatt:bestzeiten`); sie gehen nie an einen Server, wenn du nicht in einer Klasse mit eingeschalteter Liste bist.

## Wer sieht was

- **Mitglieder der Klasse:** die besten zehn je Strecke mit Name und Bild der Klassenkarte, ihren eigenen Platz.
- **Die Leitung:** zusätzlich als „wird geprüft“ markierte Zeiten (unter der Grenze `fastMs` der Strecke, also verdächtig schnell). Solche Zeiten sehen andere Kinder erst, wenn die Leitung sie freigibt (Folgeaufgabe, siehe unten).
- **Niemand sonst.** Der Betreiber wertet die Zeiten nicht aus und gibt sie nicht weiter.

## Löschen und Aufheben

- **Rangliste ausschalten:** die Leitung schaltet „Rangliste“ der Klasse aus; dann nimmt der Server nichts mehr an und liefert die Liste nicht mehr aus.
- **Eigene Zeiten löschen:** Klasse verlassen (Klassenkarte entfernen) löscht sie sofort auf dem Server.
- **Alles löschen:** die Leitung löst die Klasse auf.

## Rechtsgrundlage und Verantwortliche

Die Funktion läuft nur in Klassen, deren Leitung (Lehrkraft) sie bewusst einschaltet; für Kinder unter 16 gilt die Zustimmung der Erziehungsberechtigten bzw. der Schule wie für die Klassenfunktionen. Verantwortlich ist, wer in `docs/betreiber.md` und im Impressum genannt ist. Der Schulträger kann die Funktion über seine Freigabe der Klassenfunktionen mitregeln.

## Hinweise zur Wettbewerbsfreiheit

Die Klassen-Bestenliste ist laut Entscheidung vom 18.12.2026 eine ausdrückliche Ausnahme von der Leitplanke „keine Ranglisten unter Kindern“ (`docs/spiele/quests.md`) und bleibt auf Klassen mit eingeschalteter Rangliste beschränkt. Die Ergebniskarte der Welten zeigt weiter nur die eigene Zeit und die eigene Bestzeit.

## Offene Punkte für die Freigabe

- Ob der Text in `LegalTexts.tsx` (Datenschutzseite, Abschnitt Klassen) oder zusätzlich im Lehrkraft-Bereich der Klassenansicht erscheint.
- Ob die Aufzeichnung der Eingaben nach einer Frist (z. B. 90 Tage) gelöscht werden soll, die Bestzeit selbst aber bleibt (heute: bleibt bis Klassen-Ende).
- Eintrag in `docs/jugendschutz.md` (Prüfliste) als eigener Abschnitt.
- Danach: `detail` in `features.ts` von „Freigabe ausstehend“ auf „freigegeben am …“ und `speedrun-liste` in `FREIGABEN` – nur auf Cornelius' Wort.
