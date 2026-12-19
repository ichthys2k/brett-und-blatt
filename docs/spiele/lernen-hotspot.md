# Lernart „Bild-Hotspot“: Beschriften und Antippen (#2012)

Stand 19.12.2026, Konzept (Opus) für den Bau (Sonnet). Teil von #2006, Ursprung ist der Querschnittsbefund Nr. 4 in [`lernen-weitere-faecher-recherche.md`](lernen-weitere-faecher-recherche.md). Wo die Lernart herkommt: [`lernen-hub.md`](lernen-hub.md) Abschnitt 3 (Lernarten) und [`mathe-lernen.md`](mathe-lernen.md) §8 (Bilder `figur:`) und §11 (Werkzeug).

**Kern in drei Sätzen.** Eine neue Lernart `hotspot` liest den neuen Notiztyp „Brett & Blatt: Bildzonen“. Dessen Masken stehen unverändert im Anki-Feld „Occlusion“, das Bild ist eine eingebaute Bildtafel (eine Figur `figur:<tafel>()`). Für die Spiele gibt es keinen neuen Fragetyp: `deriveItems(…, 'choice')` macht aus jeder Zone zwei gewöhnliche `ChoiceItem`s („Was ist markiert?“ und „Wo ist …?“). Damit spielen alle Auswahl-Lernspiele ohne Änderung mit. Beim Tippen bringt ein Antwort-Werkzeug `zone(<tafel>)` das echte Antippen.

## 1. Entscheidungen

| Frage | Entscheidung | Begründung |
|---|---|---|
| Eigene Lernart oder Erweiterung der Bildverdeckung? | **Eigene Lernart `hotspot`** (`LearnKind`), **Daten im Anki-Format der Bildverdeckung** | Ankis Bildverdeckung kennt keine Beschriftung je Maske; die braucht ein eigenes Feld. Als eigene Lernart erscheint sie im Hub (Zählung, Stoffauswahl). Weil sie wie Schätzfrage, Ereignis und Vorlage nur nach `choice` abgeleitet wird, ändern sich die Spiele nicht. |
| Woher kommt das Bild? | **Eingebaute Bildtafel als Figur** `figur:<tafel>(…)` in der Engine, eigenes SVG ohne Text von außen | Nur Figuren zeichnen die Spiele heute (`isMathFigure` → `LearnFigure`). Ein Bildname aus einem Fremdpaket erscheint in der Quiz-Hülle nur als Text. Eine Figur reist online als kurzer Code mit (Option `lern`, höchstens 14 000 Zeichen) und wird für Anki als `figur-<tafel>.svg` exportiert (`figureMediaSvg`, `apps/web/kataloge.ts`). Auch der Rückweg funktioniert schon (`imageOf` → `figureFromFileName`). |
| Wo liegt die Lage der Zonen? | **In der Bildtafel** (Engine) als Occlusion-Text. Die Inhaltsdatei trägt dasselbe Feld „Occlusion“, ein Test prüft, dass beide gleich sind | Der Code einer abgeleiteten Frage (`figur:pflanzenzelle(3)`) muss die Zone zeichnen können, ohne die Inhaltsdatei zu kennen. Das Feld in der Datei braucht Anki, damit dort die Bildverdeckung funktioniert. |
| Antippen in Auswahlrunden? | **Nein, dort Nummern statt Antippen** („Wo ist …?“ zeigt nummerierte Teile, Antworten „1“–„k“) | `typed` gilt für den ganzen Spielstand. Ein Wechsel je Frage hieße, Züge, Sicht, Bots und Joker anzufassen (gleiche Abwägung wie beim Werkzeug in [`mathe-lernen.md`](mathe-lernen.md) §11, „Auswahl-Modus“). Mit `antworten=tippen` zeigt das Werkzeug `zone(…)` das echte Antippen. |
| Fremde Anki-Notizen „Image Occlusion“ mit eigenen Fotos? | Nur im Karteikasten (geht heute schon: `render.ts` → `occlusionCard`), **nicht in Spielen** | Sie haben keine Beschriftungen und kein Bild, das die Spiele zeichnen können. |

## 2. Datenformat

**Notiztyp „Brett & Blatt: Bildzonen“** (`BUB_ZONES_NOTETYPE_ID = 1_600_000_002_013`, `BUB_ZONES_NOTETYPE_NAME`, `BUB_ZONES_FIELDS` in `packages/engine/src/anki/gameNotetypes.ts`, gebaut mit `learnType(…, kind = 1)` als **Lückentext-Typ**, wie der Merkkasten). Die Reihenfolge der Felder folgt Ankis Vorlage (Occlusion, Image, Header, Back Extra, Comments), damit `occlusionCard` in `render.ts` die Karteikarte ohne Änderung zeichnet: Titel = Kopf, Erklärung = Zusatz, Beschriftungen = Kommentar.

| # | Feld | Rolle (`ROLES.hotspot`) | Inhalt |
|---|---|---|---|
| 1 | Occlusion | `occlusion` | `{{c1::image-occlusion:ellipse:left=.42:top=.38:rx=.1:ry=.09:oi=1}}<br>{{c2::…}}`. Nur `rect`, `ellipse` und `polygon`, Werte als Anteil der Bildgröße (`parseOcclusion`). Nummern 1…k lückenlos, eine Form je Nummer. |
| 2 | Bild | `image` | `<img src="figur-pflanzenzelle.svg">` (wird über `imageOf` zu `figur:pflanzenzelle()`) |
| 3 | Titel | `title` | „Pflanzenzelle (Lichtmikroskop)“ |
| 4 | Erklärung | `info` | Text für die Rückmeldung (optional) |
| 5 | Beschriftungen | `labels` | eine Zeile je Zone in der Reihenfolge c1…ck (`<br>` getrennt, `fieldList`). Klammerteile gelten beim Tippen als freiwillig („Zellkern (Nukleus)“, `checkTextAnswer`). |
| 6 | Stufe | `level` | 1–5 (optional) |
| 7 | Thema | `category` | optional |

- **guid** `bub:biologie:<kennung>`, z. B. `bub:biologie:bz-pflanzenzelle`. Die Kennungen der abgeleiteten Fragen sind `<guid>#was-<n>` und `<guid>#wo-<n>`. So bleibt der Lernstand je Zone erhalten. Wird eine Zone eingefügt, gilt die Regel „neue Frage, neue Nummer“: Nummern werden nie umgehängt, neue Zonen bekommen die nächste freie Nummer.
- **Vorlage für Anki:** vorn `{{#Titel}}…{{/Titel}}`, `<div style="display:none">{{cloze:Occlusion}}</div>`, `<div id="image-occlusion-container">{{Bild}}<canvas id="image-occlusion-canvas"></canvas></div>` und der Aufruf `anki.imageOcclusion.setup()` wie in Ankis eigener Vorlage. Hinten zusätzlich Erklärung und Beschriftungen. Brett & Blatt führt dieses Skript nie aus (`occlusionCard`). Ob es in Anki ab 23.10 läuft, prüft Cornelius beim Abnehmen. Geht es dort nicht, bleibt die Karte trotzdem lesbar (Bild und Liste).
- **Lernart** `HotspotItem extends LearnBase { kind: 'hotspot'; board: string; occlusion: string; labels: string[]; title?: string; info?: string }` in `learnItems.ts`. `itemOf` liefert null, wenn das Bild keine bekannte Tafel ist, die Zahl der Zeilen nicht zur Zahl der Zonen passt oder es weniger als 4 Zonen gibt.
- **Bildtafel** (`packages/engine/src/math/zoneBoards.ts`): `ZONE_BOARDS: Record<string, { label: string; w: number; h: number; body: string; occlusion: string; anchors?: Record<number, [number, number]> }>`. Name nur `[a-z]+` (Regel aus `figures.ts`). `body` zeichnet mit `currentColor` und `ACCENT` wie die übrigen Figuren und enthält keine Schrift, weil Beschriftungen die Lösung verraten würden. `anchors` gibt den Ankerpunkt der Nummer je Zone an, ohne Angabe gilt die Mitte der Form.

## 3. Ableitung in Fragen

In `toChoices` (`learnItems.ts`) entstehen je Zone n zwei Entwürfe, beide in `closed`. So werden sie nie mit Antworten anderer Notizen aufgefüllt, genau wie Fragen im Format `zeichen`.

| Modus | `question` | `image` | `correct` | `wrong` | `tool` |
|---|---|---|---|---|---|
| **Was ist das?** | „Was ist markiert?“ (mit Titel: „Pflanzenzelle: Was ist markiert?“) | `figur:<tafel>(n)`: Zone n mit dicker gestrichelter Linie und Pfeil | `labels[n-1]` | 3 andere Beschriftungen derselben Tafel (zufällig) | – |
| **Wo ist …?** | „Wo ist der Teil ‚Zellkern‘?“ (vorlesbar, ohne Artikelraten) | `figur:<tafel>(0)`: alle Zonen mit Nummernplakette | `"n"` | 3 andere Nummern derselben Tafel | `zone(<tafel>)` |

- **Figur-Argument:** keins = nur das Bild, `0` = alle Nummern, `n` (1…k) = Zone n markiert. `check` lässt nur ganze Zahlen von 0 bis k zu. `alt` verrät keine Beschriftung, es lautet etwa „Pflanzenzelle, Teil 3 markiert“ bzw. „Pflanzenzelle mit Teilen 1 bis 8“.
- **Beim Tippen:** Bei „Was ist das?“ wird die Beschriftung getippt und mit `checkTypedAnswer` geprüft (Wörter seit #2010). Bei „Wo ist …?“ zeigt `AnswerInput` das Werkzeug: Antippen der Zone gibt `"n"` ab, die Prüfung bleibt unverändert.
- **Werkzeug `zone(<tafel>)`** in `packages/engine/src/math/tools.ts`: Name in `ANSWER_TOOLS`, ohne Zahlen. `WORDS.zone` = Namen der Tafeln, `arity` = [0, 0], `AnswerTool` erweitert um `{ kind: 'zone'; task: { board: string } }`. Das Werkzeug enthält die Lösung nicht. `answerToolResult` gibt für `zone` `''` zurück (Doku: „kein festes Ergebnis“). `checkToolShape('zone', …)` wirft „zone entsteht nur aus Bildzonen, nicht in Vorlagen“, damit niemand es in eine Aufgabenvorlage schreibt.
- **Bild doppelt vermeiden:** Bei einem Zonen-Werkzeug zeigt die Frage das Bild nicht zusätzlich. Neue Hilfsfunktion `toolDrawsImage(tool)` (Engine, true für `zone`), genutzt in `withQuizUi.tsx` (Tipp-Zweig), Wissensrad und Schatzleiter.
- **Spiele ohne Bilder:** button-quiz, bible-quiz, duck-rally, einer-gegen-alle und team-relay zeigen das Bild einer Auswahlfrage nicht. Deshalb bekommt `LearnPicker` die Eigenschaft `images?: boolean` (Standard false). Ohne sie filtert `learnChoiceItems` bzw. `topicChoiceItems` Einträge mit `needsImage(item)` heraus (Engine: true, wenn `image` eine Zonen-Tafel ist). `images` setzen die Quiz-Hülle (`withQuizUi.tsx` Zeile `SetupExtra`), knowledge-wheel, treasure-ladder und tower-climb. Paare, Begriffe und Wörter entstehen aus `hotspot` nicht (`toPairs`, `toTerms` und `learnWords` überspringen die Lernart, weil ihr `default`-Zweig sie gar nicht kennt).
- **Online:** Die Option `lern` enthält nur abgeleitete `choice`-Einträge. `OPTION_FIELDS.hotspot` = `['board', 'occlusion', 'labels', 'title', 'info', 'level', 'category']` steht nur für die Vollständigkeit (der Typ verlangt alle Lernarten). `required.hotspot` = `['board', 'labels']`, und der Server verwirft Tafeln, die er nicht kennt. Am Protokoll ändert sich nichts.

## 4. Bedienung des Werkzeugs `zone` und Barrierefreiheit

`packages/ui/src/answerTools/zone/ZonePicker.tsx`, CSS-Präfix `bub-zp-`, angemeldet nachgeladen in `register.tsx` (`ZonePickerLazy`), Stile in `apps/web/src/styles.css`.

| Eingabe | Verhalten |
|---|---|
| Maus, Finger | Ein Tippen auf eine Fläche oder Plakette wählt die Zone aus (dicke Linie, Muster, Nummer). Ein zweites Tippen auf dieselbe Zone oder der Knopf „Abgeben“ (≥ 44 px) gibt `"n"` ab. Ein Tippen daneben wählt die nächste Zone im Umkreis von 22 px, sonst nichts. |
| Tastatur | Jede Plakette ist ein `<button>`. Tab läuft in der Reihenfolge c1…ck, die Pfeiltasten springen geometrisch zur nächsten Zone in der Richtung, Enter/Leertaste wie Tippen. |
| Steuerkreuz + A | `useInputIntent` (wie in `zahlenstrahl/NumberLine.tsx`): Das Steuerkreuz springt geometrisch (`zoneInDirection`), A wählt aus bzw. gibt beim zweiten Mal ab. Der Fokus beginnt auf der ersten Plakette. |
| Bildschirmleser | Plakette `aria-label` = „Teil 3, oben links“ (Lage in Worten aus der Mitte der Zone, nie die Beschriftung), Bild `role="img"` mit `figureAlt`. „Wo ist …?“ bleibt für blinde Kinder schwer, deshalb ist „Was ist das?“ der Standard (Hinweis im Konzept, keine eigene Lösung). |
| Ziele und Farben | Plaketten sind mindestens 44 × 44 px. Ein Test verlangt, dass die Anker einer Tafel bei 320 px Bildbreite mindestens 44 px auseinanderliegen. Eine ausgewählte bzw. markierte Zone zeigt man immer mit Linie, Strichmuster und Nummer bzw. Pfeil, nie nur mit Farbe. |

## 5. Treffertest (reine Funktionen, `packages/engine/src/anki/zones.ts`)

- `zoneAt(shapes, x, y, tolerance = 0): number | null`: Punkt in Rechteck, Ellipse ((dx/rx)² + (dy/ry)² ≤ 1) oder Vieleck (Strahlverfahren). Überlappen sich Zonen, gewinnt die **kleinste Fläche** (der Zellkern liegt im Zellplasma). Ohne Treffer nimmt die Funktion die nächste Zone innerhalb von `tolerance` (Abstand zum Rand). Koordinaten 0…1, die Oberfläche rechnet Pixel um.
- `zoneArea(shape)`, `zoneCenter(shape)` (Rechteck bzw. Ellipse: Mitte; Vieleck: Mittelwert der Ecken), `zoneAnchor(board, n)`.
- `zoneInDirection(anchors, from, dir)`: nächste Zone im 90°-Kegel der Richtung, sonst null.
- `zonePlace(center)`: „oben links“, „Mitte“ usw. (3 × 3 Felder).

## 6. Beispielpaket

`content/biologie/bildzonen/zellen.txt` (neuer Eintrag `biologie: { read: learnPackFromText, write: learnPackToText }` in `CONTENT_FORMATS`), Stapel `Biologie 6::Zellen`, Schlagwörter `fach::biologie klasse::6`, `#bub paket:{…"license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt … fachlich prüfen"}`. Zwei Tafeln, beide selbst gezeichnet (keine Fremdbilder, keine Lizenzfrage):

| Tafel | Zonen (c1…) |
|---|---|
| `pflanzenzelle` | Zellwand, Zellmembran, Zellplasma, Zellkern, Vakuole, Chloroplast (6) |
| `tierzelle` | Zellmembran, Zellplasma, Zellkern, Mitochondrium (4) |

## 7. Dateien und Tests

| Datei | Änderung |
|---|---|
| `packages/engine/src/types.ts` | `LearnKind` um `'hotspot'` |
| `packages/engine/src/anki/learnItems.ts` | `LEARN_KINDS`, `LEARN_KIND_LABELS` („Bild mit Zonen“ / „Bilder mit Zonen“), `ROLES.hotspot`, `LEARN_ROLE_LABELS` (occlusion „Bildmasken“, labels „Beschriftungen“, title), `KIND_BY_ID`, `HotspotItem`, `itemOf`-Zweig, `toChoices`-Zweig, `OPTION_FIELDS`, `required`, `needsImage` |
| `packages/engine/src/anki/gameNotetypes.ts` | Notiztyp Bildzonen, in `BUB_LEARN_NOTETYPES` |
| `packages/engine/src/anki/zones.ts` (neu), `anki/index.ts` | Treffertest und Navigation, exportiert |
| `packages/engine/src/math/zoneBoards.ts` (neu), `math/figures.ts` | Tafeln. `FIGURES` übernimmt sie als Figuren (min 0, max 1). |
| `packages/engine/src/math/tools.ts` | Werkzeug `zone`, `toolDrawsImage` |
| `packages/engine/src/anki/contentPacks.ts` | `CONTENT_FORMATS.biologie` |
| `packages/ui/src/answerTools/zone/` (neu), `register.tsx`, `index.ts` | `ZonePicker`, `zone.css` |
| `packages/ui/src/packs/LearnPicker.tsx`, `learnTopics.ts`, `withQuizUi.tsx` | `images`, Filter, Bild nicht doppelt |
| `packages/games/{knowledge-wheel,treasure-ladder,tower-climb}/src/ui/index.tsx` | `images` am `LearnPicker`, Bild nicht doppelt (Wissensrad, Schatzleiter) |
| `apps/web/src/styles.css`, `apps/web/src/console/Gallery.tsx` | Stile. Schauseite `#/bausteine`: neuer Abschnitt „Bildzonen“ (Tafel wählen, beide Modi, Werkzeug) |
| `content/biologie/bildzonen/zellen.txt` (neu) | Beispielpaket |
| `docs/spiele/lernen-hub.md` §3, `docs/chronik/2026-12-…-bild-hotspot.md`, `CLAUDE.md` (ein Satz unter „Inhalte als Anki-Text“), `AGENTS.md` | Doku |

Tests:
- `packages/engine/test/zones.test.ts`: Treffer in allen drei Formen, Überlappung (kleinste gewinnt), Toleranz, Rand, `zoneInDirection`, `zonePlace`.
- `packages/engine/test/zone-boards.test.ts`: Jede Tafel hat 4–12 Zonen mit lückenlosen Nummern, keine Schrift im `body` (kein `<text`), Anker ≥ 44 px auseinander bei 320 px, `figureSvg`/`figureAlt` für `()`, `(0)` und `(n)`, `(k+1)` ungültig, `figureFileName` ↔ `figureFromFileName`.
- `packages/engine/test/learn-hotspot.test.ts`: `learnItemsOf` liest den Notiztyp, `deriveItems('choice')` ergibt 2k Fragen mit eindeutigen Kennungen und nur Antworten derselben Tafel, `toPairs` ergibt nichts, `encodeLearnOption`/`decodeLearnOption` lassen die Fragen durch, eine unbekannte Tafel fällt weg, `answerToolError('zone(pflanzenzelle)') === null`, `zone(gibtsnicht)` meldet einen Fehler.
- `tests/bildzonen-inhalte.test.ts`: Jede Datei unter `content/biologie/bildzonen/` hat ein Occlusion-Feld gleich `ZONE_BOARDS[tafel].occlusion`, die Zahl der Beschriftungen stimmt, die guid passt zu `bub:biologie:`. Den Rundweg Lesen/Schreiben prüft `tests/inhalte-anki.test.ts` ohnehin.
- `packages/ui/test/zone-tool.test.tsx`: Klick auf eine Plakette, Abgabe beim zweiten Klick, Pfeiltasten springen, `aria-label` ohne Beschriftung, Abgabe nur einmal.
- Danach `corepack pnpm check`, Rauchtest der Quiz-Hülle (`corepack pnpm rauchtest quiz-tic-tac-toe knowledge-wheel`), auf `#/bausteine` mit Handy-Hochformat, Maus und Controller ansehen.

## 8. Etappen (ein Durchgang, ein PR)

1. **Engine:** `zones.ts`, `zoneBoards.ts` mit beiden Tafeln, Figuren, Tests der Zonen und Tafeln.
2. **Lernschicht:** Notiztyp, `HotspotItem`, Lesen, Ableiten, Option, `needsImage`, Test der Lernart.
3. **Werkzeug:** `zone` in `tools.ts` und `toolDrawsImage`, dann `ZonePicker` mit Anmeldung, Stilen und UI-Test.
4. **Einbau:** `LearnPicker` mit `images`, die drei Spiele und die Quiz-Hülle, Schauseite.
5. **Inhalt und Doku:** `zellen.txt`, Inhaltstest, Chronik, Hub-Doku, CLAUDE.md und AGENTS.md. Danach Prüfung, Push, PR mit `Refs #2012`, Issue auf Review.

## 9. Bewusst nicht umgesetzt

- Eigene Fotos und Bilder aus Fremdpaketen in Spielen. Später ginge das nur über einen Medienweg zu Server und Mitspielern.
- Textmasken und gedrehte Masken (wie bisher, `hints.ts` weist darauf hin).
- Antippen in Auswahlrunden (siehe Abschnitt 1) und ein Modus „alle beschriften“ (ziehen statt wählen).
- Karten für Erdkunde und Geschichte: Sie nutzen später dasselbe Format mit einer Tafel je Karte, kommen aber nicht in diesem PR.
- Ein Editor zum Zeichnen von Zonen in der App. Neue Tafeln entstehen im Code, Ankis Editor bleibt für den Karteikasten.
- Bilder in button-quiz, bible-quiz, duck-rally, einer-gegen-alle und team-relay (dort fehlen diese Fragen durch `images`). Mathe-Figuren in diesen Spielen haben dasselbe Problem schon heute und bekommen ein eigenes Issue.

## 10. Abweichungen beim Bau

Beim Bau (19.12.2026) gewählte Abweichungen vom Konzept, jeweils aus dem Code heraus:

- **`zoneAnchor(board, n)`** nimmt statt des Namens ein Objekt `{ shapes, anchors? }` (in `anki/zones.ts`, damit die Datei nichts aus `math/` importiert und kein Importkreis entsteht). Die Tafel-Seite liefert `zoneAnchors(name)` und `zoneShapes(name)` in `math/zoneBoards.ts`. `zoneAt` hat zusätzlich den Parameter `aspect` (Breite : Höhe des Bildes), damit die Toleranz von 22 px in x und y gleich lang ist.
- **Tafeln** werden aus Zonen in Zeicheneinheiten gebaut (`zonesOf`); das Feld `occlusion` entsteht daraus, damit Zeichnung, Masken und Anker nicht auseinanderlaufen. Die Zeichnung liegt mit 20 Einheiten Rand in der Fläche (340 × 280), Anker dünner Zonen (Zellwand, Zellmembran) sitzen außerhalb des Bildkörpers. Die Zonen sind in der Datei `zellen.txt` in Anteilen der Gesamtfläche angegeben.
- **Werkzeug `zone`:** Der Aufruf `zone(<tafel>)` wird in `buildTool` vor `checkToolShape` behandelt (eigener Pfad ohne Zahlen); `checkToolShape('zone', …)` wirft für Vorlagen wie im Konzept. `toolDrawsImage` nimmt den Werkzeugtext (`string | undefined`) statt der gelesenen Aufgabe.
- **Antippen:** Die Plaketten sind Knöpfe in der Tafel (HTML über dem Bild, SVG-Markierung der gewählten Zone mit Strichmuster); A klickt die fokussierte Plakette über die allgemeine Steuerung, nur das Steuerkreuz fängt das Werkzeug selbst ab (`useInputIntent`). Das Werkzeug setzt sich zurück, wenn es gesperrt und wieder frei wird; Quiz-Hülle, Wissensrad und Schatzleiter geben dem `AnswerInput` zusätzlich einen `key` je Frage (gleiche Tafel, gleicher Aufruf bei jeder Frage).
- **UI-Test** `packages/ui/test/zone-tool.test.tsx` prüft Zeichnung, Beschriftungen und die Rechnung ohne Browser (es gibt keine DOM-Testumgebung). Tippen, zweites Tippen, Pfeiltasten und Enter wurden in einem echten Browser auf `#/bausteine` (Reiter „Rechnen“, Abschnitt „Bildzonen“) geprüft; Controller auf echtem Gerät sind nicht geprüft.
- **Notiztyp:** Die Rückseite wiederholt die Vorderseite samt Skript (wie Ankis eigene Vorlage) statt `{{FrontSide}}`, weil die vorhandene Prüfung verlangt, dass Lückentext-Typen hinten `{{cloze:` enthalten.
- **Fach Biologie:** `learnTopics.ts` ordnet `biologie/` dem Fach Biologie zu und liest dort die Schlagwörter `fach::`/`klasse::` (wie bei Mathe), damit das Paket als „Biologie · Klasse 6, Zellen“ erscheint.
- **Ein Satz „Wo ist …?“ ohne Klammerzusatz:** In der Frage steht der Name ohne Klammer („Zellkern“ statt „Zellkern (Nukleus)“); die Beschriftung der Zone behält ihn.
