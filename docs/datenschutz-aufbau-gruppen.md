# Entwurf: Datenschutz-Beschreibung „Gruppen im Aufbauspiel“ (#2577)

Stand 28.12.2026. **Noch nicht freigegeben.** Der Schalter `aufbau-gruppen` ist in Produktion aus, es wird nichts gespeichert.

## Vorschlag für die Datenschutzseite

> **Gruppen im Aufbauspiel.** Baust du mit anderen in einer Gruppe (zwei bis acht Personen, nur mit Einladungslink), speichert der Spieleserver in der EU euren gemeinsamen Stand: den Namen, den du im Spiel gewählt hast, wann du beigetreten bist und was du abgebaut, gebaut und eingesammelt hast, mit dem Zeitpunkt der letzten Sicherung. Sehen können das nur die Mitglieder der Gruppe; der Betreiber könnte es technisch einsehen. Texte, Bilder oder Sprache speichert die Gruppe nicht. Verlässt du die Gruppe, wird dein Teil sofort gelöscht. Nimmt dich die Leitung heraus, kannst du deinen Werkort noch 30 Tage holen oder löschen, danach verschwindet er. Eine Gruppe, die 400 Tage niemand öffnet, wird ganz gelöscht. In den technischen Sicherungen des Anbieters Cloudflare bleiben gelöschte Stände höchstens 30 weitere Tage.

## Was genau gespeichert wird

| Was | Wer sieht es | Wie lange |
|---|---|---|
| Selbst gewählter Name, zufällige Kennung in der Gruppe | Mitglieder | bis zum Verlassen; nach dem Herausnehmen 30 Tage |
| Zeitpunkt des Beitritts und des Herausnehmens | niemand (nur Server) | wie oben |
| Prüfwert des persönlichen Schlüssels, nicht der Schlüssel selbst | niemand | wie oben |
| Werkort: Gruben, Fabrik, Beutel, Zeitpunkt der letzten Sicherung | Mitglieder | wie oben |
| Gemeinsamer Werkort, ohne Angabe, wer was gebaut hat | Mitglieder | bis die Gruppe endet |
| Prüfwert des Einladungslinks | niemand; der Leitung wird das Ablaufdatum gezeigt | 24 Stunden gültig, danach ohne Wirkung, bis ein neuer ihn ersetzt oder die Gruppe endet |
| Zeitpunkt des letzten Zugriffs auf die Gruppe, höchstens einmal am Tag erneuert | niemand | bis die Gruppe endet |
| Zähler je IP-Adresse beim Anlegen und bei falschen Einladungen | niemand | höchstens 24 Stunden (bestehende Bremse) |

Nicht gespeichert: Schule, Klasse, Alter, E-Mail, Chat, Sprache, Verlauf einzelner Taten, Spielzeiten.

## Entscheidungen

1. **Name:** Die Gruppe darf den selbst gewählten Namen speichern, wie Klassen und Partys (Cornelius, 28.12.2026).
2. **Beitritt:** Der Einladungslink reicht, ohne Elternschalter (Cornelius, 28.12.2026; rechtlich nicht geprüft).
3. **Fristen:** 30 Tage nach dem Herausnehmen, 400 Tage ohne Zugriff (Cornelius, 28.12.2026).

Wortlaut für die Datenschutzseite und Einschalten sind damit noch nicht freigegeben.
