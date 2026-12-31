## 31.12.2026: Fabrik ganz mit der Tastatur, E in allen 3D-Welten (Refs #2577)

Wunsch von Cornelius nach dem Probespielen: Für manche Knöpfe musste man das Vollbild verlassen oder die Maus freigeben, und nicht alles ging mit Tasten. Per Entscheidungskarte: „E benutzt, sonst Menü“.

- `packages/hud/src/WorldMenu.tsx`: E öffnet das Weltmenü und schließt das oberste Fenster. `eKey` sagt, wann E der Welt gehört (`false` in Schneegestöber, Brezelbach 3D und bei den Befehlstasten der Strategiespiele). Klötzchenland: E benutzt das Ding vor einem, sonst Beutel; Hinsetzen bleibt auf O.
- `packages/welt3d/src/input/mausFang.ts`: Alt (links) halten gibt die gefangene Maus frei, loslassen fängt sie wieder.
- `apps/web/src/console/fabrikGelaende/buildKeys.ts`: Knöpfe mit `data-taste` (Zahlen, Buchstaben, angezeigt am Knopf), E bzw. Tab ins Menü, Pfeile und Enter. Katalog und Karten geben die Maus frei (`data-maus-frei`).
