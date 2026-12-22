# 22.12.2026 – Lernstoff: Emojis und Bilder gehen in Spielen nicht mehr verloren

- **Fehler:** Lernstoff aus dem Bibel-Quiz wurde in Spielen ohne Bildanzeige (z. B. Teamstaffel, Buzzer, Galgenmännchen, Paare-Spiele) ohne
  die Emojis gestellt („Was zeigen die Emojis?“). Ebenso fehlten bei Fragen mit Zeichnung oder Bilddatei die Bilder.
- **Behoben:** `fitToDisplay` in `packages/engine/src/anki/learnItems.ts` passt den Stoff an die Anzeige des Spiels an: Emoji wandern in den
  Fragetext, Fragen mit nicht zeigbarem Bild werden nicht angeboten. Spiele melden ihre Anzeige am `LearnPicker` (`images`,
  `images="files"` Wissensrad, `emojis` Bibel-Quiz). Gilt auch für Paare, Begriffe, Wörter, Druckbögen, Fragen-Export und den 3D-Tisch.
- **Nebenbei:** Große Geldbeträge in Aufgabenvorlagen konnten die Stoffauswahl abstürzen lassen („Zahl zu groß“,
  `packages/engine/src/math/template.ts`).
