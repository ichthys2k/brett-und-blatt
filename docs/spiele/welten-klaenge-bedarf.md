# Welten: Klangbedarf für Klötzchenland (Bedarfsliste zu 3.H, #1849)

Stand: 19.12.2026 · gehört zu [`welten-ausbau.md`](welten-ausbau.md) Abschnitt 3.H. **Nur eine Liste:** Es wurden keine Klänge erzeugt, nichts im privaten Klang-Repo `brett-und-blatt-klaenge` geändert und keine MP3 ins öffentliche Repo gelegt. Neue Klänge entstehen erst nach Auswahl durch Cornelius (Ablauf `klaenge-alle-spiele.md`). Katalognamen mit Bindestrichen (`SoundName` in `packages/ui/src/audio/catalog.json`); Dateien im Klang-Repo mit Unterstrichen. Nie Saisonmusik; Klänge leise und kurz, nichts Schreckhaftes.

## Schon im Katalog (nicht neu erzeugen)

| Katalogname | Verwendung in den Welten |
|---|---|
| `stein-setzen` | Setzen eines Blocks (wird schon gespielt) |
| `stein-fallen` | Abbauen, Block bricht (wird schon gespielt) |
| `stein-heraus`, `stein-schlagen` | möglich für Abbauen bzw. Schlag beim Schürfen |
| `wasser` | Wasser allgemein; als Platschen nur, wenn es passt (zu prüfen) |

## Als Rohdatei schon im Klang-Repo, aber nicht im Katalog

Hier fehlt nur ein Katalogeintrag mit Zuordnung (Cornelius hört vorher mit `hoerprobe.mjs` und wählt aus); danach kein neuer Klang nötig. Die Eignung ist ungeprüft.

| Vorschlag Katalogname | Datei in `effekte/` | Zweck |
|---|---|---|
| `umgebung-voegel` | `birds_morning.mp3` | Vögel am Tag |
| `umgebung-grillen` | `crickets_night.mp3`, `cricket_chirp.mp3` | Grillen nachts |
| `umgebung-froesche` | `frogs_pond.mp3` | Frösche im Sumpf |
| `umgebung-wind-schnee` | `wind_howl.mp3` (nur leise), alternativ `desert_wind.mp3` für die Wüste | Wind im Schnee bzw. in der Wüste |
| `wetter-regen` | `rain_gentle.mp3` | Regen leise (Schleife) |
| `wasser-bach` | `water_stream.mp3` | Bach |
| `wasser-wasserfall` | `waterfall_loud.mp3` (zu laut, nur gedämpft) | Wasserfall |
| `wasser-platschen` | `water_splash.mp3` | Platschen |
| `kiste-auf` | `chest_open.mp3` (nicht `chest_rare.mp3`, das klingt nach Beute) | Kiste öffnen |
| `tuer-zu` | `door_slam.mp3` ist zu laut; Ersatz neu erzeugen | siehe unten |
| `tier-hahn` | `rooster_crow.mp3` | Hahn am Morgen |
| `tier-schaf`, `tier-kuh`, `tier-ente` | `sheep_baa.mp3`, `cow_moo.mp3`, `duck_quack.mp3` | Tierlaute |

Vorhandene Rohdateien, die für Kinder nicht in Frage kommen: `monster_growl`, `wolf_howl`, `bear_growl`, `bird_hawk`.

## Neu zu erzeugen (Bedarf, noch nichts erzeugt)

**Schritte** (kurz, leise, je 1 bis 2 Varianten): `schritt-gras`, `schritt-stein`, `schritt-holz`, `schritt-sand`, `schritt-schnee`.

**Abbauen je Materialgruppe:** `abbauen-stein`, `abbauen-holz`, `abbauen-erde` (der Bruch selbst kann `stein-fallen` bleiben; hier geht es um den Schlag).

**Setzen und Basteln:** `block-setzen` (weicher als `stein-setzen`, falls nötig), `basteln-fertig`.

**Türen und Behälter:** `tuer-auf`, `tuer-zu`, `kiste-zu` (zu `kiste-auf` siehe oben).

**Tiere:** `tier-ziege` (die übrigen siehe oben; Tierlaute für die Passtiere liegen teils im Klang-Repo unter `tiere/`, zu prüfen).

Gruppen für Cornelius' Auswahl: A Schritte, B Abbauen und Setzen, C Türen und Kisten, D Umgebung je Biom und Zeit (Vögel, Grillen, Frösche, Wind, Regen), E Wasser, F Tiere.

## Stand: Umgebungsklänge eingebaut hinter `?umgebung=1` (19.12.2026)

Die acht schon im Katalog stehenden Klänge `umgebung-grillen`, `umgebung-grillen-kurz`, `umgebung-froesche`, `umgebung-wind-wueste`, `wasser-bach`, `wasser-platschen`, `tier-kuh` und `tier-ente` spielt Klötzchenland jetzt leise ab, **nur mit Schalter** `?umgebung=1` bzw. gespeichert `1` unter `brett-und-blatt:umgebung` bzw. „Umgebungsklänge“ in den Welt-Einstellungen (Standard aus). Reine Logik in `packages/worlds/kloetzchenland/src/umgebungsklang.ts` (Test `test/umgebungsklang.test.ts`), Anbindung in `src/ui/WorldUmgebung.tsx`. Regeln: Grillen nachts in Wiese und Wald (alle 4 bis 10 s, gelegentlich kurz), Frösche im Sumpf (5 bis 12 s), Wind in der Wüste (8 bis 16 s, sehr leise), Bach innerhalb von 6 Blöcken zu Wasser (Wasserprüfung höchstens alle 400 ms), Platschen einmal beim Eintauchen, Kuh und Ente nur mit nahem Tier (8 Blöcke) alle 12 bis 25 s; Lautstärke höchstens 0,5, höchstens zwei Klänge zugleich, still bei Fenstern, Menü und unsichtbarem Reiter. Biome gibt es nur mit `?landschaften=1` (Version 2), sonst gilt Wiese. **Ungeprüft: Hören im Browser.** Noch offen: Vögel am Tag, Regen, Schritte u. a. (siehe oben), kein räumliches Panning.

## Stand: Schritte, Abbauen, Türen, Kisten und Ziege eingebaut (19.12.2026)

Cornelius hat aus den Kandidaten gewählt (Dateien liegen im privaten Klang-Repo unter `effekte/`, nicht im öffentlichen): `schritt-gras`, `schritt-stein`, `schritt-holz`, `schritt-sand`, `schritt-schnee`, `abbauen-stein`, `abbauen-erde`, `block-setzen`, `basteln-fertig`, `tuer-auf`, `tuer-zu`, `kiste-zu`, `tier-ziege` stehen im Katalog (`packages/ui/src/audio/catalog.json`, alle höchstens 1,5 s). `abbauen-holz` wurde nicht gewählt: bei Holz bleibt der bisherige Klang. Reine Logik in `packages/worlds/kloetzchenland/src/weltklaenge.ts` (Test `test/weltklaenge.test.ts`), Schritte in `src/ui/WorldSchritte.tsx`, Anbindung in `src/ui/WorldStage.tsx`:

- **Schritte:** Untergrund aus dem Block unter den Füßen (Gras, Laub, Moos, Erde und alles Übrige → Gras; Stein, Erz, Pflaster, Backstein, Marmor → Stein; Holz, Planken, Dunkelholz → Holz; Sand; Schnee). Takt nach zurückgelegter Strecke (alle 2,1 Blöcke, mindestens 220 ms Abstand), nie in der Luft, im Wasser, beim Stehen, Sitzen, Versetzen oder bei Menü und Fenster; Lautstärke etwa 0,2.
- **Abbauen:** der Schlag klingt als `abbauen-stein` (Stein, Erz …) bzw. `abbauen-erde` (Erde, Gras, Sand, Schnee); bei Holz und allem Übrigen bleibt `stein-setzen`; der Bruch bleibt `stein-fallen`.
- **Setzen:** Stein behält `stein-setzen`, alles Weiche (Holz, Erde, Gras, Sand, Schnee, Laub …) bekommt `block-setzen`.
- **Basteln, Türen, Kisten:** `basteln-fertig` beim Fertigstellen eines Rezepts, `tuer-auf`/`tuer-zu` beim Umschalten von Tür, Zauntor und Falltür (Schilder behalten ihren Klang), `kiste-zu` beim Schließen des Kistenfensters.
- **Ziege:** `tier-ziege` in den Umgebungsklängen wie Kuh und Ente (Ziege innerhalb von 8 Blöcken, alle 12 bis 25 s, höchstens zwei Klänge zugleich).
- **Schalter:** „Schritte und Weltklänge“ in den Welt-Einstellungen (Standard an; `?weltklaenge=0` bzw. gespeichert `0` unter `brett-und-blatt:weltklaenge`). Aus: keine Schritte, die neuen Klänge fallen auf den früheren `stein-setzen` zurück (Filter `weltKlangFilter`). Der Schalter „Umgebungsklänge“ steuert weiter nur Grillen, Frösche, Wind, Bach, Platschen und Tiere.

**Ungeprüft: Hören im Browser** (Lautstärke der Schritte, Takt beim Rennen).

## Stand: Vögel, Regen, Hahn und Kiste-auf eingebaut (19.12.2026)

Die vier schon vorhandenen Rohdateien stehen jetzt im Katalog (`packages/ui/src/audio/catalog.json`): `umgebung-voegel` (`birds_morning.mp3`), `wetter-regen` (`rain_gentle.mp3`), `tier-hahn` (`rooster_crow.mp3`), `kiste-auf` (`chest_open.mp3`, nicht `chest_rare`); die MP3s liegen nur im privaten Klang-Repo. `chest_open.mp3` dauert 16 s, der Katalog schneidet bei 1,2 s (`end`), die übrigen drei bei 1,04 s. Alles in `umgebungsklang.ts` (Test `umgebungsklang.test.ts`) und `ui/WorldUmgebung.tsx`:

- **Vögel:** tagsüber in Wiese und Wald, alle 6 bis 14 s, Lautstärke 0,3; nachts übernehmen die Grillen; bei Regen schweigen sie.
- **Regen:** folgt `wetterZustand` (nur Art Regen, kein Schnee, Stärke ab 0,15); ein leiser Klang alle 3 bis 5 s, Lautstärke 0,1 bis 0,35 nach Stärke; ohne Regen still. Kein echter Schleifenklang, sondern wie die übrigen Einzelaufrufe.
- **Hahn:** wie Kuh und Ente bei einem Hahn im Umkreis von 8 Blöcken (alle 12 bis 25 s); dazu morgens (Tageszeit 0,22 bis 0,4, nur mit Tag und Nacht) gelegentlich alle 40 bis 90 s in Wiese und Wald, nicht bei Regen, Lautstärke 0,25.
- **Kiste auf:** beim Öffnen des Kistenfensters (`WorldStage.tsx`, Gegenstück zu `kiste-zu`); gehört zum Schalter „Schritte und Weltklänge“ (aus: kein Klang).
- Vögel, Regen und Hahn gehören zum Schalter „Umgebungsklänge“; es gelten dieselben Regeln (höchstens zwei Klänge zugleich, Lautstärke höchstens 0,5, still bei Fenstern, Menü und unsichtbarem Reiter).

**Ungeprüft: Hören im Browser.** Noch ohne Klang: Wind im Schnee, Wasserfall, kein räumliches Panning.

Angeln (`angeln-wurf`, `angeln-biss`, `angeln-fang`) und Parcours (`parcours-start`, `parcours-stups`, `parcours-ziel`) haben seit 19.12.2026 Klänge nach Auswahl von Cornelius (hinter dem Schalter „Schritte und Weltklänge“); ungehört im Browser.

## Stand: Kenney-Klänge (20.12.2026)

20 Klänge von Kenney (CC0, MP3 im privaten Klang-Repo unter `effekte/kenney_*.mp3`, Katalogschlüssel `kenney-…`) sind verdrahtet; Einzelheiten und Dateipfade in `docs/chronik/2026-12-20-kenney-klaenge.md`. Das HUD meldet über die Senke `packages/hud/src/light/sound.ts` Beutel auf/zu, Leistenwechsel, Ablegen, „geht nicht“, Menü auf und Menü-Fokus, die Ergebniskarte und die Laufleiste die Jingles für Ziel, Bestzeit und Stern. Die 3D-Tische ordnen Aufprälle nach Art zu (Holz, Stein, Chip, Würfel); Gipfelhüpfer spielt `kenney-landen`, Klötzchenland `kenney-abbauen-holz`. Bewusst offen: `kenney-karten-mischen` (keine Mischstelle im 3D-Tisch), Metall und Weiches (zugeordnet, aber noch ohne Figuren dieses Materials), VR-App unvertont. Alles ungehört im Browser.

## Technik (Vorschlag, nicht gebaut)

- Abspielen über `SoundPlayer` (`apps/web/src/lib/sound.ts`); räumlich über einen Web-Audio-`PannerNode` (zu prüfen, ob `sound.ts` das hergibt), höchstens 8 gleichzeitige Quellen.
- Umgebungsklang als Schleife mit Überblendung; Wetterklang folgt `wetterZustand` (Stärke steuert die Lautstärke), Biomklang folgt `biomeAt`, Tageszeit steuert Vögel (Tag) und Grillen (Nacht).
- Alles leise, abschaltbar im Reiter `#/ton` und über die Welt-Einstellungen; bei Gewitter oder Blitz gibt es nichts zu vertonen (es gibt keins).

## Offener Punkt

Jahreszeiten (Winter-Tönung des Grases, Herbstlaub) sind in dieser Etappe nicht umgesetzt (siehe 3.H).
