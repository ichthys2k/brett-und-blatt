# Reitpferde in Mutschelbach

Plan mit Recherche zu Red Dead Redemption 2: <https://claude.ai/artifact/18k9s6R2EizrVtx7H4PD9A>.

Leitplanken: gewaltfrei, kein Abwurf, kein Tod, nichts geht verloren, kein Druck, wiederzukommen.

## Stand: Etappe 0 (Reitprobe) und Etappe 2 (Beziehung)

Seit 31.12.2026 für alle in Mutschelbach (Weltmenü „Reittiere“), `?pferd=0` schaltet ab; `?pferd=1` startet wie bisher allein. Mitspieler im selben Raum sehen das Pferd, solange man im Sattel sitzt (`src/pferd/fremd.ts`).

- Rechnung: `packages/worlds/mutschelbach/src/pferd/reiten.ts` (Gangarten, Wendekreis, Puste, Sprung, Steigen, Halt vor
  Wasser, Steilhang, Kante und Hindernis), Bewegungen `pferd/haltung.ts`, Test `test/pferd.test.ts`.
- Bindung: `pferd/akte.ts` (Kennenlernen mit drei Äpfeln, Punkte durch Reiten, Bürsten und Äpfel, vier Stufen mit
  Pfeifweite, Puste, Steigen, Rutschstopp und goldener Satteldecke; Fell, Name, Sattel), Test `test/pferd-akte.test.ts`.
  Nichts sinkt, nichts geht verloren.
- Speichern je Spielerpass: `apps/web/src/lib/pferdStore.ts` (`brett-und-blatt:pferd`, Pass-Block `pferd`).
- Darstellung: `ui/pferdModell.ts` (ein Netz aus Code), `ui/Pferd.tsx`, `ui/Gestuet.tsx` (vor der Stadt im Norden),
  `ui/usePferd.ts`, `ui/pferdTafel.ts`, `ui/PferdHud.tsx`.
- Bedienung: H pfeift, E bzw. LT steigt auf und ab, Umschalt, Klick, L3 oder RT schneller, Z bzw. B langsamer,
  Leertaste bzw. A springt (im Stand ab „Vertraut“: steigen). Am Handy eigene Knöpfe. Weltmenü: „Zum Gestüt“.

## Offen

Eigene Klänge (bisher die Schrittklänge), Schwimmen, Tänzeln und weitere Kunststücke, Untergrund-Gefühl (Etappe 1),
Wartende Pferde und Hufschlag der anderen, Wildpferde, VR.

## Reitstunde auf Gestüt Marbach (29./30.12.2026)

Das Gestüt Marbach ist auf der Albhochfläche südlich von Eningen nachgestellt (`MARBACH` in
`packages/worlds/mutschelbach/src/pferd/marbach.ts`, gezeichnet in `ui/Gestuet.tsx`): Hof mit Stutenbrunnen, Ställe, Haupthaus
mit Uhrgiebel, Reithalle, Reitplatz mit Stangen, zwei Koppeln mit der hellen Araberherde und eine Allee von Norden. Vorbild ist
das Haupt- und Landgestüt Marbach an der Lauter; Maße und Anordnung sind frei nachempfunden, das Gelände bleibt unverändert.
Stallmeisterin Luchs (erfunden) führt durch das Kapitel
`reitstunde` (`packages/quests/src/chapters/reitstunde.ts`): begrüßen, Vertrauen, Körpersprache, Putzen, Schritt/Trab/Galopp (je 15 m),
Takt der Gangarten, drei Sprünge, Pfiff, Reitabzeichen. Die Taten meldet das Pferd (`PFERD_AUFTRAEGE`, Ereignis `pferd`); Test
`tests/quest-reitstunde.test.ts`. Solange getestet wird (`testOnly`), erscheint die Geschichte im Quest-Buch erst, wenn sie in der Welt
begonnen wurde, und hat keinen Sticker. Für die Freigabe: `testOnly` entfernen.

## Klänge (30.12.2026)

`pferd/klang.ts` wählt Hufschlag nach Boden (weich, hart, Holz, Wasser) und Tempo; `usePferd` spielt außerdem Absprung, Landung, Schnauben, Wiehern (Pfiff, Steigen, Scheuen), Aufsitzen, Apfel, Bürste und Keuchen. Die Aufnahmen sind eine Startfassung, die Auswahl trifft Cornelius auf der Hörseite.
