# HUD nach Genre: Zonenordnung und Zielbild je Welt

Vorhaben #1964 („Mehr sinnvolle GUI in den 3D-Welten und im Partybildschirm“), Etappe G0 (#1965). Grundlage sind das
HUD-Gerüst aus `packages/hud` (Plan [`hud-inventar.md`](hud-inventar.md)), die sieben Genre-Profile in
`packages/hud/test/profile.ts` und die Fotos aller Welten in vier Größen (`node scripts/hud-fotos.mjs`, unten).

## 1. Eine Ordnung für alle Welten

Spiele aller Genres legen dieselben Dinge an ähnliche Stellen. Daran halten sich alle Welten von Brett & Blatt, damit ein
Kind nach dem Wechsel der Welt nicht neu suchen muss.

| Zone | Was dort steht | Bausteine |
|---|---|---|
| **Oben links** | Weltmenü-Knopf mit Zurück, darunter Ziel bzw. Quest und Fortschritt | `WorldMenu` (`menuButton`), `goal`, `status` |
| **Oben Mitte** | Kurzes Ziel bzw. Aufgabe der Runde, wenn es oben links keinen Platz hat | `goal` |
| **Oben rechts** | Umwelt und Leute: Leuteband (Party zuerst, dann Mitspieler), Tageszeit, Ort, Minikarte | `PeopleBand` (`people`), `minimap`, Umwelt im Band |
| **Links Mitte** | Meldungen und Ereignisse, Reaktionen | `feed`, `radialButton` |
| **Unten Mitte** | Leiste bzw. Befehlskarte, Tastenleiste | `hotbar`, `commandCard`, `keyLegend` |
| **Unten links** | Bewegen-Stick (Touch) | `touchMove` |
| **Unten rechts** | Daumen: **höchstens drei** große Knöpfe (Springen, Hauptaktion, eine weitere) | `touchActions`, `bagButton`, `modeButton` |
| **Auf Abruf** | Fenster: Weltmenü, Beutel, Rezeptbuch, Karte groß, Leute hier | `ContainerWindow`, `RecipeBook`, `MinimapWindow`, `WorldMenuDialog`, Dialog des Leutebands |

Regeln:

- **Kinder zuerst:** große Ziele (ab 44 px), Wörter statt Abkürzungen, nichts blinkt, keine Emoji, Symbole nur aus `packages/ui/src/icons`.
- **Kopfzeilen gibt es nicht mehr.** Was eine Welt früher in einer Leiste über der Bühne zeigte (Kamera, Raum, Neu starten,
  Optionen), steht im Weltmenü. Sichtbar bleiben nur zwei Knöpfe: „Menü“ und „Zurück“ (Entscheidung Cornelius, G1).
  Welten mit vielen Einträgen (bisher Mutschelbach) ordnen es in Unterseiten (`pages`): kurze Hauptseite mit Kacheln, B und Esc führen zurück.
- **Party und Mitspieler stehen in jeder Welt oben rechts** (Entscheidung Cornelius). Die Party-Pille der Plattform ist in den Welten aus.
- **Selten Gebrauchtes ins Menü,** Häufiges an den Rand, Bewegung und Daumen unten.
- **Handy quer** (Bühne etwa 300 px hoch): oben links Menü, oben rechts Leute, unten Stick und Daumen; Leiste bzw. Karte unten in der Mitte.
  Reicht der Platz nicht (große Knöpfe, 150 % Schrift), legt sich das Leuteband als Ersatzlage über die Bühne.

## 2. Genre-Profile

| Genre | Vorbild | Oben links | Oben rechts | Unten Mitte | Daumen | Auf Abruf |
|---|---|---|---|---|---|---|
| Bauen und Überleben (Sandbox) | Minecraft | Menü, Quest-Schritt | Leute, Tageszeit, Ort | Leiste 1–9 | Springen, Setzen bzw. Abbauen, Beutel | Beutel, Rezeptbuch, Truhe |
| Hüpfspiel (Plattformer) | Mario | Menü, Sterne bzw. Ziel | Leute, Zeit | – | Springen, Hecht | Kurse, Geist |
| Aufbau (City-Builder) | Anno, Townscaper | Menü, Bauwerke, Ziel | Leute, Minikarte | Befehlskarte (Bauwerke) | Bauen, Drehen | Lieferlauf, Sterne |
| Strategie (gewaltfrei) | Pikmin, RTS | Menü, Vorrat | Leute, Minikarte | Befehlskarte | Befehlen, Sammeln | Karte groß, Gruppen |
| Rennen und Parcours | Fall Guys | Menü, Runde | Leute, Rang als eigene Zeit | – | Springen, Hecht | Ergebnis (später ohne Rangliste) |
| Treffpunkt (Social Hub) | Animal Crossing | Menü, Ort | Leute, Tageszeit | – | Reaktionen | Schwarzes Brett, Schutzblase |
| Labor und Werkzeug | Physik-Sandkasten | Menü | Leute | Messwerte als Tafel | Springen | Proben, Profile |

## 3. Zielbild je Welt

- **Klötzchenland (Sandbox):** Menü mit Kamera, VR, Vollbild, Maus fangen, Raum, Zurücksetzen und Weltabschnitt (Setzen,
  Abbauen, Sagen und Leute, Ruhemodus, Gesten, Wetter, Welt-Plätze). Oben Mitte der Quest-Schritt, oben rechts Leuteband mit
  Tageszeit und Ort als Umwelt. Unten Leiste, rechts Beutel und Bauen. Später: Rezeptbuch als eigener Knopf, Handel.
  Seit G4 (#1969): Ortsanzeige (Ort in der Nähe bzw. Gelände, Tageszeit, Wetter) unter dem Menüknopf, Minikarte rund um die eigene
  Lage (Ausschnitt 80 × 80 Blöcke, große Karte dreifach) mit Tischen, Orten und Wegpunkt, Werkzeug in der Hand mit Abnutzungsbalken
  über der Leiste.
  Seit G5 (#1970): aktive Quest als `QuestChip` in der Zielzone (statt der festen Kette, wenn der Pass Quests zählt) und Sammelbuch
  (Funde, Gebasteltes, Tiere) aus dem Weltmenü.
- **Gipfelhüpfer (Plattformer):** Menü mit Kurswahl, Geist und Bodenkreis; oben Mitte das Ziel, oben links Sterne; Daumen
  Springen und Hecht. Seit G3 (#1968): Laufleiste (Kurs, Zeit, Fahnen, Sterne, eigene Bestzeit, Geist-Abstand) statt Zielanzeige, Ergebniskarte statt Zieleinlauf-Liste.
- **Brezelbach 3D (Aufbau):** Menü mit Bauansicht und Spaziergang, Zoom, Tisch drehen, Gäste bauen lassen, Sterne verdienen
  und Dorf zurücksetzen. Befehlskarte der Bauwerke oben rechts unter dem Leuteband (Handy hoch) bzw. unten Mitte (quer).
  Seit G4 (#1969): Infokarte zum Bauwerk bzw. zur Vorschau unter dem Zeiger (Größe, Kosten, Sperrgründe), Minikarte (Insel und
  Brezelwiese mit Bauwerken, Haltepunkten, Mitspielern und dir) und Reaktionen übers Radialmenü (`hud: true`, G bzw. Y).
  Seit G5 (#1970): `QuestChip` in der Zielzone und Sammelbuch der Bauwerke aus dem Weltmenü.
- **Sammelfieber (Strategie):** Menü mit Bots und Neustart; oben links Vorrat und Korb, oben rechts Leute und Minikarte,
  unten Befehlskarte im Befehlen.
- **Dorf (Treffpunkt), umgesetzt in G2 (#1967):** eigene Belegung `DORF_HUD` ohne Leiste, Beutel und Bauen. Oben links Menü und
  Zurück, darunter die Ortsanzeige (Ort, Tageszeit, Wetter, Füllstand, „Zurück an meinen Platz“); oben rechts Leuteband und
  darunter die Minikarte mit Tischen, Orten, Toren und Wegpunkt (große Karte per Antippen oder `M`); unten das Ereignisband
  (Tisch, Portal, Ort) und drei Daumenknöpfe (Springen, Benutzen, Hinsetzen), dazu Reaktionen. Schwarzes Brett, „Heute im
  Dorf“, Tischliste und Schutzblase sind Fenster aus dem Weltmenü (Abschnitt „Diese Welt“) und dem Leuteband, das Klassendorf
  ebenso. Die Personenliste des Dorf-Fensters ist ins Leuteband gewandert. Seit G5 (#1970) zeigt die Zielzone die Quest des Dorfs
  (`welt:dorf:tisch`).
- **Rumpelpfad (Parcours), umgesetzt in G3 (#1968):** eigene `RUMPEL_HUD` mit Weltmenü, Leuteband, Laufleiste (Zeit, Meter bis ins
  Ziel, Sterne, eigene Bestzeit) und Ergebniskarte (eigene Zeit, Sterne, im Raum Teamsumme); keine Rangliste mehr.
- **Spielwiese, Bewegungslabor (ohne HUD-Gerüst):** nur Weltmenü und Leuteband (fest oben links bzw. rechts); die Klassen-Bestenliste
  des Labors ist seit G3 entfernt, Messwerte nur mit `?technik=1` (Spielwiese).
- **Partybildschirm:** unverändert (Etappe G6); die Pille bleibt dort und auf allen Seiten außerhalb der Welten.

## 4. Bestandsaufnahme G0 (Fotos, 19.12.2026)

`node scripts/hud-fotos.mjs [--party] [--menue] [--ziel <Ordner>] [ids …]` fotografiert nach `corepack pnpm build` alle acht
Weltmodi und die Party-Seite in 390 × 844, 844 × 390, 1280 × 800 und 1920 × 1080 und schreibt `bericht.txt` mit
Überdeckungen (Party-Pille bzw. Leuteband gegen Sticks, Daumenknöpfe, Leiste, HUD-Zonen und Kopfzeilen). Für die Party den
Web-Bau mit `VITE_GAME_SERVER=http://127.0.0.1:8787` und den lokalen Spieleserver nutzen (Port 4173 ist dort erlaubt).

Befunde vorher:

- Die Party-Pille überdeckte in allen acht Modi bei 390 × 844 und 844 × 390 den Bewegen-Stick.
- Bei 1280 × 800 überdeckte sie HUD-Zonen in Gipfelhüpfer, Brezelbach 3D und Sammelfieber, bei 1920 × 1080 in allen HUD-Welten und im Dorf.
- In Klötzchenland lag „Welt-Plätze“ über der Kopfzeile (seit G1 ein Eintrag im Weltmenü).
- **Tastenkonflikt T:** Die Sprechtaste des Raums lag auf `T`, Klötzchenland öffnet mit `T` den Tisch und Sammelfieber
  befiehlt mit `T` „alle“. Gelöst in G1: Die Sprechtaste ist jetzt **`P`** (`PUSH_TO_TALK_CODE` in
  `apps/web/src/components/RoomVoice.tsx`), `KeyP` ist für Welten reserviert (`isReservedInput`).

Nach G1 meldet derselbe Lauf in keiner Größe eine Überdeckung.
