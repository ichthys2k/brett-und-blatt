# Graben und Tragen von Hand

Masterplan D1 (#2577). Zwei Proben, beide unverlinkt: in der offenen Welt am Hang unter `#/welt/mutschelbach?graben=1` (allein, ohne Raum) und auf einer Wiese unter `#/graben`. Ohne den Link ist in Mutschelbach nirgends etwas zu graben.

| Datei | Inhalt |
|---|---|
| `packages/graben/src/work.ts` | `DigWork`: Stiche, Schütten, Rutschen, Beutel; zugleich das Höhenfeld der Welt |
| `packages/graben/src/carry.ts` | Größe des Beutels, Wahl des Stoffs |
| `packages/graben/src/aim.ts`, `pointer.ts` | Zielen, Halten mit Maus und Finger |
| `packages/graben/src/deeds.ts` | Taten und ihre Namen für Quests |
| `packages/graben/src/hud.ts` | Leiste, Balken, Hinweise und Belegung als Daten für `packages/hud` |
| `apps/web/src/console/graben/` | Probewiese (`ConsoleDig`), Probe in der Welt (`DigWorld`), gemeinsam Sichern und Klänge |
| `packages/worlds/mutschelbach/src/graben.ts` | Probegebiet, Grabregeln und HUD in Mutschelbach (`MUTSCHEL_DIG_HUD`) |
| `packages/worlds/mutschelbach/src/ui/stage/DigLayer.tsx` | Eingaben, Zielring, Brocken; legt die Grube unter Bühne und Physik |

## Regeln

- **Bedienung:** Graben mit Linksklick, F, RT, Daumenknopf oder ruhendem Finger auf dem Boden; Schütten mit Rechtsklick, R, LT oder Daumenknopf, alles gehalten. Den Stoff wählen 1 bis 6, LB/RB oder Antippen. Reichweite 6 m.
- **Ein Stich** je Viertelsekunde mit Grabkraft 10: Erde 10 cm, Lehm 5, Kalkstein 2. Gegraben wird am höchsten von fünf Punkten um das Ziel, geschüttet am tiefsten, nie unter die eigenen Füße.
- **Beutel:** 20 Waren (500 Einheiten), alle Stoffe zusammen. Ist er voll, wird nicht weitergegraben; verloren geht nichts. Alle Zahlen sind Startwerte und nicht mit Kindern erprobt.
- **Boden und Beutel** ändern sich im selben Takt und werden in einem Vorgang gesichert.
- **Quests:** `questDeeds` macht aus den Taten Namen wie `dug` und `dug:clay` für `worldEvent`. Angeschlossen sind sie noch nicht.

## Anschluss an die offene Welt

- Bühne und Physik lesen `DigWork` als Höhenfeld; `covers(tx, tz)` sagt, welche Kacheln aus einer Grube kommen, `revision` steigt bei Änderungen.
- Die Welt liefert Grundgelände, Gestein und `mayChange(i, j)` (nein bei Bauten, Wegen, Wasser). Das sperrt nur Graben und Schütten, nicht das Rutschen: Gebiete liegen vorerst dort, wo nichts gebaut ist.
- `step(dt, …)` läuft einmal je Bild nach dem Lesen der Eingaben und vor der Bewegung der Figur.
- Das Probegebiet ist die Kachel (1, −9), frei von Bauten und Wegen und rund 17 m über dem Tal: Weiter unten liefe jede Grube nach 1 bis 2 m voll Wasser. Nur dort (und 3 m ringsum) gelten Modus „graben“, Leiste und Beutelbalken; LT und R schütten dann, statt zu benutzen.
- Beide Proben sichern unter eigener Kennung (`graben-probe`, `graben-probe-welt`) und berühren den Werkort des Passes nicht. Dorthin zieht das Graben erst nach dem Umstellen der Landschaft um. Gesichert wird beim Loslassen, beim Graben jede Sekunde und beim Verlassen. Wer mitten im Graben neu lädt, verliert höchstens die letzte Sekunde, Boden und Beutel zusammen.

## Noch offen

- Die gewählten Bodenbilder. Die Kiepe zeigt immer Steine, auch wenn der Beutel leer ist (das Modell ist ein Stück).
- In der VR-Brille und in Räumen mit anderen wird nicht gegraben.
- Rechenzeit und Bedienung auf echten Handys und mit echtem Controller.
