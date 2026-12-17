# Begleittier-Avatare ins Spiel einbauen: Prototyp-Plan

Stand 14.12.2026. Nur Plan, noch kein Code. Bezug: #1579, #1583, #1587 (Spielfigur), #1395 und #1420 (bewegte Porträts), Button Quiz.

## 1. Was schon da ist

Es gibt drei getrennte Avatar-Schichten, die bisher nirgends in einer Partie zusammenlaufen:

| Schicht | Was | Wo es heute läuft |
| --- | --- | --- |
| Gemaltes Passtier (76 Tiere) | Ölbild, ruhige 6-s-Schleife (Wan 2.2, WebM/MP4), Gefühls-Clips Freude/Ärger/Staunen/Enttäuschung (nur teils erzeugt) | Spielerchip und Wappenschild (`renderAvatarMood`), Siegerehrung (`Ceremony.tsx`, `seatMood`) |
| Spielfigur 2D (Kind + Begleiter) | SVG mit Gelenken, 98 Bewegungen im Katalog (25 gebaut), Ereignisse (`onEvent`), `<PlayerFigure clip play …>` | nur Pass/Baukasten, Prüfstand `#/figuren`, Lobby (`MemberFigure`) |
| Spielfigur 3D (Klötzchen) | `packages/figur3d`, `FigureStage`, gleiche Clips, Mischer, hart/rund | nur Pass und Prüfstand |

Wichtig: Der Begleiter ist seit 14.12. immer das Tier im Pass (`PASS_PETS`, alle 76), `figureFromSeed(name)` liefert Figuren für Bots und Gäste, und `MemberInfo.figure` bringt die Figur online schon zu allen Mitspielern. **Es fehlt nur der Einbau in die Spiele** (`spielfigur.md`, Schritt 7: „Spielerchip und Sitzring“).

## 2. Mögliche Einbauorte (bewertet)

| # | Ort | Nutzen | Aufwand | Risiko |
|---|---|---|---|---|
| A | **Spielerchip/Wappenschild in der Seitenleiste** (`PlayerChip`): Begleiter reagiert auf Ereignisse des Spiels | in jedem Spiel sofort sichtbar, Hot-Seat und online | mittel (ein Zeichner-Haken wie `setAvatarMoodRenderer`, Ereignisquelle) | viele Instanzen (8 Plätze × SVG-Animation); klein = kaum erkennbar |
| B | **Siegerehrung/Partieende** (`Ceremony.tsx`): Podium mit ganzer Figur (jubeln, trösten, Tanz), 3D nur für Platz 1 | großer Effekt, ein Ort, 1 Canvas | gering | gering |
| C | **Button Quiz als Pilotspiel**: Platz-Begleiter schauen beim Frage-Aufbau, heben beim Buzzer die Pfote, jubeln bei richtig, schütteln den Kopf bei falsch | klare Ereignisse (`ask/answer/reveal`), Tisch ist 2–8 Plätze, brandneu, kein Altlast-Layout | mittel | gering |
| D | Lobby/Sitzring (`SeatRing`) | Sitzring zeigt Gegenüber in groß | mittel | Layout, nur ab 680×560 |
| E | 3D-Tisch (`tisch3d`, Web/VR): Figur hinter dem Stuhl | Wow, VR | hoch (Tischbeschreibung kennt keine Figuren) | Mobile-Leistung; später |
| F | Lernstoff-Spiele (Quiz-Hülle): Begleiter erklärt/lobt | pädagogisch | später, braucht Ton/Vorleser (#1432) | Datenschutz-Schalter prüfen |
| G | Brezelbach (Dorf, Backzeit-Bote #1577) | Begleiter ist dort schon der Bote | gering | andere Welt, kein Spielpartner |

**Empfehlung:** Prototyp = **C + B**, technisch getragen von **A**. Button Quiz ist das einzige Spiel mit sauberen, kurzen Ereignissen, ohne bestehendes Tischlayout zu brechen; die Siegerehrung ist der günstigste Ort für den 3D-Auftritt.

## 3. Prototyp-Umfang („Begleiter am Tisch“)

**Ziel:** In einer Button-Quiz-Partie sitzt neben jedem Spielerchip der Begleiter (2D-Figur oder nur Tier-Hälfte) und reagiert; am Ende tritt die Gewinnerfigur auf der Siegerehrung auf (3D optional, per Schalter).

### Bausteine
1. **`SeatCompanion` (packages/ui):** dünne Komponente über `PlayerFigure` mit `view="pet"` (nur Tier) bzw. `all`; Eingabe `spec`, `reaction` (Enum), `size`. Weicher Zähler `play` für Wiederholung.
2. **Reaktionsabbildung als Daten:** `COMPANION_REACTIONS` in der Engine, z. B. `lauern → schauen`, `buzzer → zeigen`, `richtig → jubeln`, `falsch → kopfschuetteln` (kein Umfallen oder Schaden, nur Katalognamen mit Ersatz über `figureClipFor`, siehe Kinderregeln), `sieg → jubeln`, `verloren → trösten`/`stehen`. Vor dem Bauen die tatsächlich gebauten Clips (25 im Kernsatz) gegen diese Liste prüfen.
3. **Ereignisquelle ohne Spielregeln anzufassen:** UI leitet Reaktionen aus Sicht-Änderungen ab (Phasenwechsel, Punktestand je Platz, wer gebuzzert hat). Kein neues Protokoll, funktioniert online und Hot-Seat gleich. Später optional `GameUi.companionEvents(prev, next) → {seat, reaction}[]` als Standard-Schnittstelle für weitere Spiele.
4. **Figurquelle je Platz:** eigener Platz → `figureStore`; Online-Mitspieler → `MemberInfo.figure` (nur, wenn „Spielfigur im Raum zeigen“ an ist); Bots/Gäste/Hot-Seat-Mitspieler → `figureFromSeed(name)` mit dem Passtier des Sitzes. Fehlt alles: bisheriges gemaltes Porträt/Schleife, **kein Bruch**.
5. **Einhängen in `PlayerChip`:** optionales Feld `companion?: ReactNode` bzw. Renderer-Haken wie `setAvatarMoodRenderer`, damit `packages/ui` die Web-Zuordnung nicht kennt; Platz neben Wappenschild, Größe aus `tableLayout`.
6. **Siegerehrung:** in `Ceremony.tsx` die Podiumsplätze mit `PlayerFigure` (2D) in `jubeln`/`schauen`; Platz 1 optional `FigureStage` (nachgeladen, nur wenn `canUseWebGL`, Qualität `figure3dQuality()`).
7. **Schalter und Barrierefreiheit:** Einstellung „Begleiter am Tisch“ (an/aus, Vorgabe an), automatisch ruhig bei „Bewegung reduzieren“ und Datensparmodus (`motionAllowed.ts`), Fallback auf Standbild; `aria-hidden`, Reaktionen werden nicht vorgelesen.

### Nicht im Prototyp
- Anziehen/Baukasten ändern (existiert), neue Clips erzeugen, 3D-Tisch/VR, SNES, Sprite-Blatt-Export, Gefühls-Clips-Erzeugung auf dem Desktop.

## 4. Technik, Leistung, Risiken

- **Leistung:** WAAPI-SVG ×8 ist auf dem Handy vermutlich ok; zur Absicherung nur sichtbare Plätze animieren, nicht-aktive Begleiter ruhen (nur Idle-Schleife, nur der gerade Reagierende spielt). Messen mit `scripts/platz-messen.mjs` und Rauchtest.
- **Platz:** Seitenleiste ist schon eng; im Hochformat (`stack`/`rail`) nur Tier-Kopf (`view` Ausschnitt) oder aus. Schwellen gehören in `tableLayout`, nicht verstreut.
- **Zwei Avatar-Systeme:** Passtier-Schleife (Video) und Begleiter (SVG) nie gleichzeitig am selben Chip. Regel: Begleiter an → Standbild + Figur, aus → bisherige Schleife.
- **Datenschutz/Freigabe:** Figur online schon über `MemberInfo.figure` mit Opt-in; keine neuen Daten je Kind. Kein Freigabe-Schalter nötig, solange nur vorhandene Felder gelesen werden (vor dem Bau gegen `features.ts` prüfen).
- **Kinderregeln:** keine Schadens-/Umfall-Animationen, Fehlerreaktion ist freundlich (Kopfschütteln, Schulterzucken).
- **Bots:** kein Passtier-Konflikt (`bot:<id>`-Porträts bleiben; ihre Begleiter kommen aus `figureFromSeed`).

## 5. Arbeitspakete (jeweils klein, ein PR)

1. Reaktionsabbildung + Test (alle Namen abrufbar, Ersatz vorhanden). *Routine, günstiges Modell reicht.*
2. `SeatCompanion` + Haken in `PlayerChip`, Einstellung und Reduce-Motion-Verhalten.
3. Button Quiz: Ereignisableitung aus Sicht-Änderungen, Probe mit Bots; `tests` für Ableitung (rein, ohne Browser).
4. Siegerehrung 2D, danach 3D für Platz 1 (nachgeladen).
5. Rauchtest/Prüfstand, Platzmessung, Bildschirmfotos in Hoch- und Querformat; Doku in `spielfigur.md` + `CHRONIK.md`.
6. Danach Verallgemeinerung: `GameUi.companionEvents` und zweites Spiel (Vorschlag: Schwarzer Peter oder Eins!, beide kartenbasiert mit klaren Ereignissen).

Geschätzt: Arbeitspakete 1–5 ein Zweig, ein PR (`Refs`-Issue nötig, Status `Ready` durch Cornelius).

## 6. Offene Fragen an Cornelius

1. Pilotspiel: Button Quiz (Empfehlung) oder ein Kartenspiel?
2. Begleiter nur als Tier oder Kind **und** Tier in der Seitenleiste?
3. 3D auf der Siegerehrung im Prototyp mit dabei oder erst nach der 2D-Probe?
4. Neues Issue anlegen (`status: Idee`) oder an #1587 Phase 5 hängen?
