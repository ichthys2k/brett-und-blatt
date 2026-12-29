# Ammerauen (Ammerbuch in Mutschelbach)

Auftrag von Cornelius (29.12.2026): das Ammertal nach Nordwesten erweitern und Ammerbuch mit seinen Teilorten darstellen, als sanftes Auenland mit in die Erde gebauten Häusern. Eigene Entwürfe, keine Namen oder Vorlagen aus Büchern und Filmen.

## Wo was liegt

| Sache | Datei (unter `packages/worlds/mutschelbach/src/`) |
|---|---|
| neues Land an der Küste | `geo/kueste.ts` (`AMMER_KUESTE`) |
| Höhen, Orte, Weg, Gassen, Plätze der Erdhäuser | `geo/ammerauen.ts` |
| Ammer oberhalb und Kochhart | `geo/heimat.ts` |
| Höfe, Kirche, Schloss, Bahnsteig, Bäume, feste Körper, Schilder | `ammerauen.ts` |
| Netze und Zeichnung | `ammerauenNetz.ts` (Etappe 1), `ammerDoerfer.ts` (Etappe 2), `ammerNetzBasis.ts`, `ui/Ammerauen.tsx` |

Die Kirche mit dem grünen Dach steht in **Pfäffingen**, nicht in Entringen.

**Schloss Roseck** (Cornelius, 29.12.2026) steht auf seinem Weinberg am Fuß des Schönbuchs über dem Ammertal (`ROSECK`, -1432, -1548), zwischen Tübingen und Pfäffingen; der Regenwald bleibt dahinter.

**In der Erde versteckt:** Hinter und neben jedem Erdhaus hebt `erdreich` das Gelände an die Kuppel; die Grasdächer tragen Farbe und Stoff des Bodens (`wiesenFarbe`, `gelaendeStoff`). In den Auen und am Weinberg gibt es keinen grauen Fels.

## Stand

Etappe 1: neues Land, Entringen, Pfäffingen und Schloss Roseck.

Etappe 2 (29.12.2026): die vier übrigen Teilorte (`AMMER_DOERFER`), je mit drei Erdhäusern im Hang, Ortsschild, Kartenname, Wegweiser, Reiseziel und Weg (`DORF_WEGE`). Breitenholz liegt bei -1590, -1900, weil bei -1415, -1860 der Regenwald steht, der bleiben soll.

| Ort | Was es dort gibt |
|---|---|
| Poltringen | Wasserschloss im Graben, Mühle mit drehendem Rad, zweibogige Brücke über die Ammer, Enten, Stephanuskirche mit Schieferdach |
| Reusten | Kirchberg mit ockergelber Kalkwand und drei Kellertüren, Ruine Kräheneck oben, Aussicht, Furt durch den Kochhart |
| Altingen | Gemüsebeete, Streuobst, Bienenstöcke, kleiner weißer Gipsbruch |
| Breitenholz | Holzwerkstätten, Holzstapel, Sammelstube mit Kuriositäten, darüber die überwachsene Ruine Müneck |

Grün ist nur das Kirchendach in Pfäffingen.

## Leistung (Kindle, iPad)

- Bis Grafikstufe 1 (und in VR) bauen `ammerNetze` die sparsame Fassung: keine Blumen, Pflanzen, Wäsche, Wimpel oder Äpfel, gröbere Kuppeln und Kugeln, weniger Zaun und jede dritte Rebe, kein Rauch, Fensterglas im festen Netz (unter 60 % der Dreiecke).
- Jeder Ort hat eigene Netze und wird nur in seiner Nähe gezeigt (sparsam 130 m hinter seinem Rand, sonst 520 m mal `useGrafik().weite`); weit weg vom Tal ist alles aus.
- Zusammen höchstens 21 Netze und unter 90 000 Dreiecke (`test/ammerauen.test.ts`).

Ganze Szene in Grafik „Sparsam“ (Fire-Tablet nachgestellt, 1024 × 600, Spielkamera), Aufrufe / Dreiecke:

| Stelle | vor Etappe 2 | danach |
|---|---|---|
| Entringen | 60 / 176 988 | 59 / 153 616 |
| Pfäffingen | 95 / 193 197 | 92 / 167 243 |
| Roseck | 115 / 181 397 | 114 / 168 630 |
| Poltringen | 65 / 153 367 | 63 / 132 949 |
| Reusten | 57 / 152 455 | 56 / 135 304 |
| Altingen | 60 / 160 469 | 62 / 147 642 |
| Breitenholz | 115 / 181 627 | 117 / 171 492 |

„Vor Etappe 2“ heißt bei den vier neuen Orten: dieselbe Stelle noch ohne Ort. Auf echtem Kindle und iPad ist nicht gemessen.

## Noch offen

Mehr begehbare Erdhäuser, Bewohner, Messung auf echten Geräten.
