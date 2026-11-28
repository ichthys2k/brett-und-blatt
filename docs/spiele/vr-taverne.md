# VR-Taverne – begehbare Taverne mit Körpern, Physik und offenen Tischen

Stand 28.11.2026 (T0 und T1 auf `main`, T0 bis T7 auf `main`, T8 (Recherche) abgeschlossen; Plattformen ergänzt) · Vorhaben [#906](https://github.com/ichthys2k/brett-und-blatt/issues/906) · Vorgänger: #333, #340, #358, #368, #379 · Doku der heutigen App: [`docs/vr.md`](../vr.md)

## Wunsch (Cornelius, 28.11.2026)

> Avatare sollen eine körperliche Repräsentanz haben, also dass es wirkliche Personen gibt, die auch im Raum herumlaufen können. Es soll sich anfühlen wie in VRChat: herumlaufen, sich setzen, sich mit Voice-Chat unterhalten, Handgesten – und natürlich auch die Spiele selbst spielen, aber nicht müssen. Es braucht eine echte Physik, sodass man Spielfiguren mit der Handsteuerung anfassen und umwerfen kann, und Funktionen, die den Spielstand wieder fest auf dem Spielfeld platzieren. Dazu eine richtige Taverne, die schön aussieht und ordentlich gerendert wird: gemütlich, mit Licht, Soundeffekten, brennendem Feuer, Tischen und Sitzmöglichkeiten.

## Entscheidungen (28.11.2026)

| Frage | Entscheidung |
| --- | --- |
| Woher kommen Modelle und Texturen? | **CC0-Modelle** (z. B. Poly Haven, Kenney, Quaternius) plus eigene gemalte Texturen nach der [Stilbibel](../grafik/STILBIBEL.md). Jede Datei mit Quelle in `THIRD_PARTY.md`. Damit ist die bisherige Regel „keine Fremdmodelle“ für die VR-App aufgehoben – nur CC0, nichts mit Namensnennungs- oder Weitergabepflicht. |
| Wie groß ist die Taverne? | **Offene Taverne:** eine gemeinsame Taverne, in der jeder Tisch ein Raum ist; man läuft von Tisch zu Tisch. Vorher kommt eine Recherche zu Moderation, Jugendschutz und Datenschutz (T8), weil Schulklassen mitspielen. |
| Was passiert mit Umgeworfenem? | **Physik nur zum Anfassen.** Der Spielstand bleibt beim Server. Umgefallenes springt beim nächsten Zug oder nach ein paar Sekunden Ruhe an seinen Platz zurück; dazu ein Knopf „Aufräumen“. Das Umwerfen sieht nur, wer es tut; die anderen sehen die Hand und das Gehaltene wie heute (#385). |
| Wer darf hinein? (Nachtrag 28.11.2026) | **Plattformübergreifend: Web, Handy und VR.** Wer keine Brille hat, läuft im Browser am Rechner oder am Handy genauso durch die Taverne, setzt sich, redet und spielt – mit eigenem Avatar, den die Brillen-Spieler sehen, und umgekehrt. Siehe Abschnitt „Plattformen“. |
| Wie wird freigegeben? | Vorhaben mit Unter-Issues je Etappe; **T0 ist freigegeben**, die übrigen Schritte gibt Cornelius einzeln frei. |

## Was es schon gibt (Grundlage)

- Tisch, Kerzen, Kamin, Holzboden und Steinwände aus einfachen Körpern (`apps/xr/src/scene/Tavern.tsx`); alles ist um **einen** Tisch herum gebaut (`TABLE_CENTER`, `table-frame.ts`).
- Treffpunkt (#351): Kopf, Hände, Fingerbeugung, Gehaltenes und Zeigestrahl über WebRTC (`presence.ts`, `peers.ts`, `scene/Meet.tsx`); die Figur ist ein Kopf mit Emoji-Gesicht, Händen und Brustschild.
- Sprachchat (#352) mit Melden und Stummschalten, räumlicher Klang (#381), Gesten als Reaktionen (#386), Haptik (#380).
- Greifen und Ablegen mit Einrasten (#382–#384, `scene/grab.tsx`), Würfelbecher (#389), Tisch greifen/drehen (#387), Handgelenk-Menü und Sitzen/Stehen (#388).
- Alle 55 Online-Spiele laufen in der VR-App, viele mit eigenen 3D-Figuren (`scene/boards*.tsx`, `cards.tsx`).

Daran ändert der Umbau nichts Grundsätzliches: **Die VR-App kennt weiter keine Spielregeln** und spricht nur das [offene Protokoll](../protokoll.md).

## Grundsätze

1. **Spielstand gehört dem Server.** Physik ist Darstellung. Ein Zug entsteht nur, wenn eine Figur über einem erlaubten Ziel losgelassen (oder angetippt) wird – genau wie heute. Alles andere, etwa Umwerfen, Schubsen oder Stapeln, bleibt lokal und wird zurückgesetzt.
2. **Spielen ist ein Angebot, kein Muss.** Man kann herumlaufen, sitzen, reden und zuschauen, ohne einen Platz zu nehmen.
3. **Quest zuerst.** Ziel sind 72 Bilder pro Sekunde auf der Quest 3 im Browser. Richtwerte: höchstens etwa 150 000 Dreiecke im Blick, 100 Zeichenaufrufe, 2–3 dynamische Lichter mit Schatten, sonst vorberechnetes Licht (Lightmaps). Texturen als KTX2, Modelle als glTF mit meshopt. Gemessen wird in jeder Etappe (Werkzeug aus T0).
4. **Eine Welt für alle Geräte.** Dieselbe App (`apps/xr`) für Brille, Rechner und Handy; dieselbe Taverne, dieselben Avatare, derselbe Datenkanal. Kein Gerät ist Gast zweiter Klasse: was in der Brille geht (laufen, sitzen, reden, Gesten, spielen), geht mit Maus und Tastatur, mit Fingern und mit dem Gamepad auch – nur auf anderem Weg.
5. **Komfort und Barrierefreiheit.** Teleport und Drehen in Schritten als Standard, stufenloses Gehen zuschaltbar; Sitzen per Knopf; Antippen bleibt überall gleichwertig zum Greifen; alles auch im Browser ohne Brille bedienbar.
6. **Nichts Verdecktes im Datenkanal.** Wie bei #385: Karten nur als Rückseite, keine Werte, Pakete klein.
7. **Kinder und Schulklassen.** In der offenen Taverne gelten strengere Standards als im privaten Raum (T8): Sprache nur nach Freigabe, Melden, Abstand halten („Schutzblase“), keine freien Texte.
8. **Klänge wählt Cornelius aus.** Vorschläge kommen aus dem Klang-Repo bzw. `~/code/PepperMINT/docs/sound_effects_index.md` (z. B. `campfire_crackling`, `torch_ignite`, `footsteps_dungeon`, `click_wooden`, `chest_open`, `coin_multiple`); eingebaut wird nur, was er auswählt. `tavern_ambience` („clinking mugs“) passt wegen der Stilbibel (kein Alkohol) eher nicht oder nur neu erzeugt ohne Krüge.

## Plattformen (Nachtrag 28.11.2026)

> Plane in dein Konzept ein, dass auch Spieler ohne VR-Brille in dieser Welt herumlaufen können sollen. Es soll plattformübergreifend funktionieren: Web, Mobile, VR. (Cornelius, 28.11.2026)

Heute zeigt die VR-App ohne Brille nur einen festen Blick auf den Tisch, und Handy- und Web-Spieler der Web-App erscheinen als Schild am Stuhl. Künftig gilt:

| | VR (Quest) | Web (Rechner) | Handy/Tablet |
| --- | --- | --- | --- |
| **Ansicht** | Ich-Sicht in der Brille | Ich-Sicht (wahlweise Schulterblick) im Browserfenster | Ich-Sicht im Quer- und Hochformat, Vollbild |
| **Laufen** | echtes Gehen, Stick (Teleport/stufenlos) | WASD/Pfeiltasten, Maus zum Umsehen (Pointer Lock), Klick-Teleport | virtueller Stick links, Wischen rechts zum Umsehen, Tippen auf den Boden = Hingehen |
| **Gamepad** | – | Steuerkreuz/Sticks wie in der Konsolen-Oberfläche (Steam Deck, Fernseher) | ebenso |
| **Sitzen** | Zeigen + Abzug, in echt hinsetzen | Klick auf einen Stuhl | Tippen auf einen Stuhl |
| **Hände und Gesten** | Controller/Handtracking | Gestenrad (Taste G): Winken, Zeigen, Daumen hoch, Klatschen; die Figur spielt die Geste | Gestenrad als Knopf |
| **Greifen und Spielen** | Greifen, Antippen, Physik | Klicken und Ziehen mit der Maus (Figur hängt an einer gedachten Hand vor der Kamera), Antippen | Antippen und Ziehen mit dem Finger |
| **Sprache** | Mikrofon der Brille | Mikrofon des Rechners | Mikrofon des Handys |
| **Avatar** | Körper per IK aus Kopf und Händen | Körper aus Lage und Blick; Hände folgen Gesten und Greifen (gerechnete Pose) | wie Web |

**Folgen für die Etappen:**
- **T2 (Bewegen)** baut die Steuerung für alle drei Plattformen (Tastatur/Maus, Touch-Stick, Gamepad, Brille) über eine gemeinsame Eingabeschicht (`locomotion.ts`: Absicht „vor, seitlich, drehen, springen zum Ziel“ → Bewegung mit Kollision), dazu eine Ich-Sicht-Kamera im Browser.
- **T3 (Sitzen)**: Hinsetzen per Klick/Tippen; am Spieltisch auf jeder Plattform gleich.
- **T4 (Avatare)**: Jeder Teilnehmer, auch im Browser und am Handy, hat einen Avatar; ohne Brille rechnet der Client Kopf- und Handposen aus Lage, Blick und Gesten und sendet sie über **denselben Datenkanal** wie die Brille. Damit sehen sich alle gegenseitig.
- **T5 (Gesten)**: Gestenrad für Web und Handy, das dieselben Gesten auslöst wie die Hände in der Brille.
- **T6 (Sprechen)**: Sprachchat im Browser und am Handy gibt es schon (#352); er bekommt dieselbe Abstandsdämpfung.
- **T7 (Physik)**: Greifen mit Maus und Finger über eine „Hand vor der Kamera“; Umwerfen durch Anstoßen beim Ziehen.
- **T9 (Offene Taverne)**: Alle Plattformen kommen in dieselbe Taverne. Die Web-App bekommt einen Eingang „🏰 Taverne betreten“, der die Taverne öffnet (gleiche Adresse wie die VR-App).
- **Leistung:** Neben der Quest gilt ein Richtwert fürs Handy (Mittelklasse, 60 Bilder/s): Auflösung anpassen (`dpr` nach Messung), Schatten und Nebel sparsam, Texturen in 512 px auf schwachen Geräten. Messung mit `leistung.mjs` in Handy-Größe kommt in T2 dazu.
- **Wer nur spielen will**, kann weiter ohne Taverne spielen: die Web-App bleibt, wie sie ist; die Taverne ist ein Angebot.

## Technik

| Baustein | Wahl | Warum |
| --- | --- | --- |
| Physik | **Rapier** über `@react-three/rapier` (MIT) mit `@dimforge/rapier3d-compat` (Apache-2.0, WASM im Bundle, kein Installationsskript) | Schnell genug für die Quest, deterministisch, passt zu React Three Fiber, hat einen Character Controller für Laufen und Kollision. Nur nachladen, wenn die Brille die Taverne betritt. |
| Modelle | glTF/GLB, komprimiert mit `gltf-transform` (meshopt, KTX2) in einem Skript unter `scripts/xr/` | Eine Leitung für alle CC0-Dateien; Originale (falls groß) ins private Grafik-Repo, ins öffentliche nur die fertigen Dateien. |
| Licht | Lightmaps (vorberechnet, z. B. mit Blender im Hintergrund oder three's Progressive Lightmapper beim Bauen) + wenige flackernde Punktlichter (Kamin, Kerzen) + Umgebungslicht (HDRI, CC0) | Gemütlich und trotzdem schnell. |
| Feuer | Eigener Shader (Rauschen, Flammenzungen, Glut) + Funken als Partikel + flackerndes Licht + Knistern als räumlicher Klang | Kein Video, keine großen Dateien. |
| Avatar-Körper | Humanoides CC0-Modell mit Skelett (z. B. Quaternius), Oberkörper und Arme per IK aus Kopf und Händen, Beine prozedural (Schritte beim Gehen, Sitzpose) | Übliche Lösung in VRChat-ähnlichen Apps; die Daten im Kanal bleiben Kopf + Hände + Wurzel. |
| Netz | Bestehendes `RtcMesh` für Bewegung und Sprache zwischen Brillen in der Nähe; Server nur für Treffen, Tische und Rückfall | Keine Last für den Spieleserver; in der offenen Taverne nur Verbindungen zu Nachbarn (Interessensbereich). |

## Etappen

Reihenfolge: T0 → T1 → T2 → T3 → T4 → T5 → T6 → T7; T8 (Recherche) kann jederzeit parallel laufen, T9 braucht T8; T10 zuletzt.

### T0 (#907) – Fundament: Welt statt Tisch, Physik, Modell-Leitung, Leistungsmessung

- Szene vom Tischsystem lösen: Taverne mit eigenem Koordinatensystem, Tische als Objekte mit eigener Lage (`table-frame.ts` gilt dann je Tisch). Der heutige Ablauf (ein Raum, ein Tisch) läuft unverändert weiter.
- Rapier einbinden (nachgeladen), erste Kollisionswelt: Boden, Wände, Tisch.
- Modell-Leitung `scripts/xr/modell-uebernehmen.mjs` (Quelle, Lizenz CC0 prüfen, komprimieren, Eintrag in `THIRD_PARTY.md`, Größe prüfen) und Test, der jede Modelldatei mit Quelle und Lizenz verlangt.
- Leistungsanzeige (Bilder/s, Dreiecke, Zeichenaufrufe) zuschaltbar, Messung im Quest-Nachbau; Richtwerte als Test.
- **Fertig, wenn:** Szene läuft wie bisher, Physik-Welt lädt nur in VR, ein CC0-Probemodell kommt über die Leitung herein, Messwerte stehen in der Doku.
- **Stand (28.11.2026):** umgesetzt, Einzelheiten und Messwerte in [`docs/vr.md`](../vr.md) („Welt, Physik, Modelle und Leistung“). Abweichungen: Richtwerte gelten **je Auge** (three zählt in VR beide Augen zusammen); Texturen werden noch nicht nach KTX2 umgewandelt (braucht `toktx` bzw. `sharp` mit Installationsskript – Entscheidung mit T1); Lichter-Richtwert 4 statt „2–3 mit Schatten“, weil die vier vorhandenen Punktlichter keine Schatten werfen. Nebenbei behoben: der Quest-Nachbau ließ sich im Dev-Betrieb nicht mehr betreten (zwei three-Fassungen). Für T1 wichtig: Schon heute kommt gut die Hälfte der Zeichenaufrufe vom Fenster und den Leisten; neue Möbel nur zusammengefasst (wie `SideFurniture`) oder über die Modell-Leitung.

### T1 (#908) – Die Taverne: Raum, Möbel, Licht, Feuer, Klang

- Gemütlicher Schankraum (ohne Alkohol, Stilbibel): Holzbalken, Steinwände, Dielen, Fenster mit Nachthimmel, großer Kamin mit Feuer, Kerzen und Laternen, Regale mit Spielen, mehrere runde und eckige Tische, Bänke, Stühle, Hocker, Sessel am Kamin.
- Licht: Lightmaps, flackerndes Kamin- und Kerzenlicht, warme Farbgebung, Tonemapping; Mixed Reality behält wie heute nur Tisch und Spielsachen.
- Feuer mit Shader, Funken und Knistern (Klang nach Cornelius' Wahl), leise Raumkulisse und die vorhandene Musik.
- **Fertig, wenn:** Taverne in VR und im Browser sichtbar, 72 Bilder/s im Messlauf, Bildschirmfotos im PR, alle Modelle mit Quelle.
- **Stand (28.11.2026):** umgesetzt, Einzelheiten in [`docs/vr.md`](../vr.md) („Die Taverne“). Entscheidungen Cornelius: 13 Modelle und 5 Texturen von Poly Haven geladen (33 MB roh, 6 MB im Repo); Klänge `campfire_crackling`, `fire_roaring`, `rain_gentle`, `clock_wind`; Licht mit **Blender-Lightmaps** (gebacken am 28.11.2026, `node scripts/xr/licht-backen.mjs`). Offen: längere Fassungen der Raumklänge (die vorhandenen sind 1–2 s lang); die Möbel selbst haben noch kein gebackenes Licht (nur Echtzeit und Schattenflecken).

### T2 (#909) – Bewegen: Laufen, Teleport, Drehen, Kollision

- Echtes Herumgehen im Raum (Roomscale) und Bewegung per Stick: Teleport (Standard), stufenlos (zuschaltbar), Drehen in 30°-Schritten oder stufenlos; Komfort-Vignette.
- Character Controller von Rapier: keine Wände durchlaufen, Stufen, Bänke als Hindernis; Durchgehen-Schutz, wenn man den Kopf in eine Wand steckt (Abblenden).
- Im Browser: WASD/Maus wie in einem Spiel, Klick-Teleport.
- **Fertig, wenn:** man in Brille und Browser durch die Taverne gehen kann, Einstellungen gemerkt werden, Tests für die Bewegungsrechnung.
- **Stand (28.11.2026):** umgesetzt für Brille, Rechner, Handy und Gamepad; Einzelheiten in [`docs/vr.md`](../vr.md) („Bewegen auf allen Plattformen“). Abweichung: Kollision als eigene Grundriss-Rechnung statt Rapiers Character Controller (läuft so auch auf Handys ohne Physik-WASM); Umsehen am Rechner mit gehaltener rechter Maustaste statt Pointer Lock (linke Maustaste bleibt fürs Spielen). Offen: Leistungsmessung in Handy-Größe; Prüfung in der Brille.

### T3 (#910) – Sitzen und Plätze

- Jeder Stuhl, jede Bank und jeder Sessel hat Sitzpunkte. Zeigen + Abzug (oder Hinsetzen in echt, wenn man nah ist) setzt die Sicht auf den Sitz und gleicht die Augenhöhe an; Aufstehen per Knopf oder Stick.
- Am Spieltisch heißt Hinsetzen: Platz in der Partie nehmen (bzw. Zuschauerplatz, wenn kein Platz frei ist). Aufstehen verlässt den Platz nur nach Rückfrage, solange die Partie läuft.
- Das heutige Ausrichten am Tisch (#365) und Tischhöhe (#349) gehen im Sitzen auf.
- **Fertig, wenn:** Sitzen/Aufstehen in Brille und Browser, Platzwahl durch Hinsetzen, bestehende Partien unverändert spielbar.
- **Stand (28.11.2026):** umgesetzt, Einzelheiten in [`docs/vr.md`](../vr.md) („Sitzen und Plätze“). Abweichungen: Aufstehen gibt den Platz in einer Partie **nicht** ab (keine Rückfrage nötig, man kann zurückkommen); Hinsetzen „in echt“ in der Brille nicht gebaut.

### T4 (#911) – Avatare mit Körper

- Humanoide Figuren (CC0, mit Skelett) im Taverne-Stil; Auswahl aus mehreren Körpern, Farben und Hüten; das Avatar-Emoji bleibt als Abzeichen/Brustschild.
- IK: Kopf und Hände kommen aus dem Kanal, Oberkörper, Arme und Ellbogen werden gerechnet; Beine laufen beim Gehen prozedural, im Sitzen Sitzpose.
- Datenkanal erweitert um Wurzel (Position, Blickrichtung), Sitzplatz und Bewegungsart – neue Felder, keine brechende Änderung (`presence.ts`).
- Eigener Körper sichtbar beim Herunterschauen (abschaltbar), Spiegel an der Wand zum Ansehen.
- **Fertig, wenn:** andere Brillen erscheinen mit Körper, gehen und sitzen sichtbar; Paketgröße weiter unter 400 Byte; Tests für IK-Rechnung und Kodierung.
- **Stand (28.11.2026):** umgesetzt mit Kenney „Mini Characters“ (Wahl Cornelius, 3,8 MB geladen), für Brille, Rechner und Handy; Einzelheiten in [`docs/vr.md`](../vr.md) („Avatare mit Körper“). Abweichungen: Arme zeigen zu den Händen (Ein-Knochen-Arme der Figuren, keine Ellbogen); Figuren mit fester Größe statt auf Augenhöhe gestreckt; eigener Körper und Spiegel nicht gebaut. Nebenbei behoben: Endlosschleife beim Verbindungsaufbau in `RtcMesh`.

### T5 (#912) – Hände und Gesten

- Hände mit fünf Fingern auch mit Controllern (Fingerstellung aus Tasten: Abzug, Griff, Daumen auf Stick/Taste) – so wie in VRChat zeigen, Faust, Daumen hoch, Peace.
- Handtracking: volle Fingerdaten (vorhandene Beugewerte, ggf. feiner).
- Gesten der anderen sichtbar; bestehende Gesten-Reaktionen (#386) bleiben.
- **Fertig, wenn:** Handgesten mit Controller und Hand sichtbar bei den anderen, Test der Tasten→Finger-Rechnung.
- **Stand (28.11.2026):** umgesetzt, Einzelheiten in [`docs/vr.md`](../vr.md) („Hände und Gesten“). Peace-Zeichen gibt es mit Controllern nicht (die Tasten unterscheiden Mittel- und Ringfinger nicht); die Figuren haben keine Finger, die Fingerstellung sieht man an den kleinen Händen.

### T6 (#913) – Sprechen im Raum

- Sprachchat mit Abstand: Stimmen werden mit der Entfernung leiser, am gleichen Tisch klar; „Tischgespräch“ (nur der eigene Tisch) zuschaltbar.
- Mund bewegt sich mit der Lautstärke, Sprech-Anzeige über dem Kopf.
- Bestehende Regeln bleiben: Sprache nur nach Freigabe, Melden, Stummschalten (#352).
- **Fertig, wenn:** Abstandsdämpfung und Tischgespräch funktionieren, getestet mit zwei Brillen im Nachbau.
- **Stand (28.11.2026):** umgesetzt, Einzelheiten in [`docs/vr.md`](../vr.md) („Sprechen im Raum“). Statt Mundbewegung ein leichtes Kopfnicken (Figuren ohne Mund). Im Testbrowser nur die Tonverbindung geprüft; Klang und Pegel mit zwei Geräten prüfen.

### T7 (#914) – Physik der Spielsachen und Aufräumen

- Figuren, Steine, Würfel und Karten werden starre Körper: mit der Hand nah greifen (ohne Strahl), anstoßen, umwerfen, werfen. Strahl und Antippen gehen weiter.
- Ein Zug entsteht nur beim Ablegen über einem erlaubten Ziel (Baustein `grab.tsx`); sonst fällt die Figur physikalisch.
- **Aufräumen:** Nach dem nächsten Zug oder nach etwa 3 Sekunden Ruhe gleitet alles, was nicht auf seinem Platz steht, sanft zurück; Knopf „🧹 Aufräumen“ im Fenster und am Handgelenk; Schalter „automatisch aufräumen“.
- Haptik und Klang beim Aufprall (Holz, Stein, Karte – Klänge nach Cornelius' Wahl).
- Gilt für alle Spiele mit 3D-Figuren; Karten im Fächer bleiben am Fächer, bis sie gegriffen werden.
- **Fertig, wenn:** Umwerfen und Aufräumen in Schach, Mühle, Vier in einer Reihe, Würfelblock und einem Kartenspiel geprüft; Spielstand nachweislich unberührt (Test); Messwerte auf der Quest im Rahmen.
- **Stand (28.11.2026):** umgesetzt, Einzelheiten in [`docs/vr.md`](../vr.md) („Physik der Spielsachen und Aufräumen“). Umgeworfen wird eine Kopie, das Original bleibt – der Spielstand ist damit bauartbedingt unberührt. Abweichungen: Karten nicht umwerfbar; nahes Greifen mit der Hand ohne Strahl nicht gebaut; dafür „👊 Auf den Tisch hauen“ für Rechner und Handy.

### T8 (#915) – Recherche: offene Taverne – Moderation, Jugendschutz, Datenschutz

- Fragen: Wer darf hinein (alle, nur mit Spielerpass, nur Klassen)? Altersfreigabe und Schulklassen (Klassen nur unter sich?). Sprache mit Fremden ja/nein? Melden, Sperren, Schutzblase, Stummschalten, Betreiber-Werkzeuge (`OPERATOR_KEY`). Datenschutz für Bewegung und Stimme (nichts gespeichert). Wie viele Personen je Taverne, was passiert bei vollem Haus (Kopien „Taverne 1, 2 …“)?
- Ergebnis: Bericht in diesem Plan und Entscheidungen für T9; gebaut wird erst nach Cornelius' Zustimmung.

#### Bericht (28.11.2026)

*Keine Rechtsberatung. Vor einem Einsatz in der Schule mit dem schulischen Datenschutz abstimmen (wie `docs/KONZEPT.md` schon festhält).*

**Was es schon gibt (Grundlage):** kein freier Chat, nur Emoji-Reaktionen und vorgefertigte Schnellnachrichten; Spitznamen-Filter; Raumleitung kann entfernen; Sprachchat nur in privaten Räumen, nach Freigabe durch die Raumleitung, mit Melden (gemeldete Person ist für alle stumm, bis die Raumleitung freigibt) und persönlichem Stummschalten (#352); öffentliche Räume auf der Startseite ohne Sprache; Klassen mit Lehrkraft-Rolle (#150 ff.); Betreiber-Schlüssel (`OPERATOR_KEY`, `docs/betreiber.md`); nichts wird gespeichert außer dem Raum selbst.

**Neu in einer offenen Taverne:** Fremde begegnen sich **mit Körper, Stimme und Nähe**. Daraus folgen vier Risiken, die es in heutigen öffentlichen Räumen nicht gibt:

1. **Stimme mit Fremden** – das größte Risiko für Kinder (Ansprache, Belästigung, Kontaktanbahnung). Die heutige Regel „Sprache nur in privaten Räumen“ hat genau diesen Grund.
2. **Nähe und Gesten** – ein Avatar kann einem anderen zu nahe kommen, ihn umstellen oder mit den Händen unangemessen gestikulieren. In VR wirkt das deutlich stärker als auf dem Bildschirm.
3. **IP-Adressen** – Posen und Stimmen laufen heute direkt zwischen den Geräten (WebRTC). Dabei sehen die Geräte gegenseitig ihre IP-Adressen; unter Freunden harmlos, unter Fremden ein Datenschutz-Problem. Abhilfe: in der offenen Taverne nur über den Umweg-Server (TURN, Cloudflare; `iceTransportPolicy: 'relay'`), dann sieht jedes Gerät nur den Server. Die ersten 1 000 GB im Monat sind frei; Secrets `TURN_KEY_ID`/`TURN_KEY_API_TOKEN` wie in `docs/vr.md` beschrieben.
4. **Namen** – frei gewählte Namen verraten oft echte Vornamen; in einer offenen Taverne sehen sie Fremde.

**Rahmen (Stand meines Wissens):** Das Jugendschutzgesetz verlangt von großen Diensten mit Kommunikation (§ 24a JuSchG, gilt ab etwa einer Million Nutzern in Deutschland) kindgerechte Voreinstellungen, Melde- und Abhilfeverfahren und Hilfe- und Beschwerdewege; der Digital Services Act verlangt von Plattformen, die Minderjährige nutzen, ein hohes Maß an Privatsphäre und Sicherheit (Art. 28 DSA; kleine Anbieter sind von vielen Pflichten ausgenommen). Für Brett & Blatt sind beide **nicht zwingend, aber der richtige Maßstab**. Die DSGVO verlangt bei Einwilligungen von Kindern unter 16 die Eltern (Art. 8 DSGVO mit deutschem Schwellenalter) – deshalb besser **nichts speichern, keine Konten erzwingen, keine Profile von Fremden zeigen**. Lagen, Gesten und Stimmen werden nur durchgereicht, nie gespeichert.

**Empfehlungen:**

| Thema | Empfehlung |
| --- | --- |
| Zugang | **Zwei Arten von Taverne:** die **öffentliche Taverne** (alle, ohne Konto) und **geschlossene Tavernen** – Freundesrunde per Raumcode (wie heute) und **Klassen-Taverne** nur für Mitglieder einer Klasse, Lehrkraft als Wirt. Kinder- und Schulgebrauch läuft über die geschlossenen. |
| Alle wie Kinder behandeln | Keine Altersabfrage (wäre ohnehin nicht prüfbar); die öffentliche Taverne ist **für alle kindgerecht voreingestellt**. |
| Sprache | **Keine Sprache in der öffentlichen Taverne.** Sprache nur in geschlossenen Tavernen (Freunde, Klasse), wie heute nach Freigabe. Verständigung in der öffentlichen Taverne über Gesten, Reaktionen und Schnellnachrichten. |
| Verbindungen | In der öffentlichen Taverne **nur über den Umweg-Server** (TURN); ohne TURN-Secrets keine öffentliche Taverne (dann nur Server-Rückfall mit seltenen Kopf-Posen). |
| Namen | In der öffentlichen Taverne **Fantasienamen** aus Tier und Zahl („Fuchs 17“), passend zur gewählten Figur; eigene Namen nur in geschlossenen Tavernen. |
| Schutzblase | **Immer an:** Fremde Avatare, die näher als 60 cm kommen, werden für einen selbst durchsichtig und können nicht weiter heran (Kollision); Hände Fremder sind in der Blase unsichtbar. |
| Selbstschutz | Je Person „🙈 ausblenden“ (Figur, Gesten, Reaktionen für mich weg) und „⚠ melden“; ein Knopf **„🏠 Zurück an meinen Tisch“**. |
| Melden und Folgen | Wer von **zwei verschiedenen** Personen gemeldet wird, ist für 10 Minuten für alle ausgeblendet (unsichtbar, keine Reaktionen); wiederholt → ausgeschlossen bis zum nächsten Tag (an Gerätekennung gebunden, ohne Konto nicht perfekt – deshalb zusätzlich die Schutzblase). Meldungen mit Zeitpunkt an den Betreiber (nur Anzahl und Kennung, kein Inhalt). |
| Klassen-Taverne | Nur Klassenmitglieder; Lehrkraft sieht alle, kann **alle stumm schalten**, „🔔 Ruhe bitte“ (alle Reaktionen kurz aus), Mitglieder an Tische setzen und die Taverne schließen. |
| Größe | Höchstens **16 Personen** je öffentlicher Taverne; ist sie voll, öffnet „Taverne 2“ usw. Klassen-Taverne so groß wie die Klasse (bis 40). |
| Daten | Nichts speichern: Lagen, Gesten und Stimmen werden nur durchgereicht; die Taverne (Durable Object) hält nur, wer gerade da ist, und vergisst es beim Gehen. Datenschutzerklärung um „Taverne“ ergänzen. |
| Tische | Jeder Tisch ist ein normaler Raum mit Raumcode; am Tisch der öffentlichen Taverne gelten die Regeln öffentlicher Räume (keine Sprache). |

**Entscheidungen (Cornelius, 28.11.2026):** **öffentliche Taverne für alle und geschlossene Tavernen** (Freundesrunde, Klasse); **keine Sprache mit Fremden** (nur in geschlossenen Tavernen); **Fantasienamen** in der öffentlichen Taverne; **Posen mit Fremden nur über TURN** – ohne hinterlegte TURN-Secrets keine öffentliche Taverne. Alle übrigen Empfehlungen der Tabelle gelten als Vorgabe für T9.

### T9 (#916) – Offene Taverne: viele Tische, ein Haus

- Server: eine Taverne als eigenes Durable Object (Treffpunkt, Präsenz, Tische), jeder Tisch ist ein Raum mit Raumcode wie heute; Kopien bei vollem Haus.
- Am Tisch Platz nehmen = dem Raum beitreten; freie Tische zeigen Spielauswahl, belegte die laufende Partie; Zuschauen möglich.
- WebRTC nur mit Personen in der Nähe (Interessensbereich), Rückfall über den Server.
- Private Räume bleiben: Ein Raumcode kann weiterhin eine eigene, geschlossene Taverne öffnen.
- Protokoll: neue Nachrichten für Taverne und Tische, `protocol.ts` und Schema neu erzeugen; Text-Client und Web-App bleiben unberührt.
- **Fertig, wenn:** Rauchtest mit mehreren Brillen und Tischen, Regeln aus T8 umgesetzt.

Aufgeteilt in **T9a** (öffentliche Taverne betreten, Schutzregeln) und **T9b** (Tische als eigene Räume, Klassen-Taverne, Eingang in der Web-App).

#### T9a – umgesetzt (28.11.2026)

- **Server:** `packages/online/src/tavern.ts` (`TAVERN_CODES` = vier gleiche Emojis für Taverne 1–9, `TAVERN_CAPACITY` 16, `tavernName`, `TavernReports`). `Room.makeTavern()` macht einen öffentlichen Raum zur Taverne. Sie ist im Snapshot gespeichert und hat Fantasienamen, keine Leitungsrechte und `reportMember`. Nach zwei Meldenden gilt `hiddenUntil` für zehn Minuten, und Reaktionen der Person werden nicht verteilt. `POST /taverne` in `apps/server/src/index.ts` öffnet die erste Taverne mit Platz (`GameRoom.openTavern`). Ohne TURN-Secrets antwortet er mit 503 `noTurn`; nur lokal schaltet `--var TAVERN_WITHOUT_TURN:1` das ab (im Dev-Skript gesetzt). Zufällige Raumcodes meiden die Taverne-Codes.
- **VR-App:** Knopf „🏰 Öffentliche Taverne betreten“ (`openTavern` in `apps/xr/src/net.ts`). In der Taverne verbindet `RtcMesh.setRelayOnly` nur über TURN, und `RtcMesh.setBlocked` baut zu Ausgeblendeten keine Verbindung auf. Die Leiste hat die Liste „Gäste“ mit „🙈 ausblenden“ (nur für mich) und „⚠ melden“. Dazu kommt die Schutzblase: Fremde Avatare näher als 60 cm verschwinden (`apps/xr/src/tavern-guard.ts`, `Meet.tsx`).
- **Doku:** `docs/protokoll.md` (Abschnitt „Öffentliche Taverne“) und Datenschutztext (`LegalTexts.tsx`).
- **Tests:** `packages/online/test/tavern.test.ts`, `tests/xr-taverne.test.ts`, `tests/rtc-mesh.test.ts`.
- **Grenzen:** Andere Köpfe sind noch keine Hindernisse beim Laufen, die Schutzblase blendet nur aus. Der Haupttisch der Taverne ist der normale Spieltisch des Raums; eigene Tische kommen mit T9b. Mit echter Quest und echtem TURN ist das noch nicht geprüft.

#### T9b – umgesetzt (28.11.2026)

- **Taverne-Koordinaten:** Am Spieltisch sieht weiter jede Person ihren eigenen Platz vorn. Wer sich vom Tisch entfernt, steht für alle an derselben Stelle der Taverne. Die Drehung um die Tischmitte gilt bis 1,4 m voll und läuft bis 2,2 m weich aus (`tableWeight`, `blendedSeatAngle`, `worldToTableBlended` in `apps/xr/src/table-frame.ts`). Beim Senden gilt dasselbe für verkleinerte oder gedrehte Tische. Vorher erschien jemand am Kamin bei den anderen gedreht, also an einer falschen Stelle.
- **Klassen-Taverne:** Die Raumleitung eines privaten Raums hat den Knopf „📣 Alle an ihre Plätze“ (Nachricht `gather`, höchstens alle 5 s). Sprache erlauben und abschalten, Stummschalten nach Meldung und Entfernen gab es schon.
- **Eingang in der Web-App:** Die Kachel „🏰 Taverne betreten“ auf der Online-Seite führt zu `VR_APP#taverne` (`apps/web/src/lib/server.ts`). Die VR-App öffnet damit die öffentliche Taverne. Nebenbei sind Linkkacheln jetzt mittig wie Knopfkacheln (`konsole.css`).
- **Entscheidung: Nebentische mit eigenen Partien wandern in den Tisch-Baukasten (#963).** Die Spieltische der VR-App hängen heute an rund 30 Stellen fest am einen Spieltisch (`TABLE_CENTER`, `seatAngle`, eigener Platz vorn). Eine Partie am Kamintisch hieße, all das umzubauen. Genau das macht der Baukasten ohnehin: Er beschreibt Tische als Daten mit Lage und Plätzen. Dort bekommt jeder Tisch seinen eigenen Raum (zweite Verbindung je Tisch), und die Taverne bleibt der Treffpunkt. Bis dahin gibt es mehr Partien gleichzeitig über mehrere Tavernen (öffentlich 1–9, privat beliebig viele).
- **Tests:** `tests/xr-taverne.test.ts` (Koordinaten), `packages/online/test/tavern.test.ts` (`gather`).

### T10 (#917) – Freies Spielen und Feinschliff

- Spielsachen ohne Partie: Schachbrett, Würfel, Kartenstapel auf freien Tischen zum Herumspielen (reine Physik, kein Server).
- Kleinigkeiten, die den Ort lebendig machen: Bücherregal mit Spielanleitungen, Anschlagtafel mit laufenden Partien, Tür zur Web-App-Lobby.
- Doku (`docs/vr.md`) neu schreiben, Grenzen aktualisieren.

#### Umgesetzt (28.11.2026)

- **Spielsachen:**
  - Würfel, Spielkegel und Karten auf den Nebentischen (`apps/xr/src/toys.ts`, `scene/Toys.tsx`).
  - Still ohne Physik, Antippen wirft und lädt die Physik.
  - In der Brille Hand-Kugeln als Schieber; „Aufräumen“ legt zurück.
  - Je Gerät, kein Server.
- **Anschlagtafel** mit offenen Runden und **Regal** mit allen Anleitungen (`scene/Aushang.tsx`, `notices.ts`).
- **Doku:** `docs/vr.md` hat jetzt einen Überblick T0–T10 und neue Grenzen.
- **Messung:** 76 Zeichenaufrufe und 94 600 Dreiecke je Auge im Quest-Nachbau.
- **Tests:** `tests/xr-spielsachen.test.ts`.
- **Nicht gebaut:** „Tür zur Web-App-Lobby“. Die Anschlagtafel führt schon in offene Runden, und die Web-App hat die Kachel „Taverne betreten“ (T9b).
- **Aufgefallen:** Die Platten der Nebentische wirken im Quest-Nachbau (Software-Grafik) sehr dunkel. Das war schon vor T10 so; auf der Quest ansehen.

## Offene Punkte

- **Fortsetzung für die Spiele selbst:** [`spiele-3d-und-vr.md`](spiele-3d-und-vr.md) (Vorhaben #963) – Tisch-Baukasten für 2D, 3D und VR, Bewertung aller Spiele, Drachenspiel und Narrenhof.

- Blender ist auf beiden Rechnern noch zu prüfen (für Lightmaps); sonst Lightmaps mit three beim Bauen.
- Welche CC0-Avatare (Quaternius „Ultimate Modular Characters“, Kenney „Blocky Characters“ o. ä.) – Entscheidung in T4 mit Bildern zur Auswahl.
- Klangauswahl für Feuer, Schritte, Aufprall und Raumkulisse (Cornelius).
- Prüfung auf echter Quest 3 bei jeder Etappe (Cornelius).
