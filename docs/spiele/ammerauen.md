# Ammerauen (Ammerbuch in Mutschelbach)

Auftrag von Cornelius (29.12.2026): das Ammertal nach Nordwesten erweitern und Ammerbuch mit seinen Teilorten darstellen, als sanftes Auenland mit in die Erde gebauten Häusern. Eigene Entwürfe, keine Namen oder Vorlagen aus Büchern und Filmen.

## Wo was liegt

| Sache | Datei (unter `packages/worlds/mutschelbach/src/`) |
|---|---|
| neues Land an der Küste | `geo/kueste.ts` (`AMMER_KUESTE`) |
| Höhen, Orte, Weg, Gassen, Plätze der Erdhäuser | `geo/ammerauen.ts` |
| Ammer oberhalb und Kochhart | `geo/heimat.ts` |
| Höfe, Kirche, Schloss, Bahnsteig, Bäume, feste Körper, Schilder | `ammerauen.ts` |
| Netze und Zeichnung | `ammerauenNetz.ts`, `ui/Ammerauen.tsx` |

Die Kirche mit dem grünen Dach steht in **Pfäffingen**, nicht in Entringen.

**Schloss Roseck** (Cornelius, 29.12.2026) steht auf seinem Weinberg am Fuß des Schönbuchs über dem Ammertal (`ROSECK`, -1432, -1548), zwischen Tübingen und Pfäffingen; der Regenwald bleibt dahinter.

**In der Erde versteckt:** Hinter und neben jedem Erdhaus hebt `erdreich` das Gelände an die Kuppel; die Grasdächer tragen Farbe und Stoff des Bodens (`wiesenFarbe`, `gelaendeStoff`). In den Auen und am Weinberg gibt es keinen grauen Fels.

## Stand

Etappe 1: neues Land, Entringen, Pfäffingen und Schloss Roseck.

## Noch offen

Vier Orte haben nur ihren ebenen Platz (`SPAETERE_ORTE`):

| Ort | Lage (x, z) | Bemerkung |
|---|---|---|
| Poltringen | -1735, -1692 | an der Ammer, Weg führt schon hin |
| Reusten | -1845, -1855 | an Kochhart und Ammer |
| Altingen | -1795, -2005 | ganz im Norden |
| Breitenholz | -1615, -1900 | vorgeschlagen war -1415, -1860; dort steht der Regenwald, der bleiben soll |

Außerdem: Furten und Stege über Ammer und Kochhart für diese Orte, mehr begehbare Erdhäuser, Bewohner.
