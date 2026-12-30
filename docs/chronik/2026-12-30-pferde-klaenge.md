# Klänge für das Reitpferd (30.12.2026)

Das Pferd (`?pferd=1`) war praktisch stumm: Als Hufschlag liefen die Schritte der Figur, und `schritt_gras.mp3` ist kaum hörbar.

- Neue Klänge im Klang-Repo (`effekte/huf_*`, `effekte/pferd_*`), Startfassung bis zu Cornelius' Auswahl: Hufe auf weichem Boden, hartem Boden, Holz und im Wasser (je zwei, im Wechsel), Absprung, Landung, Schnauben, Wiehern, Aufsitzen, Apfel, Bürste, Keuchen.
- Der Hufschlag folgt den Tritten jeder Gangart und dem Untergrund, auch wenn das Pferd auf den Pfiff herankommt (mit dem Abstand leiser): `packages/worlds/mutschelbach/src/pferd/klang.ts`, `ui/usePferd.ts`.
