# Plan: Inventar mit Plätzen und Stapeln in der Fabrik

Stand: 31.12.2026. **Noch nicht genehmigt, noch nichts gebaut.** Vorher lesen: [`CLAUDE.md`](../../../CLAUDE.md), [`docs/spiele/hud-inventar.md`](../../spiele/hud-inventar.md), [`docs/spiele/graben.md`](../../spiele/graben.md) (Beutel) und in [`docs/spiele/fabrik.md`](../../spiele/fabrik.md) den Abschnitt „Baukosten“. Nachbarpläne: [`traeger-anlieferung.md`](traeger-anlieferung.md), [`grundriss.md`](grundriss.md), [`oberflaeche.md`](oberflaeche.md), [`figurensicht.md`](figurensicht.md).

## 1. Ziel

Wie in Minecraft: Man öffnet seinen Beutel und sieht Plätze mit Stapeln. Man öffnet ein Lager und sieht es wie eine Kiste, darunter den eigenen Beutel, und schiebt Waren hin und her: ziehen, antippen oder mit Steuerkreuz und A.

## 2. Heutiger Stand

| Was | Wo | Heute |
|---|---|---|
| Beutel | `packages/werkort/src/bag.ts`, `packages/graben/src/carry.ts` | Zahlen je Stoff und Ware, höchstens 20 Waren (`BAG_WARES`), steht im Spielstand |
| Anzeige | `packages/graben/src/hud.ts` (`bagContainer`, `bagBar`), Fenster `packages/worlds/mutschelbach/src/ui/Werkstatt.tsx` (Y) | Balken „17 von 20“, Leiste der Grabstoffe, „ablegen“ je Ware; kein Fenster mit Plätzen |
| Baulager | `site.stock`, `packages/fabrik-gelaende/src/shared/cost.ts` (`unload`) | „Beutel abladen“ legt alles Baumaterial hinein; heraus nur durch Bauen |
| Lagergebäude | `store` in `packages/fabrik`, Fassung 100, 200 oder 400 | Füllt sich über Bänder und Linien; von Hand geht nichts hinein oder heraus |
| Fertige Bausteine | `packages/hud`: `ContainerWindow`, `InventoryGrid`, `useDragItems`, `AmountBar`, Sammelknöpfe (`bulk`), `light/slots.ts` (`reconcileSlots`, `parseSlots`) | Im Klötzchenland mit 36 Plätzen in Gebrauch (PR 2823, 2828) |

## 3. Festlegungen

1. **Nichts neu bauen.** Fenster, Ziehen, Mengenleiste, Tasten und Controller kommen aus `packages/hud`.
2. **Plätze sind nur die Anordnung.** Wie viel man hat, steht weiter als Zahl im Spielstand. Wo ein Stapel liegt, merkt sich jedes Gerät selbst (wie `brett-und-blatt:kloetzchenland:plaetze`). Geht das verloren, fehlt nichts. Kein neues Speicherformat.
3. **Beutel:** 18 Plätze (2 Reihen zu 9), Stapel bis 10. Die Grenze von 20 Waren bleibt, solange O1 nicht anders entschieden wird.
4. **Lager:** Plätze werden aus dem Inhalt gerechnet und sortiert, nichts wird gemerkt. Darüber steht „63 von 100“. Hat das Lager eine Lagerware eingestellt, passt nur diese hinein.
5. **Reste unter einer Ware** (gegrabene Einheiten unter 25) sind kein Stapel; sie stehen als „angebrochen“ unter den Plätzen.
6. **Ein Knopf für alles Eigene:** Y bzw. „Beutel“ öffnet ein Fenster mit den Plätzen; die Werkstatt ist darin die zweite Spalte (auf schmalen Geräten ein zweiter Reiter), wie Basteln in Minecraft.
7. **Umräumen ist kein Liefern.** Waren von Hand ins Lager oder heraus zählen nicht für Ziele, Kapitel oder Großwerke. `takeFromStore` erhöht `delivered` und darf dafür nicht unverändert benutzt werden.

## 4. Offene Fragen (für den Auftraggeber)

| | Frage | Vorschlag |
|---|---|---|
| O1 | Wie viel passt in den Beutel? | Es bleibt bei 20 Waren. Größer (etwa 18 Plätze zu je 10, also 180) fühlt sich mehr nach Minecraft an, nimmt aber den Trägern und dem Baulager viel Arbeit ab und ändert die Spielregel für bestehende Stände |
| O2 | Darf man aus einem Lager Waren in den Beutel nehmen? | Ja. In Städten nur den eigenen Anteil |
| O3 | Darf man auch aus dem Baulager wieder herausnehmen? | Nein, wie heute: hinein ja, heraus nur durch Bauen |
| O4 | Muss die Figur zum Umräumen beim Lager stehen? | Ja, höchstens 8 m. Ansehen geht von überall. „Beutel abladen“ bleibt wie heute |

Bis zur Antwort gelten die Vorschläge. O1 nie ohne ausdrückliches Ja ändern.

## 5. Arbeitspakete

Jedes Paket ein eigener Zweig und PR. „günstig“ = kleines Modell reicht, „stark“ = starkes Modell nötig.

Prüfbefehle für alle Pakete (**F**):

```
corepack pnpm typecheck
corepack pnpm exec vitest run packages/hud packages/graben packages/fabrik-gelaende apps/web/test/fabrik
```

| Paket | braucht | Welle | Modell |
|---|---|---|---|
| I1 Gegenstände und Plätze | – | 1 | günstig |
| I2 Beutel-Fenster | I1, Figurensicht 3 | 2 | günstig |
| I3 Züge „hineinlegen“ und „nehmen“ | Überall E5, O2 | 2 | stark |
| I4 Lager öffnen | I2, I3, Oberfläche P5, Träger P5 | 3 | stark |
| I5 Texte und Doku | I4 | 3 | günstig |

**I1 Gegenstände und Plätze.** Ändern: `packages/graben/src/hud.ts` (ein `ItemDef` mit `maxStack: 10` und Bild für jede Ware und jeden Stoff; `bagContainer` zeigt auch `bag.wares`, heute nur Stoffe; die Leiste zählt danach unverändert richtig), `packages/hud/src/light/slots.ts` (wahlweise Platzzahl, Standard 36, Klötzchenland unverändert). Fertig, wenn Tests zeigen: jede Ware aus `WARES` hat einen Eintrag; Summe der Stapel = Zahl im Beutel; alle Klötzchenland-Tests unverändert grün.

**I2 Beutel-Fenster.** Ändern: `packages/hud/src/ContainerWindow.tsx` (Plätze ohne Leistenreihe), `Werkstatt.tsx`, `packages/worlds/mutschelbach/src/ui/WorldStage.tsx`. „ablegen“ und Herausziehen benutzen die vorhandenen Stapel am Boden (`work.drop` in `packages/graben/src/work.ts`). Fertig, wenn: mit Maus, Finger und Controller Stapel geteilt, getauscht und abgelegt wurden, auch bei 815 × 312; `scripts/controller-probe.mjs` und, nach `corepack pnpm build`, `scripts/konsole-gesamtprobe.mjs` grün. In der Figurensicht beim Bauen bleibt Y der Gebäudekatalog (`figurensicht.md`, Paket 3).

**I3 Züge.** Neu in `packages/fabrik/src/step.ts`: ein Eingriff zwischen zwei Takten, der Waren in ein Lager legt oder nimmt, ohne sie als geliefert zu zählen (samt `src/testing/oracle.ts`; keine Rechenregel ändert sich, `KERNEL_VERSION` bleibt). Ändern: `shared/moves.ts` (`stow` für Lager und Baulager, `fetch` nur für Lager), `shared/factory.ts`, `shared/city.ts` und `shares.ts` (nur eigener Anteil), `stadt.ts` (`CITY_RULES` erhöhen), `apps/web/src/console/fabrikGelaende/runner.ts`; `Purse` bekommt `give`. Ein Eintrag im Protokoll der Stadt oder neue Angaben je Person werden vorher gefragt. Fertig, wenn: Beutel + Lager + unterwegs bleibt gleich; hundertmal hin und her ändert keinen Zähler; zwei Geräte haben dieselbe `factoryChecksum`; bei vollem Beutel oder Lager wird nur der passende Teil bewegt und gesagt, warum.

**I4 Lager öffnen.** Neu: `apps/web/src/console/fabrikGelaende/Inventory.tsx` (Lager oben, Beutel unten, Umschalt-Klick und Sammelknöpfe). Öffnen beim Ansehen eines Lagers über „Öffnen“ neben „Info“ (Oberfläche P5) und zu Fuß mit „Benutzen“. Das Baulager erscheint genauso, nur mit Hineinlegen. Fertig, wenn: in eigener Fabrik und öffentlicher Stadt Waren hin und her bewegt wurden und ein Haus aus dem Beutel bezahlt werden konnte.

**I5 Texte und Doku.** `docs/spiele/fabrik.md`, `docs/spiele/graben.md`, Neuigkeit unter `content/neuigkeiten/`, Chronik unter `docs/chronik/`. Neue Sätze zum Vorlesen nur als Liste melden.

## 6. Überschneidungen

| Mit | Was zu beachten ist |
|---|---|
| Träger P2 (Beutel liegt sofort auf der Baustelle) | Rechnet mit Zahlen, nicht mit Plätzen: kein Unterschied. P2 und I3 ändern beide `factory.ts` und `moves.ts`, also nacheinander zusammenführen |
| Überall E5 (Lager bis 128 m) | Betrifft nur das Bezahlen. Geöffnet wird immer genau das Lager, vor dem man steht. I3 kommt nach E5 (beide an `shares.ts`) |
| Oberfläche P2–P4 | Keine gemeinsame Datei; der „Vorrat“ (`Supply.tsx`) bleibt die Übersicht. I4 hängt sich an den Knopf aus P5 |
| Figurensicht | I2 ändert `WorldStage.tsx` erst nach Paket 3. I4 kommt in die Reihe für `HillBuild.tsx` ganz hinten, nach Träger P5 |
| Versionsnummern | `CITY_RULES` erhöhen auch Überall E3–E5, Gelände G6, Träger P6, Bahn B8 |

Kein genehmigtes Paket muss auf das Inventar warten.

## 7. Nicht anfassen

`WORKSITE_FORMAT` und das Format des Beutels, `BAG_WARES` (ohne Ja zu O1), Preise und Rezepte, das Inventar des Klötzchenlands, Freigabe-Schalter, Datenschutztexte, gespeicherte Stände.
