## Acht weitere Aufträge in Mutschelbach (#2452, 27.12.2026)

Damit sind es zwölf Aufträge (`packages/quests/src/chapters/auftraege2.ts`, Orte und Mechaniken `packages/worlds/mutschelbach/src/auftragsDaten.ts` und `auftraege.ts`):

- **Holz für die Biberin:** Stämme mit 1/2, 1/4, 3/4, 1/8 … m zu zwei Dammstücken legen (neben dem vorhandenen Biberdamm, ohne ihn anzufassen).
- **Fährdienst:** eine Bootsrunde; das Boot meldet die Ankunft am Steg, das Boot selbst ist unverändert.
- **Schrittmaß:** drei Strecken abschreiten und im Maßstab 1:200 eintragen.
- **Botschaft am Glockenlauf:** an den vier Rastplätzen die Buchstaben B, E, L, L.
- **Die Echaz entlang:** Tafeln von der Quelle (Honau, Lichtenstein) über Pfullingen, Reutlingen und Wannweil zur Mündung bei Kirchentellinsfurt.
- **Spuren im Wald:** Reh, Wildschwein, Fuchs, Dachs, Feldhase bestimmen.
- **Winkelbahn:** eine Minigolf-Bahn spielen und drei Holzwinkel schätzen.
- **Ernte für den Gasthof:** eigener kleiner Gemeinschaftsgarten (säen, gießen, ernten, ohne Wartezeit) mit Kommazahlen. Die Feldflur und der Hof-Stand werden nicht berührt.

Boot, Glockenlauf und Minigolf bekommen nur eine Meldung (`externerTeil`), ihr Verhalten bleibt. Fortschritt steht nur als Fakten im Block `geschichten`; was man trägt, gesät hat oder zählt, gilt nur für den Besuch. Tests: `tests/quest-auftraege.test.ts`.
