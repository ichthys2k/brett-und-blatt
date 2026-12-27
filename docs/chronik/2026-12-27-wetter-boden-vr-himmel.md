# Wetter auf dem Boden, Himmel in der Brille, wehende Schatten (27.12.2026)

Shader-Plan, Etappen 4, 5 und 7. Nur WebGL, keine neuen Abhängigkeiten.

- **Wetter auf dem Boden** (`packages/kenney3d/src/wetter.ts`): `BODEN_WETTER` liegt jetzt im Baukasten (weiter auch aus `welt3d/atmosphaere`
  exportiert). Neu ist `mitWetter` für die zusammengefassten Kenney-Teile (`KenneyMerged`): Pflaster, Dächer und Stände werden nass (dunkler,
  etwas Himmel im streifenden Blick, Flecken) oder schneien fleckig zu; Brunnenwasser bleibt frei. Das Gelände (`gelaendeStoff`) hatte Nässe und
  Schnee schon (#2438, alle Stufen außer VR, unverändert) und spiegelt jetzt zusätzlich. Das Neue gilt ab Grafikstufe 3, nie in VR (`uWetterAn`).
  Ohne `Atmosphaere` sind alle Werte 0. `welt3d/boden` blieb unberührt: Keine Welt, die diese Böden nutzt, hat eine `Atmosphaere`.
- **Himmel in VR** (`Himmel.tsx`): Er war seit f45cea7d ausgeblendet, um Dreiecke je Auge zu sparen. Jetzt ein bildfüllendes Dreieck mit
  Verlauf, Sonne, Mond und Sternen, ohne Wolken (+1 Zeichenaufruf, +1 Dreieck je Auge). Eine grobe Kuppel zeigte im Prüf-Browser einen Keil in
  Horizontfarbe in einer Bildecke, deshalb keine Kuppel.
- **Wehende Schatten** (`KenneyMerged`): Netze mit `aWiegen` bekommen ein eigenes Tiefen-Material mit demselben Wind (`customDepthMaterial`).
  Wirkt nur, wo echte Schatten gezeichnet werden. `customDistanceMaterial` braucht es nicht (keine Punktlichter mit Schatten).
