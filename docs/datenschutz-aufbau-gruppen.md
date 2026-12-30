# Datenschutz-Beschreibung „Gruppen im Aufbauspiel“ (#2577)

**Seit 30.12.2026 gibt es die Gruppen nicht mehr**, ihre Stände sind gelöscht. Auf der Datenschutzseite steht statt des früheren Textes dieser Satz, freigegeben von Cornelius am 30.12.2026 (wortgleich übernehmen):

> Gruppen im Aufbauspiel gibt es nicht mehr. Ihre Stände sind gelöscht, technische Sicherungen bei Cloudflare spätestens nach 30 Tagen.

Alles Folgende beschreibt den früheren Stand; nur der Abschnitt „Gemeinsame Abbauberge“ gilt weiter.

Stand 29.12.2026. **Von Cornelius am 29.12.2026 freigegeben**, zuerst nur über einen Link. Der Schalter `aufbau-gruppen` ist mit den Gruppen entfallen.

## Früherer Text der Datenschutzseite (bis 30.12.2026)

> **Gruppen im Aufbauspiel.** Baust du mit anderen in einer Gruppe (zwei bis acht Personen; dazu kommst du mit einem Einladungslink, aus deiner Klasse oder aus einer privaten Lobby), speichert der Spieleserver in der EU euren gemeinsamen Stand: den Namen, den du im Spiel gewählt hast, wann du beigetreten bist und was du abgebaut, gebaut und eingesammelt hast und welche Aufträge du erledigt hast, mit dem Zeitpunkt der letzten Sicherung. Sehen können das nur die Mitglieder der Gruppe; deine Klasse sieht außerdem, welche Gruppen es in ihr gibt und wer darin mitmacht, eine private Lobby nur, solange sie offen ist; der Betreiber könnte es technisch einsehen. Texte, Bilder oder Sprache speichert die Gruppe nicht. Verlässt du die Gruppe, wird dein Teil sofort gelöscht. Nimmt dich die Leitung heraus, kannst du deinen Werkort noch 30 Tage holen oder löschen, danach verschwindet er. Eine Gruppe, die 400 Tage niemand öffnet, wird ganz gelöscht. In den technischen Sicherungen des Anbieters Cloudflare bleiben gelöschte Stände höchstens 30 weitere Tage.

## Was genau gespeichert wird

| Was | Wer sieht es | Wie lange |
|---|---|---|
| Selbst gewählter Name, zufällige Kennung in der Gruppe | Mitglieder | bis zum Verlassen; nach dem Herausnehmen 30 Tage |
| Zeitpunkt des Beitritts und des Herausnehmens | niemand (nur Server) | wie oben |
| Prüfwert des persönlichen Schlüssels, nicht der Schlüssel selbst | niemand | wie oben |
| Werkort: Gruben, Fabrik, Beutel, erledigte Aufträge, Zeitpunkt der letzten Sicherung | Mitglieder | wie oben |
| Gemeinsamer Werkort, ohne Angabe, wer was gebaut hat | Mitglieder | bis die Gruppe endet |
| Prüfwert des Einladungslinks | niemand; der Leitung wird das Ablaufdatum gezeigt | 24 Stunden gültig, danach ohne Wirkung, bis ein neuer ihn ersetzt oder die Gruppe endet |
| Zeitpunkt des letzten Zugriffs auf die Gruppe, höchstens einmal am Tag erneuert | niemand | bis die Gruppe endet |
| In Klasse oder privater Lobby: zufällige Kennungen ihrer Gruppen. Die Gruppe speichert nicht, wo sie sich zeigt | Mitglieder der Klasse oder Lobby sehen die Namen in der Gruppe | bis die Gruppe, die Klasse oder die Lobby endet |
| Zähler je IP-Adresse beim Anlegen und bei falschen Einladungen | niemand | höchstens 24 Stunden (bestehende Bremse) |

Nicht gespeichert: Schule, Klasse, Alter, E-Mail, Chat, Sprache, Verlauf einzelner Taten, Spielzeiten.

## Entscheidungen

1. **Name:** Die Gruppe darf den selbst gewählten Namen speichern, wie Klassen und Partys (Cornelius, 28.12.2026).
2. **Beitritt:** Der Einladungslink reicht, ohne Elternschalter (Cornelius, 28.12.2026; rechtlich nicht geprüft).
3. **Fristen:** 30 Tage nach dem Herausnehmen, 400 Tage ohne Zugriff (Cornelius, 28.12.2026).

4. **Klassen und private Lobbys:** mehrere Gruppen mit je bis zu acht Personen, beitreten ohne Link (Cornelius, 29.12.2026).
5. **Wortlaut und Einschalten:** Ja, zuerst nur über einen Link (Cornelius, 29.12.2026). Rechtlich geprüft ist der Text nicht.

## Gemeinsame Abbauberge

Eigener Schalter `abbauberge`. **Von Cornelius am 28.12.2026 freigegeben**, Wortlaut wie in `LegalTexts.tsx`:

> **Gemeinsame Abbauberge.** Gräbst du an einem Berg in der Stadt, speichert der Spieleserver in der EU, wie der Berg aussieht, und unter einem zufälligen Schlüssel deines Geräts, wie viel von welchem Stoff du dort insgesamt gegraben hast und wann zuletzt. So kommt nach einem Verbindungsabbruch alles genau einmal in deinem Beutel an. Einen Namen speichert der Berg nicht. Wer gerade in derselben Stadt ist, sieht wie überall dort deine Figur und den Namen, den du selbst gewählt hast. Du kannst den Eintrag jederzeit löschen, sonst verschwindet er 90 Tage nach dem letzten Stich. In den technischen Sicherungen des Anbieters Cloudflare bleibt Gelöschtes höchstens 30 weitere Tage.

Nicht gespeichert: Name, Pass, Klasse, wer welche Stelle gegraben hat, Verlauf. Zum Schutz vor Überlastung hält der Server einen Prüfwert der IP-Adresse, solange die Verbindung offen ist. Gelöscht wird mit „Neu anfangen“ im Weltmenü.
