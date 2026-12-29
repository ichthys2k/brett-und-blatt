# Reitpferde in Mutschelbach

Plan mit Recherche zu Red Dead Redemption 2: <https://claude.ai/artifact/18k9s6R2EizrVtx7H4PD9A>.

Leitplanken: gewaltfrei, kein Abwurf, kein Tod, nichts geht verloren, kein Druck, wiederzukommen.

## Stand: Etappe 0 (Reitprobe) und Etappe 2 (Beziehung)

Nur mit `#/welt/mutschelbach?pferd=1` (allein, andere sehen das Pferd nicht).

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
Mitspieler (braucht Protokoll und höheres Tempolimit am Server), Wildpferde, VR.
