## 22.12.2026 – Karten fliegen auf dem 3D-Tisch (Etappe 1 „Übergänge“)

- Neuer **Bewegungsplan** `packages/engine/src/table/motion.ts`: aus zwei Tischbeschreibungen und den Ereignissen des Zugs entstehen Flüge (ausspielen, ziehen, geben, Stich einziehen, Ablage mischen). Er liest nur die eigene Sicht; verdeckte Karten haben keine Kennung.
- `cardGameTable` setzt je offener Karte `CardObject.card` (Kennung über alle Zonen) und nimmt `lastTrick` an (Skat, Doppelkopf, Schafkopf, Binokel).
- 3D-Tisch: `packages/tisch3d/src/flights.tsx` zeichnet die Flüge, das Ziel bleibt bis zur Landung leer; `Table3D` bekommt jetzt die Ereignisse. Gilt für alle Kartenspiele mit `cardGameTable`; bei reduzierter Bewegung wird nichts animiert.
- Der Textur-Zwischenspeicher der 3D-Karten gibt seine Texturen beim Leeren frei.
- Gesamtplan: Etappen 2–6 (Federkarte, Fächerhand, alle Blattspiele, Brettspiele, Mitspieler sichtbar) und später ein freier Tisch ohne Regeln, https://claude.ai/artifact/5AuVzQPGXUND6VPrcidskw.
