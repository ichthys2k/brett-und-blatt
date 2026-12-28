# Datenschutz: Geteilte Welten (Schalter `welten-teilen`)

Entwurf, **Freigabe ausstehend** (#1850). Der Schalter bleibt in Produktion aus, bis Cornelius ihn freigibt. Der Absatz unten kommt
dann in den Abschnitt „3D-Welten“ von `apps/web/src/console/legal/LegalTexts.tsx`.

## Vorgeschlagener Absatz

> **Gemeinsame Welten.** Du kannst eine Klötzchenland-Welt freigeben und andere mit einem Link einladen. Wer den Link annimmt,
> kann darin bauen, auch wenn du nicht da bist. Dafür speichern wir auf unserem Server die Welt, den Namen, den jede Person selbst
> gewählt hat, und einen Prüfwert ihres Schlüssels. Die Namen und die Welt sehen nur die Eingeladenen. Wir speichern nicht, wer
> welchen Block gebaut hat, und es gibt keinen Chat. Nur du lädst ein und kannst jemanden herausnehmen; was gebaut wurde, bleibt.
> Du kannst jederzeit gehen. Beendest du die Freigabe, wird die gemeinsame Welt gelöscht. Nach 400 Tagen ohne Zugriff löschen wir
> sie selbst.

## Was wo liegt

| Ort | Inhalt |
| --- | --- |
| Server, Durable Object `SharedWorld` | Welt (Blöcke, Kisten, Öfen, Werkbänke), je Person Name und Prüfwert des Schlüssels, Prüfwert der offenen Einladung (24 Stunden) |
| Pass-Block `welten-geteilt` (verschlüsselt) | je geteilter Welt Kennung, eigener Schlüssel, Name der Besitzerin oder des Besitzers |
| nur auf dem Gerät | der zuletzt geladene Stand (`brett-und-blatt:welten-geteilt-stand`) |

Gezähmte Tiere, Beutel und Geländekarte werden nicht geteilt. Regeln: `packages/online/src/sharedWorld.ts`.
