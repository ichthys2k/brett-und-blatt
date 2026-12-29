## 2026-12-29: Ränder für Mutschelbachs offene Welt

Die neue Landschaft ist rundum geschlossen, ohne unsichtbare Wände am Ende einer leeren Fläche (Skizze und Wunsch von Cornelius).

- Süden: Bodensee in seiner Form mit Reichenau und Mainau, Oase am ganzen Nordufer, dahinter direkt die Alpen mit Säntis und Pfänder (`geo/bodensee.ts`, `ui/Alpen.tsx`). Die Welt reicht nach Süden bis `WELT_SUED`.
- Westen: Schlucht mit dem Neckar, dahinter der Schwarzwald (`geo/schlucht.ts`, `ui/Tannenwand.tsx`).
- Norden: Tafelberge mit Wasserfällen (`geo/tafelberge.ts`, `ui/Wasserfaelle.tsx`).
- Osten: Sandsturm (`geo/sandsturm.ts`, `ui/Sandsturm.tsx`); die Donau fließt bis an den Rand und trennt Wüste und Savanne. Das Meer entfällt.
- Verhalten: Wer zu weit geht oder fliegt, wird umgedreht und bekommt einen Satz (`geo/grenze.ts`, `geo/ferne.ts`).
- Entdeckungen: Aussichtsturm, Wrack, Anleger (`biome/uebergang.ts`).
- Höhenfassung 8, der Spieleserver muss mit. Die alte Landschaft (`landschaft=alt`) bleibt unverändert.
