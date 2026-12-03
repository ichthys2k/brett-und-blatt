# Klostergarten – Konzept

Stand: 3.12.2026, Issue #1015. **Konzept von Cornelius freigegeben (3.12.2026); Bau K1–K5.**
Verwandt: [`brezelbach-hof.md`](brezelbach-hof.md) (der Hof, „Weg A“), [`brezelbach-cookie-vergleich.md`](brezelbach-cookie-vergleich.md) (Nr. 13), [`lernen-hub.md`](lernen-hub.md), [`CONTRIBUTING.md`](../../CONTRIBUTING.md).

## 0. Entscheidungen (Cornelius, 3.12.2026)

| Frage | Entscheidung |
|---|---|
| Spielidee | **Legespiel mit Beeten:** Beete auf einem Raster anlegen, Nachbarschaft zählt, Kreuzungen entstehen aus passenden Nachbarn |
| Umfang | **1–4 Plätze**, 10–20 Minuten; allein gegen Bots, Hot-Seat, online |
| Hof | **Gemeinsames Pflanzen-Album** – keine Gabe, die Obergrenze des Hofs bleibt unberührt |
| Lernanteil | **Pflanzen kennenlernen, Kreuzung und Vererbung, Jahreszeiten** |
| Bilder | **Die 18 Hof-Bilder wiederverwenden**, dazu ein gemalter Spielplan und Beet-Plättchen |

## 1. Idee in einem Satz

Jeder bekommt ein leeres Gartenstück im Kloster und legt im Lauf eines Gartenjahres (Frühling, Sommer, Herbst) Beet-Plättchen hinein. Wer **zur richtigen Jahreszeit sät**, **gute Nachbarn** pflanzt und **Kreuzungen** zieht, hat am Ende die reichste Ernte.

Das Thema passt zum Lernen: Gregor Mendel hat seine Kreuzungsversuche im Garten eines Klosters gemacht. Im Spiel wird er nicht gezeigt (keine echten Personen im Bild), aber in einem Hinweistext genannt.

## 2. Spielmaterial (alles reines JSON im Spielstand)

- **Garten je Platz:** 5 × 5 Felder, anfangs leer. Das mittlere Feld ist der **Brunnen**: Er ist fest belegt und gilt als guter Nachbar für alle (er gießt).
- **Beet-Plättchen:** die fünf Grundpflanzen des Hofs (`packages/hof/src/plants.ts`), je 16 Stück, zusammen 80 (reicht für 4 Plätze × 18 Züge plus Markt). Sie werden gemischt (Seed-Rng) und bilden den **verdeckten Stapel**.
- **Saatgutmarkt:** vier offene Plättchen in der Tischmitte, von denen man zieht; leere Plätze füllt der Stapel sofort auf.
- **Kreuzungen:** die zehn Kreuzungen des Hofs, je 2 Stück offen im Vorrat (sie entstehen nur durch Kreuzen, nie vom Stapel).
- **Klosteraufträge:** 3 offene Aufträge je Partie aus 10 (Abschnitt 5).
- **Jahreszeit-Leiste:** Frühling → Sommer → Herbst, danach Wertung im Winter.

Hinweis zu den Namen: Die Hof-Pflanzen heißen Weizen, Honigblume, Salzkraut, Apfelbaum, Kürbis. Weizen, Apfel und Kürbis sind echte Pflanzen. Für die Lerntexte gelten die **Honigblume als Bienenweide** (wie Phazelie, „Bienenfreund“) und das **Salzkraut als Queller** (wächst auf salzigem Boden an der Küste). Die Namen bleiben wie im Hof, damit das Album übereinstimmt.

## 3. Ablauf

Eine Partie hat **drei Jahreszeiten mit je 6 Zügen pro Spieler** (18 Plättchen + bis zu 3 Kreuzungen auf 24 freien Feldern – es wird eng, man muss wählen).

**Ein Zug:**
1. **Ein Plättchen nehmen** aus dem Saatgutmarkt (eins der vier) **und auf ein freies Feld des eigenen Gartens legen.** Legen ist Pflicht.
2. **Optional, einmal je Jahreszeit: Kreuzen** (Abschnitt 4).

Allein (1 Platz): wie oben, dazu legt nach jedem Zug (nach dem Auffüllen) der „Klosterbruder“ (ein einfacher Automat) das am weitesten links liegende Marktplättchen ab, damit der Markt sich dreht. Ziel: eigene Bestpunktzahl, Rang nach Punkten: Novize unter 50, Gärtner unter 65, Meistergärtner ab 65 (gemessen an den Bots, Abschnitt 10).

**Ende einer Jahreszeit:** Ernte (Abschnitt 6). Danach geht der Markt an den nächsten Startspieler.

**Ende der Partie:** nach der Herbsternte Winterwertung (Nachbarn, neue Kreuzungen, junge Bäume; Aufträge zählen schon sofort), Sieger mit den meisten Punkten; Gleichstand: mehr Kreuzungen, dann geteilt.

## 4. Kreuzen und Vererbung

- **Bedingung:** Ein **freies Feld** im eigenen Garten, an das (waagerecht oder senkrecht) **zwei angewachsene** (Abschnitt 6) Grundpflanzen verschiedener Art grenzen. Die Eltern liegen also schräg zueinander oder mit dem freien Feld zwischen sich (z. B. A1 und C1 um B1). Die Kreuzung dieses Paars muss noch im Vorrat sein. Grenzen mehrere Paare an, wählt man eins.
- **Wirkung:** Die Kreuzung wird auf dieses freie Feld gelegt und ist sofort angewachsen. Die Eltern bleiben liegen (anders als im Hof, wo die Beete leer werden – im Klostergarten soll der Plan nicht zerfallen).
- **Ergebnis vorher sichtbar:** Die Kreuzungstabelle des Hofs gilt unverändert (`crossResult`), das Spiel zeigt sie jederzeit (Knopf „Kreuzungstabelle“). Kein Zufall beim Kreuzen.
- **Vererbung, kindgerecht:** Jede Grundpflanze hat zwei **Merkmale**, die im Steckbrief und als kleine Zeichen auf dem Plättchen stehen:

  | Pflanze | Wuchs | Gabe |
  |---|---|---|
  | Weizen | hoch | Korn |
  | Honigblume | niedrig | süß |
  | Salzkraut | niedrig | salzig |
  | Apfelbaum | hoch | Frucht |
  | Kürbis | rankend | Frucht |

  Eine Kreuzung **erbt von jedem Elternteil ein Merkmal**: den Wuchs vom erstgenannten, die Gabe vom zweiten Elternteil der Hof-Tabelle (z. B. Honigkorn = Weizen × Honigblume: hoch und süß). Das ist fest und vorher sichtbar. Der Hinweis nach der ersten Kreuzung erklärt: „Kinder erben Merkmale von beiden Eltern – das hat Gregor Mendel im Klostergarten mit Erbsen herausgefunden.“ Die Merkmale zählen bei Nachbarn und Aufträgen (Abschnitt 5), damit man sie wirklich ansieht.
- **Wertung:** Eine Kreuzung bringt bei der Ernte ihren Ertrag (Abschnitt 6) und am Ende **+2 Punkte**, wenn sie für den Spieler in dieser Partie neu ist (für das Album zählt sie ohnehin).

## 5. Nachbarschaft und Klosteraufträge (Mischkultur)

Gute und schlechte Nachbarn sind an echte Gartenregeln angelehnt; gezählt wird waagerecht und senkrecht:

| Regel | Punkte | Lerntext (Kurzform) |
|---|---|---|
| Honigblume neben Apfelbaum oder Kürbis | +1 je solcher Nachbar | Bienen bestäuben die Blüten, dann gibt es Früchte |
| Weizen in einer Reihe (waagerecht oder senkrecht) | 3 in Reihe +2, 4 in Reihe +4, 5 in Reihe +6 | Getreide wächst auf dem Acker in Reihen |
| Kürbis neben Kürbis | −1 je Paar | Kürbisse ranken und brauchen viel Platz |
| Salzkraut neben Apfelbaum | −1 je Paar | Queller braucht volle Sonne, der Baum wirft Schatten |
| Jede Pflanze neben dem Brunnen | +1 | Wasser in der Nähe spart Wege |

**Klosteraufträge** (3 offen je Partie; wer einen zuerst erfüllt, bekommt 5 Punkte, später 2):

1. Kräuterecke: vier verschiedene Pflanzen in einem 2 × 2-Feld
2. Obstwiese: drei Apfelbäume in einer Reihe
3. Bienenweide: eine Honigblume mit vier Nachbarn, die Frucht tragen
4. Acker: fünf Weizen in einer Reihe
5. Kreuzungsbeet: zwei Kreuzungen im Garten
6. Alles Süße: drei Pflanzen mit der Gabe „süß“
7. Hoch hinaus: eine Reihe nur aus hohen Pflanzen (mind. 4)
8. Vom Meer: zwei Salzkräuter, die nicht nebeneinander liegen, und eine salzige Kreuzung
9. Erntefest: im Herbst mindestens 10 Ertrag auf einmal
10. Bunter Garten: alle fünf Grundpflanzen und mindestens eine Kreuzung

Die Liste ist ein Vorschlag; die Werte werden beim Bau mit dem Prüfstand ausgeglichen (Bots auf allen Stufen, Abschnitt 8).

## 6. Jahreszeiten, Anwachsen und Ernte

Jede Pflanze hat **Saatzeiten** und eine **Erntezeit** (vereinfacht, an Mitteleuropa angelehnt):

| Pflanze | säen/pflanzen | ernten | Ertrag | Lerntext (Kurzform) |
|---|---|---|---|---|
| Weizen (Sommerweizen) | Frühling | Sommer | 1 | Sommerweizen wird im Frühjahr gesät und im Hochsommer gedroschen |
| Honigblume | Frühling, Sommer | Sommer | 1 | Bienenweide blüht wenige Wochen nach der Saat |
| Salzkraut | Frühling | Herbst | 2 | Queller wächst den ganzen Sommer am Wattrand |
| Apfelbaum | Frühling, Herbst | Herbst | 3 | Obstbäume pflanzt man im Frühjahr oder Herbst, Äpfel reifen im Herbst |
| Kürbis | Frühling (spät) | Herbst | 3 | Kürbis erst nach den Eisheiligen säen, Ernte im Herbst |

- **Angewachsen:** Ein Plättchen, das in einer seiner Saatzeiten gelegt wird, ist angewachsen (grünes Zeichen). Außerhalb der Saatzeit gelegt, bleibt es **kümmerlich**: Es zählt für Nachbarn und Aufträge, bringt aber keine Ernte. So lernt man die Jahreszeiten, ohne dass ein Fehler die Partie zerstört.
- **Ernte am Ende jeder Jahreszeit:** Alle angewachsenen Pflanzen, deren Erntezeit gerade ist, bringen ihren Ertrag als Punkte (jedes Plättchen höchstens einmal). Ein Apfelbaum, der im Herbst gepflanzt wird, trägt dieses Jahr nicht mehr (Hinweis: „trägt im nächsten Jahr“), zählt aber am Ende +1 als „Baum für die Zukunft“.
- **Kreuzungen** ernten in der späteren Erntezeit ihrer Eltern; Ertrag nach der Hof-Formel, verkleinert: `ceil((Ertrag A + Ertrag B) / 2) + 1`.
- **Spätherbst-Hinweis:** Weil es Kinderregeln sind, sagt das Spiel beim Legen außerhalb der Saatzeit freundlich vorher, dass die Pflanze kümmerlich bleibt (abschaltbar über die Option „Gärtnerhilfe“).

## 7. Anbindung an den Hof: gemeinsames Pflanzen-Album

- **Was passiert:** Am Partieende werden die Pflanzen, die der Spieler **in dieser Partie angewachsen** im Garten hatte (Grundpflanzen und Kreuzungen), im **Pflanzen-Album des Hofs** vermerkt. Sonst nichts: kein Wasser, keine Ernte im Vorrat, keine freigeschalteten Kreuzungen zum Säen, keine Zutaten – damit bleibt die Obergrenze des Hofs (+20 % je Gebäudeart, +6 % Maibaum) unberührt.
- **Wessen Album:** nur das des Passes auf diesem Gerät und nur für den eigenen Platz (online der eigene Sitz; am gemeinsamen Gerät der Platz, der als „ich“ markiert ist, wie beim Rekorder `apps/web/src/lib/passRecorder.ts`). Bot-Plätze schreiben nichts.
- **Technik:** neues Feld im Kassenbuch des Hofs, z. B. `gardenAlbum` (Bitmaske über `PLANTS`, nur ODER, Abgleich wie `album`), dazu `noteGardenAlbum(state, deviceId, plantIds)` in `packages/hof/src/state.ts`. Die Album-Seite zeigt die Vereinigung beider Masken; Einträge aus dem Klostergarten tragen ein kleines Kloster-Siegel. Der Klostergarten selbst bekommt `GameUi`-seitig einen Abschluss-Haken über denselben Weg wie die Backzeit (`brezelbachReward.ts`), das Spielmodul bleibt frei von Pass-Wissen.
- **Album-Seite im Spiel:** Nach der Partie zeigt die Siegerehrung „Neu im Pflanzen-Album: Honigkorn“ mit dem Hof-Bild.

**Entscheidung A (3.12.2026: ja):** Zählen Album-Einträge aus dem Klostergarten für den Hof-Stempel „Volles Pflanzen-Album“ (`hof-album`, heute „Alle fünfzehn Pflanzen je geerntet“)?
- **Vorschlag:** ja, mit angepasstem Text („… je geerntet oder im Klostergarten gezogen“). Der Stempel ist ein Sammelziel und gibt keinen Ertrag, die Obergrenze bleibt unberührt.
- Alternative: nein, der Stempel bleibt dem Hof vorbehalten; das Album zeigt Klostergarten-Einträge nur als Siegel.

## 8. Bots

Drei Stufen über die allgemeine Bot-Schnittstelle (`packages/engine`), Laufzeit im Web Worker:

- **Leicht („Novize“):** nimmt das Plättchen, das in dieser Jahreszeit anwächst, und legt es auf ein zufälliges Feld neben eine gleiche oder gute Nachbarpflanze; kreuzt, wenn es geht.
- **Mittel („Gärtner“):** bewertet jeden Zug (4 Marktplättchen × freie Felder × Kreuzen ja/nein) nach sofortigem Punktgewinn plus erwarteter Ernte dieser Jahreszeit.
- **Schwer („Meistergärtner“):** wie Mittel, zusätzlich Aufträge, Platz für spätere Kreuzungen (freie schräge Felder) und ein Zug Vorausschau mit Stichproben über den verdeckten Stapel (`sampleHidden`).
- Ziel im Prüfstand: Schwer schlägt Zufall in > 90 %, Mittel schlägt Leicht deutlich; Zugzeit unter dem Budget des Tipp-Knopfs (1,5 s).

## 9. Lernstoff (Lernen-Hub)

- **Steckbriefe:** Zu jeder der 15 Pflanzen ein kurzer Steckbrief (Herkunft, Saat, Ernte, Nutzen, bei Kreuzungen die Eltern und Merkmale). Er erscheint in der Großansicht (`CardInspect`) und einmal beim ersten Anwachsen als Hinweis.
- **Als Anki-Paket:** Die Steckbriefe liegen als Anki-Text unter `content/klostergarten/pflanzen.txt` (Notiztyp „Steckbrief“, feste guid `bub:klostergarten:<id>`), damit sie im Karteikasten, in Wer bin ich? und im Lernen-Hub nutzbar sind (#790). Der Klostergarten selbst nimmt keinen fremden Stoff (kein `GameInfo.learn`), weil seine Regeln an die fünf Pflanzen gebunden sind.
- **Kein Bewertungsdruck:** Lerntexte sind Hinweise, keine Prüfungen; die Option „Gärtnerhilfe“ (Standard an) zeigt Saatzeiten und Nachbarregeln direkt am Feld.

## 10. Oberfläche und Bedienung

- **Tisch:** eigener Garten groß (5 × 5, `GridBoard`), Saatgutmarkt als Reihe darüber, Gärten der anderen klein im Sitzring bzw. in der Seitenleiste (`seatsAround`), Jahreszeit-Leiste und Aufträge oben. Hochformat: Markt oben, Garten Mitte, Aufträge als `KnsSheet`.
- **Bedienung:** Steuerkreuz wählt Marktplättchen, A nimmt, Steuerkreuz wandert über den Garten, A legt; „Kreuzen“ als eigener Knopf (`bub-game-button`), dann Paar und Zielfeld wählen. Finger: antippen oder ziehen.
- **Zugtexte** (`describe.ts`): „Honigblume auf B3 (wächst an)“, „Kreuzen: Weizen C2 × Honigblume C3 → Honigkorn auf B2“.
- **Tisch-Baukasten:** `tisch.ts` mit Rasterzone je Platz und Marktreihe, damit 3D und VR ohne Zusatzarbeit gehen (S3, `tableContractChecks`).
- **Klänge:** zunächst vorhandene aus dem Katalog (legen, ernten, Glocke bei Auftrag); neue nur nach Cornelius' Auswahl.

## 11. Bilder

**Wiederverwendet** (18, `apps/web/src/assets/hof/`): fünf Grundpflanzen, zehn Kreuzungen als Plättchen-Motiv; Mühle, Bienenhaus, Hühnerstall als Schmuck am Gartenrand. Die Bilder werden vom Spiel importiert, nicht kopiert.

**Neu** (Manifest `scripts/grafik/manifeste/klostergarten.json`, Gemini-Flash, je Motiv eine Variante, Originale nur ins private Repo):

| Motiv | Einsatz | Format |
|---|---|---|
| Spielplan: Klostergarten mit Kreuzgang, Mauer und Brunnen in der Mitte, 5 × 5 Beete angedeutet | Hintergrund des eigenen Gartens | 1:1, 1536 px |
| Leeres Beet (Erde, Holzrand) | freies Feld | 1:1, 256 px, kachelbar |
| Brunnen (von oben) | Mittelfeld | 1:1, 256 px, freigestellt |
| Jahreszeiten-Medaillons: Frühling, Sommer, Herbst, Winter | Jahreszeit-Leiste | 1:1, 192 px |
| Kümmerlich-Zeichen und Angewachsen-Zeichen | auf den Plättchen | 1:1, 96 px, freigestellt |
| Wappen der Kachel (Klostertor mit Beet) | Bibliothek | 4:5, 160 × 184 px (`wappen.json`) |
| Bot-Porträts: Novize, Gärtnerin, Meistergärtner (Fabeltiere im Mönchs- bzw. Gärtnergewand, nach Stilbibel) | Spielerchip | wie `bots.json` |

Zusammen 12 Motive. Bis die Bilder da sind, zeigt das Spiel die Hof-Bilder auf schlichtem Raster.

## 12. Technik und Umfang

- **Spiel-id:** `monastery-garden` (Bezeichner englisch, Ordnername = id), Name „Klostergarten“, Rubrik Legespiele. Anlegen mit `corepack pnpm neues-spiel monastery-garden "Klostergarten"`.
- **Abhängigkeit:** `@brett-und-blatt/hof` für Pflanzen, Kreuzungstabelle und Bilder-Namen (nur die reinen Daten aus `plants.ts`; dafür ggf. einen leichten Export `@brett-und-blatt/hof/plants`).
- **Geheimnisse:** verdeckt ist nur die Reihenfolge des Stapels; `playerView` zeigt die Anzahl, `sampleHidden` mischt die übrigen Plättchen neu.
- **Optionen:** Anzahl Aufträge (2/3/4), Gärtnerhilfe (an/aus), kurze Partie (je Jahreszeit 4 statt 6 Züge, etwa 10 Minuten).
- **Pflichtteile:** `meta.ts` mit `howToPlay`, Tests mit `gameContractChecks`, Zugtexte, `tisch.ts` mit `tableContractChecks`, Server (`apps/server/src/games.ts`, `apps/server/package.json`), VR-Katalog (`apps/xr/src/catalog.ts`), `controllerGrades.json`, `releaseDates.json`, Spiel-Label `spiel: Klostergarten`.
- **Prüfen:** `corepack pnpm check`, `corepack pnpm rauchtest monastery-garden`, `PRUEFSTAND=1 PRUEFSTAND_SPIELE=monastery-garden corepack pnpm pruefstand`, Handy hoch und Fernseher im Browser.

## 13. Schritte nach der Freigabe

| Schritt | Inhalt |
|---|---|
| K1 | Spielmodul: Regeln, Wertung, Jahreszeiten, Kreuzen, Aufträge, Zugtexte, Tests, Vertragsprüfungen |
| K2 | Bots (drei Stufen), Prüfstand, Werte ausgleichen |
| K3 | Oberfläche mit Hof-Bildern, Steuerkreuz, Hochformat, `tisch.ts`, Server und VR-Katalog |
| K4 | Album-Anbindung an den Hof (`gardenAlbum`), Siegerehrung „Neu im Album“ |
| K5 | Steckbriefe als Anki-Text, Hinweise im Spiel |
| K6 | Neue Bilder (Manifest, Kontaktbogen, Auswahl durch Cornelius) – kann ein Gemini-Agent übernehmen |

K1–K5 baut Claude Code in einem Zug; K6 ist ein eigenes Bild-Paket.

## 14. Entschiedene Punkte (Cornelius, 3.12.2026)

- **A:** Album-Einträge aus dem Klostergarten **zählen** für den Hof-Stempel „Volles Pflanzen-Album“; Stempeltext „… je geerntet oder im Klostergarten gezogen“.
- **B:** Außerhalb der Saatzeit gelegte Pflanzen sind **erlaubt, aber kümmerlich** (keine Ernte, zählen für Nachbarn und Aufträge); die Gärtnerhilfe warnt vorher.
- **C:** Allein-Modus mit **Rang nach Punkten** (Novize, Gärtner, Meistergärtner), keine Tagesaufgabe.
- Bau K1–K5 freigegeben (3.12.2026).
