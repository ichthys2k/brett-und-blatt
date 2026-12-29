# Reitpferde in Mutschelbach

Plan mit Recherche zu Red Dead Redemption 2: <https://claude.ai/artifact/18k9s6R2EizrVtx7H4PD9A>.

Leitplanken: gewaltfrei, kein Abwurf, kein Tod, nichts geht verloren, kein Druck, wiederzukommen.

## Stand: Etappe 0 (Reitprobe)

Nur mit `#/welt/mutschelbach?pferd=1` (allein, andere sehen das Pferd nicht, nichts wird gespeichert).

- Rechnung: `packages/worlds/mutschelbach/src/pferd/reiten.ts` (Gangarten, Wendekreis, Puste, Sprung, Halt vor Wasser,
  Steilhang, Kante und Hindernis), Bewegungen `pferd/haltung.ts`, Test `test/pferd.test.ts`.
- Darstellung: `ui/pferdModell.ts` (ein Netz aus Code), `ui/Pferd.tsx`, `ui/usePferd.ts`, `ui/PferdHud.tsx`.
- Bedienung: H pfeift, E bzw. LT steigt auf und ab, Umschalt, Klick, L3 oder RT schneller, Z bzw. B langsamer,
  Leertaste bzw. A springt. Am Handy eigene Knöpfe.

## Offen

Eigene Klänge (bisher die Schrittklänge), Schwimmen, Gestüt und Kennenlernen, Bindung und Speichern, Mitspieler (braucht
Protokoll und höheres Tempolimit am Server), VR.
