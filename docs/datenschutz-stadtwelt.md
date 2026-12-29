# Datenschutz-Beschreibung „Gemeinsame Stadt“ (#2577)

Stand 29.12.2026. **Entwurf, von Cornelius noch nicht freigegeben und nicht rechtlich geprüft.** Bis zu seinem Ja bleibt der Schalter `stadtwelt` aus, und der Text steht nicht auf der Datenschutzseite. Plan: `docs/spiele/stadtwelt.md`.

## Text für die Datenschutzseite (Entwurf)

> **Gemeinsam bauen in der Stadt.** Bauen und graben alle an derselben Stadt, speichert der Spieleserver in der EU diesen gemeinsamen Stand: was gegraben und gebaut ist, was im gemeinsamen Lager liegt und was du im Beutel hast. Damit niemand auf Dauer etwas kaputt machen kann, hält der Server außerdem 30 Tage lang fest, wer wann an welcher Stelle etwas verändert hat. In deiner **Klassenstadt** steht dabei deine Kennung in der Klasse. Dieses Protokoll sehen nur die Leitung und die Mitleitung deiner Klasse; sie können damit Änderungen zurücknehmen und jemanden für eine Zeit vom Bauen ausschließen. In der **öffentlichen Stadt** stehen dort eine zufällige Kennung deines Geräts und der Name, den du selbst gewählt hast; das sieht nur der Betreiber. Zu jedem Bauwerk merkt sich die öffentliche Stadt die Kennung, damit nur du es abreißen kannst. Texte, Bilder oder Sprache werden nicht gespeichert, und das Protokoll dient nicht zur Bewertung. Verlässt du die Klasse, wird dein Beutel sofort gelöscht, das Protokoll nach spätestens 30 Tagen. Wird die Klasse aufgelöst, verschwindet ihre ganze Stadt. In der öffentlichen Stadt kannst du deine Einträge jederzeit löschen, sonst verschwinden sie 90 Tage nach deinem letzten Besuch. Was du gebaut hast, bleibt ohne deine Kennung stehen. In den technischen Sicherungen des Anbieters Cloudflare bleibt Gelöschtes höchstens 30 weitere Tage.

## Was genau gespeichert würde

| Was | Wer sieht es | Wie lange |
|---|---|---|
| Boden, Bauwerke, Lager, ohne Personen | alle in der Stadt | bis die Klasse aufgelöst wird; öffentlich ohne Frist |
| Beutel und Werkzeug je Person | Person selbst (die Geräte der anderen rechnen ihn mit, zeigen ihn aber nicht) | Klasse: bis zum Verlassen; öffentlich: 90 Tage nach dem letzten Besuch |
| Protokoll: Kennung, Uhrzeit, Stelle, Wert davor und danach | Klasse: Leitung und Mitleitung; öffentlich: Betreiber | 30 Tage |
| Öffentlich: selbst gewählter Name und Tag des letzten Besuchs zur Kennung | Betreiber | Name 30 Tage, Rest 90 Tage nach dem letzten Besuch |
| Öffentlich: Kennung am Bauwerk und am eigenen Anteil im Lager | niemand (Regel fürs Abreißen und Entnehmen) | 90 Tage nach dem letzten Besuch; danach kann nur der Betreiber abreißen |
| Bausperre: Kennung und Ende | Leitung bzw. Betreiber, und die Person selbst | bis zum Ende der Sperre |
| Prüfwert des persönlichen Schlüssels | niemand | wie die Kennung |

Nicht gespeichert: Alter, E-Mail, Chat, Sprache, Spielzeiten als eigene Angabe. **Ehrlich dazu:** Aus dem Protokoll lässt sich ablesen, wann ein Kind in den letzten 30 Tagen gebaut hat. Die Ansicht für die Leitung soll deshalb nur zeigen, was zum Zurücknehmen nötig ist, und keine Auswertung je Kind.

## Entscheidungen für Cornelius

1. **Wortlaut:** freigeben oder ändern.
2. **Protokoll 30 Tage:** Vorschlag, wie an der Baustelle der Stadt.
3. **Bestehende Gruppen:** Vorschlag: Sie bleiben, wie sie sind, und heißen künftig „Private Welt mit Freunden“. Nichts wird gelöscht, umgezogen oder in eine Stadt übernommen. Für sie gilt der freigegebene Text aus `docs/datenschutz-aufbau-gruppen.md` weiter, solange dort kein Protokoll geführt wird. In Klassen und Lobbys werden keine neuen Gruppen mehr angeboten.
4. **Schulen:** Für Klassen ist das Protokoll je Kind neu. Ob die Unterlagen für die Schule (`docs/betreiber.md`, Auftragsverarbeitung) ergänzt werden müssen, ist nicht geprüft.
