# Graben und Tragen von Hand

Masterplan D1 (#2577). Vorbereitet auf einer Probewiese unter `#/graben` (unverlinkt). Der Einbau in die offene Welt folgt, sobald deren Gelände aus dem [Höhenvertrag](gelaende-vertrag.md) liest (A5).

| Datei | Inhalt |
|---|---|
| `packages/graben/src/work.ts` | `DigWork`: Stiche, Schütten, Rutschen, Beutel; zugleich das Höhenfeld der Welt |
| `packages/graben/src/carry.ts` | Größe des Beutels, Wahl des Stoffs |
| `packages/graben/src/aim.ts`, `pointer.ts` | Zielen, Halten mit Maus und Finger |
| `packages/graben/src/deeds.ts` | Taten und ihre Namen für Quests |
| `packages/graben/src/hud.ts` | Leiste, Balken, Hinweise und Belegung als Daten für `packages/hud` |
| `apps/web/src/console/graben/` | Probewiese: Bühne, Laufen, Sichern |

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
- Die Probe sichert unter eigener Kennung (`graben-probe`) und berührt den Werkort des Passes nicht. Gesichert wird beim Loslassen, beim Graben jede Sekunde und beim Verlassen. Wer mitten im Graben neu lädt, verliert höchstens die letzte Sekunde, Boden und Beutel zusammen.

## Noch offen

- Einbau in Mutschelbach (nach A5), dort mit den gewählten Klängen, Böden und der Kiepe auf dem Rücken.
- Rechenzeit und Bedienung auf echten Handys und mit echtem Controller.
