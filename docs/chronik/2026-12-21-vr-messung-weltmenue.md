# 21.12.2026: VR-Weltmessung öffnet das Weltmenü vor „In VR betreten“ (#2064)

`scripts/welt-vr-messung.mjs`: Der Abschnitt „Orte in VR“ (Truhe im Diorama und in der Ich-Ansicht, Stand) klickt vor dem Einstieg `[data-hud-world-menu-open]`, weil „In VR betreten“ seit G1 (#1966) im Weltmenü steht. Truhe (Diorama und Ich-Ansicht) laufen wieder durch. Der Teil „Stand“ findet im Quest-Nachbau bei Start 17,13 noch keinen Knopf im Ereignisband (Spieler steht bei [17,5 | 9 | 13,5], `nearbyObjects` leer); Ursache offen.
