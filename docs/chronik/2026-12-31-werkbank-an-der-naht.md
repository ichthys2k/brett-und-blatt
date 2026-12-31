# Werkbank und Ofen auf der Kachelgrenze (31.12.2026)

Seit den Geländeaufträgen (G7) lässt sich im offenen Land auch auf den Naht-Punkten bauen. Eine Werkbank oder ein Ofen über einer Kachelgrenze machte den gespeicherten Stand aber unlesbar, weil jede Station ganz in einem Gebiet liegen musste. `packages/werkort/src/stations.ts` und `save.ts` lassen an nahtlosen Gebieten (offenes Land, Bauplätze) jetzt eine Ecke genügen. Speicherformat und Inhalt bleiben gleich, betroffene Stände laden wieder. Test: `packages/werkort/test/landStations.test.ts`.
