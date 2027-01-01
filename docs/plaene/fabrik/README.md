# Pläne für die Fabrik in der offenen Welt

Stand 31.12.2026. Sieben Pläne, alle am 31.12.2026 zum Bauen freigegeben (je Plan steht oben der Abschnitt „Genehmigt“). Noch nichts davon ist gebaut. Jeder ist so geschrieben, dass man ihn paketweise ohne Vorwissen abarbeiten kann.

| Plan | Worum es geht | Pakete |
|---|---|---|
| [Überall bauen](grundriss.md) | keine sichtbaren Bauplätze, mehr Platz, Bänder über Ränder | E1–E5 |
| [Oberfläche und Gebäudeinfos](oberflaeche.md) | aufgeräumte Bauleiste, Info-Karten | P0–P6 |
| [Figurensicht](figurensicht.md) | mit der Figur bauen | 1–6 |
| [Träger und Anlieferung](traeger-anlieferung.md) | Baustellen, Arbeiter, Lasttiere | P1–P10 |
| [Geländeaufträge](gelaende-auftraege.md) | Höhen und Rampen planen, Abbau | G1–G7 |
| [Bahn](bahn.md) | Strecken planen, Erdbau, Material | B1–B9 |
| [Inventar](inventar.md) | Plätze und Stapel für Beutel und Lager | I1–I5 |

Die Paketnummern gelten je Plan („Träger P1“ ist nicht „Oberfläche P1“).

## Reihenfolge

Zeilen einer Welle können gleichzeitig laufen, außer wo dieselbe Datei genannt ist.

| Welle | Pakete | Warum jetzt |
|---|---|---|
| 1 | Überall E1, E2 · Oberfläche P0, P1 · Figurensicht 1, 2, 3 · Gelände G1 · Träger P1 · Bahn B1, B3 | hängen an nichts |
| 2 | Überall E3, E5 · Oberfläche P2–P5 · Figurensicht 4, 5 · Gelände G2, G4 · Träger P2–P4 · Bahn B2, B4 | bauen auf Welle 1 |
| 3 | Überall E4 · Träger P5, P7, P8, P10 · Gelände G3, G5, G7 · Bahn B5 (nach G7), B6 | großer Umbau, neue Spielstände |
| 4 | Gelände G6 · Träger P6, P9 · Bahn B7, B8 · Figurensicht 6 · Oberfläche P6 | gemeinsame Städte und Anschlüsse |

Bahn B9 (Weichen) wird vorerst nicht gebaut. Bahn B5 kommt nach Gelände G7: G7 also vor B5 zusammenführen, beide in Welle 3. Träger P1 und Gelände G1 werden zusammen entworfen.

**`HillBuild.tsx` ändern vier Pläne.** Dort nacheinander zusammenführen: Überall E1 → Oberfläche P2–P4 → Figurensicht 4 → Träger P5.

**Inventar** (Welle 1: I1): I1 hängt an nichts · I2 nach I1 und Figurensicht 3 · I3 nach Überall E5, nicht parallel zu Träger P2 (beide an `factory.ts` und `moves.ts`) · I4 nach I2, I3, Oberfläche P5 und Träger P5 · I5 zuletzt.

## Wer baut was, und wie weit es ist

Stand 31.12.2026. Vor dem Anfangen hier nachsehen, damit nichts doppelt gebaut wird. Wer ein Paket beginnt oder fertig hat, pflegt seine Zeile.

| Paket (Welle 1) | Wer baut es | Stand |
|---|---|---|
| Oberfläche P0 | OpenCode | fertig: `scripts/fabrik-ui-probe.mjs`, Werte bestätigt |
| Oberfläche P1 · Überall E1, E2 · Figurensicht 1, 2 · Gelände G1 · Bahn B1, B3 | OpenCode | auf `main` |
| Oberfläche P6 | OpenCode | gebaut, noch nicht zusammengeführt; Messung auf echten Geräten offen |
| Träger P1 | OpenCode | gebaut im Zweig `claude/project-thread-cp1it6-traeger-p1`, Pull Request mit den Folgepaketen |
| Figurensicht 3 | Claude (Thread „Baugrenzen“) | auf `main` |
| Figurensicht 4 | Claude (Thread „Baugrenzen“) | gebaut, PR offen; echte Geräte und echter Controller offen |
| Figurensicht 6 | OpenCode | gebaut, noch nicht auf `main`; echte Geräte und echter Controller offen |
| Überall E5 (Welle 2) | Claude (Thread „Baugrenzen“) | auf `main` |
| Überall E3 (Welle 2) | Claude (Thread „Baugrenzen“) | gebaut (24 Plätze, `FORMAT` 3 ab dem neunten, `CITY_RULES` .18), im Pull Request |
| Gelände G2 (Welle 2) | Claude (Thread „Abbau und Gelände“) | fertig; Messung auf einem Tablet offen |
| Gelände G3 (Welle 3) | Claude (Thread „Abbau und Gelände“) | auf `main` (`WORKSITE_FORMAT` 9, `CITY_RULES` erhöht) |
| Gelände G4 (Welle 2) | Claude (Thread „Abbau und Gelände“) | gebaut hinter `?graben=1&auftrag=1`; mit Controller und auf echten Geräten ungeprüft |
| Gelände G5 (Welle 3) | Claude (Thread „Abbau und Gelände“) | Regeln gebaut (`graben/src/orders.ts`), noch ohne Arbeiter und ohne Anzeige; Träger P9 schließt sie an |
| Inventar I1, I2 | OpenCode | auf `main` |
| Inventar I5 | OpenCode | wartet auf die Vorgänger |
| Inventar I3 (Welle 2) | Claude (Thread „Baugrenzen“) | auf `main` |
| Inventar I4 (starkes Modell) | wird vergeben, wenn die Vorgänger auf `main` sind | wartet |

Zusätzlich aus Welle 2 über OpenCode: Oberfläche P2 (auf `main`), P3 (auf `main`), P4, P5; Bahn B2 (auf `main`), B4; Träger P2 (nach Überall E5 und Inventar I3). Die übrigen Pakete werden verteilt, wenn Welle 1 auf `main` ist.

## Gemeinsame Schnittstellen

- **Bauplätze:** neu nur über `foundingMove` → `Works.found`; Grenze nur in `MAX_PLOTS`; dauerhaft nur über `site.id` verweisen, nie über die Platznummer. Näheres in [grundriss.md](grundriss.md).
- **Geländeaufträge** (`TerrainOrder`, Plan Gelände, Paket G1): Arbeiter (Träger) und Bahn benutzen dieses Format und bauen kein eigenes. Vor G1 angleichen: Der Bahnplan erwartet bei `orderProgress` das Feld `blocked`, der Trägerplan bei `openWork` das Feld `material`; der Geländeplan nennt beide noch nicht.
- **Bestellungen** (`bestelle`, `geliefert`, `ziehZurueck`, Plan Träger, Paket P1): Bahn und Großprojekte fordern Material nur darüber an.
- **Arbeiter** gibt es einmal (Plan Träger). Kein zweites System für Erde oder Gleise.
- **Gebäudekatalog:** Das Element, das ihn öffnet, trägt `data-katalog` (Oberfläche P3, benutzt von der Figurensicht).
- **Plätze und offene Gelände-Kacheln** dürfen sich nicht überschneiden. Weil Plätze künftig überall von selbst entstehen: Wer von Überall E1 und Gelände G2 als Zweiter zusammengeführt wird, ergänzt die Prüfung in beide Richtungen. Erledigt mit G3: `openLand` öffnet nichts an Fabrikplätzen, `Works.foreseeFound` legt keinen Platz an offenem Land an; wer das offene Land in einer Welt einschaltet (G5, G7), frischt `nearOpenLand` nach jedem Öffnen auf.
- **Nachbarplätze:** Überall E5 (bezahlen bis 128 m) kommt vor Träger P2; die Träger sollen dieselben Quellen benutzen, nicht nur den eigenen Platz.
- **Versionsnummern** nie gleichzeitig erhöhen; wer zuerst zusammenführt, nimmt die nächste:

| Nummer | Erhöhen wollen |
|---|---|
| Speicherformat der Fabrik (`packages/fabrik/src/save.ts`) | Überall E3, Träger P3 |
| `WORKSITE_FORMAT` | Gelände G3 |
| `KERNEL_VERSION`, `CATALOG_VERSION` | Überall E4 |
| `CITY_RULES` | Überall E3–E5, Gelände G3 und G6, Träger P6, Bahn B8 |

## Regeln für alle Pakete

- Zuerst `CLAUDE.md` lesen. Code englisch; Kommentare, Doku, Commits und Oberfläche deutsch.
- Ein eigener Zweig je Paket, nie direkt auf `main`. Zusammengeführt wird nur auf Freigabe.
- Vor dem Hochladen `corepack pnpm check`.
- **Erst fragen:** neue Speicherfassungen, alles zum Datenschutz, Freigabeschalter, Änderungen an gespeicherten Ständen.
- Rechnen, das auf allen Geräten gleich sein muss: ganze Zahlen, keine Winkelfunktionen, kein `Math.random`.

## Start mit OpenCode

OpenCode ist ein Coding-Agent für das Terminal. Anleitung: <https://opencode.ai/docs/>, Modelle: <https://opencode.ai/docs/models/> (Stand 31.12.2026; die Befehle hier nicht selbst ausprobiert).

```
curl -fsSL https://opencode.ai/v2/install | bash
cd brett-und-blatt
git switch main && git pull
corepack pnpm install
git switch -c opencode/fabrik-g1
opencode                      # einmalig /connect (Anbieter mit Guthaben), dann /models
```

Ein Paket ohne Rückfragen: `opencode run --model anbieter/modell "<Auftrag>"`.

Auftrag zum Kopieren:

> Lies CLAUDE.md, docs/plaene/fabrik/README.md und docs/plaene/fabrik/PLAN.md. Setze nur das Paket NAME um. Halte „Nicht anfassen“ ein. Wenn etwas im Code anders ist als im Plan oder eine offene Frage dich aufhält, ändere nichts auf Verdacht, sondern schreib es auf und halte an. Führe die Prüfbefehle des Pakets und am Ende `corepack pnpm check` aus, committe auf diesem Zweig und fasse zusammen, was geprüft wurde und was nicht.

- **Günstiges Modell:** Pakete mit „günstig“. **Starkes Modell:** alle mit „stark“, und zum Gegenlesen jeder Änderung an Spielständen oder an der gemeinsamen Stadt.
- Jedes Paket einzeln zusammenführen, bevor das davon abhängige beginnt.
