# Datenschutz-Beschreibung „Gemeinsame Stadt“ (#2577)

Stand 31.12.2026. **Der Text ist von Cornelius am 30.12.2026 für Klassen und die öffentliche Stadt freigegeben, aber nicht rechtlich geprüft.** Das Einschalten hat er am selben Tag entschieden; der Text steht wortgleich in `apps/web/src/components/LegalTexts.tsx`. Plan: `docs/spiele/stadtwelt.md`. Die Sätze zu den Geländeaufträgen („Gibst du in der Stadt einen Auftrag …“) hat er am 31.12.2026 per Karte freigegeben („Ja, Satz so freigeben“).

Die Sätze zur Ersatznummer sowie zu Baustellen und Gleisplanung hat Cornelius am 1.1.2027 per Karte freigegeben.

## Text für die Datenschutzseite (freigegeben, wortgleich übernehmen)

> **Gemeinsam bauen in der Stadt.** Bauen und graben alle an derselben Stadt, speichert der Spieleserver in der EU diesen gemeinsamen Stand: was gegraben und gebaut ist, was im gemeinsamen Lager liegt und was du im Beutel hast. Damit niemand auf Dauer etwas kaputt machen kann, hält der Server außerdem rund 30 Tage lang fest, wer wann an welcher Stelle etwas verändert hat. In deiner **Klassenstadt** steht dabei deine Kennung in der Klasse. Dieses Protokoll sehen nur die Leitung und die Mitleitung deiner Klasse; der Betreiber könnte es technisch einsehen. Die Leitung kann damit Änderungen zurücknehmen und jemanden für eine Zeit vom Bauen ausschließen. In der **öffentlichen Stadt** stehen dort eine zufällige Kennung und der Name, den du selbst gewählt hast; das sieht nur der Betreiber. Zu jedem Bauwerk merkt sich die öffentliche Stadt die Kennung, damit nur du es abreißen kannst. Gibst du in der Stadt einen Auftrag zum Abtragen oder Aufschütten, speichert der Spieleserver den Auftrag (wo, wie hoch, wie dringend) und die Erde, die dabei anfällt, und merkt sich dazu deine Kennung. Was Arbeiter für deinen Auftrag am Boden ändern, steht im Protokoll wie deine eigenen Änderungen. Die anderen sehen den Auftrag, aber nicht, von wem er ist. Anhalten und abbrechen können ihn in der Klassenstadt alle, in der öffentlichen Stadt nur du und der Betreiber. Die Kennung am Auftrag wird gelöscht, wenn er fertig oder abgebrochen ist, spätestens zusammen mit deinem Beutel. Die Geräte der anderen bekommen deine Kennung nicht, sondern nur eine Ersatznummer, die bei jedem Gerät anders ist und nach dem Besuch nicht weiter gilt. Unter dieser Nummer rechnen sie mit, was du baust und im Beutel hast; angezeigt wird ihnen dein Beutel nicht. Seid ihr nur wenige, können sie trotzdem erraten, was von dir ist. Setzt du eine Baustelle oder planst du ein Gleis, speichert der Spieleserver sie, bis gebaut ist oder jemand sie abbricht. In der **öffentlichen Stadt** merkt sich der Server dazu deine Kennung, damit nur du und der Betreiber sie abbrechen oder das geplante Gleis bauen können und die Träger nur dein Material holen. In der Klassenstadt steht daran keine Kennung, und alle dürfen sie abbrechen oder bauen. Die Kennung an Baustelle oder Planung wird gelöscht, sobald gebaut oder abgebrochen ist, spätestens zusammen mit deinem Beutel; dann verschwinden auch deine offenen Baustellen und Planungen. Wer etwas gesetzt, geplant, gebaut oder abgebrochen hat und wann, steht wie alles andere rund 30 Tage im Protokoll. Texte, Bilder oder Sprache werden nicht gespeichert, und das Protokoll dient nicht zur Bewertung. Verlässt du die Klasse, wird dein Beutel sofort gelöscht, deine Einträge im Protokoll nach rund 30 Tagen. Wird die Klasse aufgelöst, verschwindet ihre ganze Stadt. In der öffentlichen Stadt kannst du Beutel und Namen jederzeit löschen, sonst verschwindet der Name rund 30 und der Beutel rund 90 Tage nach deinem letzten Besuch; auch hier bleibt das Protokoll rund 30 Tage. Was du gebaut hast, bleibt ohne deine Kennung stehen. In den technischen Sicherungen des Anbieters Cloudflare bleibt Gelöschtes höchstens 30 weitere Tage.

## Was genau gespeichert würde

| Was | Wer sieht es | Wie lange |
|---|---|---|
| Boden, Bauwerke, Lager, ohne Personen | alle in der Stadt | bis die Klasse aufgelöst wird; öffentlich ohne Frist |
| Beutel und Werkzeug je Person | Person selbst (die Geräte der anderen rechnen ihn mit, zeigen ihn aber nicht) | Klasse: bis zum Verlassen; öffentlich: 90 Tage nach dem letzten Besuch |
| Protokoll: Kennung, Uhrzeit, Stelle, Wert davor und danach | Klasse: Leitung und Mitleitung (der Betreiber könnte es technisch einsehen); öffentlich: Betreiber | rund 30 Tage (gelöscht wird einmal am Tag), auch nach dem Verlassen |
| Öffentlich: selbst gewählter Name und Tag des letzten Besuchs zur Kennung | Betreiber | Name 30 Tage, Rest 90 Tage nach dem letzten Besuch |
| Geländeauftrag (Flächen, Höhen, Vorrang), anfallende Erde, Kennung am Auftrag | alle in der Stadt, ohne Kennung | Kennung: bis fertig oder abgebrochen, spätestens mit dem Beutel |
| Öffentlich: Kennung am Bauwerk und am eigenen Anteil im Lager | niemand (Regel fürs Abreißen und Entnehmen) | 90 Tage nach dem letzten Besuch; danach kann nur der Betreiber abreißen |
| Bausperre: Kennung und Ende | Leitung bzw. Betreiber, und die Person selbst | bis zum Ende der Sperre |
| Öffentlich: gemeldete Stelle (Feld von 32 × 32 m), Zahl und Zeitpunkt der letzten Meldung, ohne die meldende Person | Betreiber | bis erledigt, höchstens 30 Tage nach der letzten Meldung |
| Prüfwert des persönlichen Schlüssels | niemand | wie die Kennung |

Nicht gespeichert: Alter, E-Mail, Chat, Sprache, Spielzeiten als eigene Angabe. **Ehrlich dazu:** Aus dem Protokoll lässt sich ablesen, wann ein Kind in den letzten 30 Tagen gebaut hat. Die Ansicht für die Leitung zeigt deshalb je Person nur, wie viele Stellen, wann zuletzt und bei welchem Ort, und keine weitere Auswertung.

## Stand beim Bauen

Bauwerke, gemeinsames Lager, die Kennung am Bauwerk, der Knopf, mit dem man in der öffentlichen Stadt Beutel und Namen löscht, die Ansicht für den Betreiber und das Melden einer Stelle sind gebaut. Weicht das Fertige vom Text ab, braucht der geänderte Text ein neues Ja.

## Entscheidungen für Cornelius

1. **Wortlaut:** freigeben oder ändern.
2. **Protokoll 30 Tage:** Vorschlag, wie an der Baustelle der Stadt.
3. **Bestehende Gruppen:** Vorschlag: Sie bleiben, wie sie sind, und heißen künftig „Private Welt mit Freunden“. Nichts wird gelöscht, umgezogen oder in eine Stadt übernommen. Für sie gilt der freigegebene Text aus `docs/datenschutz-aufbau-gruppen.md` weiter, solange dort kein Protokoll geführt wird. In Klassen und Lobbys werden keine neuen Gruppen mehr angeboten.
4. **Schulen:** Für Klassen ist das Protokoll je Kind neu. Ob die Unterlagen für die Schule (`docs/betreiber.md`, Auftragsverarbeitung) ergänzt werden müssen, ist nicht geprüft.
