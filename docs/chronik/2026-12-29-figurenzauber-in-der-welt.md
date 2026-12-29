# Figurenzauber-Karten in der Open World (29.12.2026)

- Altstadt steht bei Tübingen (unterhalb des Schlossbergs, Neckarseite) auf einer Neckarmauer, die Burg Lichtenstein oben am Albtrauf; beide begehbar (`packages/worlds/mutschelbach/src/kartenorte.ts`, `ui/Kartenorte.tsx`).
- Das Gelände ist unverändert, `HEIGHT_VERSION` bleibt. Das frühere kleine Schlösschen entfällt.
- Kartenbilder liegen jetzt in `packages/worlds/figurenzauber/src/ui/` (Export `./karten`) und werden von Spiel und Welt genutzt.
- Zwei Portale („Figurenzauber“) führen auf `#/figurenzauber?karte=<id>`; der neu angelegte Tisch stellt die Karte ein. Das Portal im Dorf Lichtenstein ist zur Burg gezogen.
