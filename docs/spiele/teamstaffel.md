# Teamstaffel (#1367, Welle 2 von „Spiele für viele“)

Stand 12.12.2026. Klassenspiel für 6–30 Plätze nach dem Muster von Quizlet Live, eigene Gestaltung. Konzept: [`spiele-fuer-viele.md`](spiele-fuer-viele.md), Verwandte: [`klassenspiele.md`](klassenspiele.md).

## Regeln

- Beim Start teilt `randomGroups` die Plätze zufällig in Gruppen zu drei oder vier.
- Jede Gruppe läuft für sich durch dieselben Fragen (eigene Reihenfolge, Zahl wählbar: 20/30/40). Die Frage sehen alle, die vier Antworten sind reihum auf die Plätze der Gruppe verteilt; jeder sieht nur seine ein oder zwei.
- Wer die richtige hat, wählt sie und tippt „Das ist unsere Antwort“. Richtig: Serie +1. Falsch: Serie null. Danach Lösung und Erklärung, ein Mitglied tippt „Weiter“.
- Wer zuerst die Zielserie (8/12/16 in Folge) schafft, gewinnt mit der ganzen Gruppe; sonst nach allen Fragen die beste Serie, dann die meisten richtigen.
- Stoff: eigener Lernstoff der Art `choice` (mindestens 12 Fragen) oder das Kompendium des Wissensrads.

## Technik

`packages/games/team-relay`: `rules.ts` (alles im Spielstand, die Sicht blendet fremde Antworten, fremde Fragen, Lösung und Seed aus), Tafel in `ui/index.tsx`. Lastmessung mit `apps/server/scripts/staffel.mjs`.

## Offen

- Wappen und Klänge (Quiz-Klänge sind eine Notlösung).
- Test mit einer echten Klasse.
- Weitere Spiele mit Gruppen (Codewörter, Flottenduell, Klassen-Tauziehen) können `randomGroups` nutzen.
