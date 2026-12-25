# Der Hof von Brezelbach – Plan

Stand: 28.11.2026. Idee von Cornelius im Vergleichs-Artefakt (Kommentar bei „Garten“, Entscheidung „Weg A“): Ein Garten- und Hofspiel im Stil von Farmville, das man regelmäßig bewirtschaftet und dessen Ernte sich in Brezeln verwandelt. Weg B (ein Partie-Spiel „Klostergarten“ in der Bibliothek) bleibt als spätere Ergänzung offen. Vorhaben-Issue: siehe Abschnitt 8. Verwandt: [`brezelbach.md`](brezelbach.md), [`brezelbach-cookie-vergleich.md`](brezelbach-cookie-vergleich.md).

## 1. Idee in einem Satz

Neben dem Dorf bekommt jeder Pass einen **Hof** mit Beeten, Bienen und Hühnern: Man sät, die Pflanzen wachsen in Echtzeit, **jede Partie in Brett & Blatt gießt sie**, und die Ernte wird zu **Zutaten**, die Brezelbach stärken.

## 2. Leitplanken (Kinderregeln, wie bei Brezelbach)

- **Nichts verwelkt, nichts geht verloren.** Wer lange weg ist, findet alles gewachsen oder wartend vor, nie tot.
- **Kein Zufallsgewinn.** Sorten ergeben sich aus der Kreuzung (feste Regeln), nicht aus Glück. Das Ergebnis jeder Kreuzung ist vorher sichtbar.
- **Kein Druck, keine Käufe.** Keine Abklingzeiten, die bestrafen, keine Mikrotransaktionen, keine Werbung.
- **Tagesration** wie beim Backen: Es gibt eine Obergrenze Gießwasser pro Tag, damit niemand stundenlang für den Hof spielen muss.
- **Privat im Pass.** Der Hof bleibt im Pass-Speicher; auf den Server kommt nichts außer dem, was Abschnitt 6 nennt.
- **Ohne Bewegungszwang.** Alles ist mit Controller, Tastatur und „weniger Bewegung“ bedienbar (Konsolen-Bausteine, `Kns…`).

## 3. Der Kreislauf

1. **Säen:** Samen in ein Beet legen (Beet = freies Feld im Raster, anfangs 2 × 2, wächst mit dem Hof bis 6 × 6).
2. **Gießen:** Gießwasser bekommt man **aus gespielten Partien** (wie Backzeit): Jede Partie in Brett & Blatt füllt die Gießkanne, höchstens bis zur Tagesration. So wird der Hof zum Grund, andere Spiele zu spielen, und es gibt keine Wartezeit zum Absitzen.
3. **Wachsen:** Eine Pflanze braucht eine feste Zeit (Minuten bis ein Tag) **und** eine feste Zahl Gießungen. Zeit allein reicht nicht, Gießen allein auch nicht.
4. **Ernten:** Reife Pflanzen gibt es per Tippen (oder alle auf einmal). Ernte landet im **Vorrat** des Hofs.
5. **Verwerten:** Ernte wird zur **Zutat** (Abschnitt 5) oder in der Mühle zu Mehl, im Bienenhaus zu Honig, im Hühnerstall zu Eiern.

## 4. Pflanzen, Kreuzen, Album

- **Grundpflanzen:** Weizen, Honigblume, Salzkraut, Apfel, Kürbis – dieselben fünf Gaben wie beim Erntedank in Brezelbach, die damit eine echte Quelle bekommen.
- **Kreuzen (Vorbild: Garten im Original), so umgesetzt in H3:** Zwei reife Beete nebeneinander mit zwei verschiedenen Grundpflanzen lassen sich kreuzen. Die Kreuzung gelingt immer, schaltet die neue Sorte **dauerhaft frei** (sofort, ohne Wartezeit auf einem Nachbarfeld) und beide Beete sind danach leer; die Ernte wird dabei nicht gutgeschrieben. Ist die Kreuzung schon freigeschaltet, wird nicht gekreuzt: Die Beete bleiben stehen, die Seite rät zum Ernten (Entscheidung Cornelius, 28.11.2026). Aus den fünf Grundpflanzen ergeben sich zehn Kreuzungen (jedes Paar genau eine). Ursprünglich geplant war „nach einer festen Zeit auf dem Nachbarfeld"; das ist einfacher und kindgerechter. Die Tabelle der Kreuzungen steht im Spiel (kein Rätselraten); sie ist **deterministisch** und gleich auf allen Geräten.
- **Album:** Jede gefundene Sorte füllt das Pflanzen-Album (wie das Album der Feste). Das Album ist das einzige, was man vergleichen darf (Zahl der Sorten, nicht der Hof selbst).
- **Umfang für die erste Fassung:** 5 Grundpflanzen und etwa 10 Kreuzungen, danach mit dem Probelauf erweitern.

## 5. Vom Hof nach Brezelbach

- **Zutaten verbessern Gebäude:** z. B. „Salzkraut-Sud: Salzsiedereien +5 %“, „Honigbrot: Bienenhäuser +5 %“ (Prozent und Dauer fest, nichts verfällt). Dauerhafte Stufen statt kurzer Schübe, damit nichts abläuft.
- **Backzeit:** Einmalige Sonderzutaten geben Backzeit (nach dem Muster der goldenen Brezel, ohne Zufall).
- **Feste:** Beim Erntedank und im Mai liefert der Hof, was dort gebraucht wird (Erntegaben, Maibaum-Girlanden).
- **Bewohner helfen:** Die Wirkungen der Bewohner (Müller, Imkerin …) verbessern die passende Station des Hofs.
- **Obergrenze:** Der Hof darf Brezelbach nur um einen begrenzten Anteil verbessern (Vorschlag: höchstens +50 % auf den Ertrag), damit Brezelbach das Hauptspiel bleibt. Der Wert wird mit `test/sim.ts` abgestimmt.

## 6. Technik (Skizze)

- **Eigenes Paket** `packages/hof` nach dem Vorbild von `packages/brezelbach`: reine Logik, Zustand als JSON, **Kassenbuch je Gerät** (`devices[deviceId]`), Abgleich je Feld per max / ODER / Vereinigung, `sanitizeHof`, `tick`. Kein `GameModule` (das Format meint endliche Partien).
- **Seite** `#/hof` (Konsole, Bausteine aus `packages/ui/src/konsole`), Kachel auf der Brezelbach-Seite und in der Bibliothek bei „Weitere Spiele“. Neue Route in `consoleTabs.ts` und `screens.tsx`.
- **Speicher:** im Pass wie Brezelbach (`passBook.updateStored`, eigener `STASH_PREFIX`), Abgleich über den Pass-Block.
- **Wasser aus Partien:** derselbe Weg wie die Backzeit (`brezelbachReward.ts`, `creditInput`): Jede gutgeschriebene Partie legt einen Wasserschritt gut. Die Obergrenze je Tag gilt je Pass.
- **Server:** nichts, bis auf das Album, falls Klassen es zeigen sollen (dann nur eine Zahl und Datenschutztext, siehe `brezelbach.md` Abschnitt 7a).
- **Bilder:** gemalte Bilder für Pflanzen, Beete und Tiere als eigenes Paket (Kostenregel: nur Flash, je Motiv eine Variante); bis dahin Emoji wie bei Brezelbach.
- **Online/Hot-Seat:** Hof ist je Pass, also auch am gemeinsamen Gerät getrennt.

## 7. Phasen

| Phase | Inhalt |
|---|---|
| H0 | Konzept abnehmen (Pflanzenliste, Kreuzungstabelle, Obergrenze), Simulationstest-Gerüst |
| H1 ✅ | Paket `packages/hof`: Beete, Säen, Wasser, Wachstum, Ernte, Tests (28.11.2026, #988; nur Logik, noch keine Seite) |
| H2 ✅ | Seite `#/hof`, Wasser aus Partien, Pass-Speicher und Abgleich (28.11.2026, #988) |
| H3 ✅ | Kreuzen und Album (28.11.2026, #988); Stempel dazu in H4b |
| H4 ✅ | Verbindung zu Brezelbach (28.11.2026, #988): Rezepte als Gebäude-Bonus, Erntegaben, Maibaum-Girlanden, Bewohner-Hilfen, sechs Hof-Stempel im Stempelbuch. Obergrenze: höchstens +20 % je Gebäudeart (`HOF_BOOST_CAP`, nur das beste Rezept zählt) und höchstens +6 % am Maibaum – deutlich unter den ursprünglich erwogenen +50 %; Brezelbach bleibt das Hauptspiel |
| H5 ✅ | Mühle, Bienenhaus, Hühnerstall (28.11.2026, #988): Stationen mit festen Aufträgen, Mehl, Honig und Eier ersetzen beim Kochen fehlende Ernte |
| H6 | Bilder ✅ (28.11.2026): 15 Pflanzen und 3 Stationen als gemalte Bilder (`apps/web/src/assets/hof/`, Manifest `brezelbach-hof.json`, `console/hof/art.tsx`). Klänge und Musik: wartet auf Cornelius' Auswahl |
| später | Weg B: Partie-Spiel „Klostergarten“ mit gemeinsamem Pflanzen-Album (#1015, Konzept: [`klostergarten.md`](klostergarten.md)) |

## 8. Fragen an Cornelius – beantwortet am 28.11.2026

Entschieden: (1) Name bleibt „Der Hof“. (2) Keine eigene Bibliotheks-Kachel, nur über Brezelbach. (3) Kein gemeinsamer Klassenhof, der Hof bleibt je Pass. (4) Obergrenze bleibt (+20 % je Gebäudeart, +6 % Maibaum). Die ursprünglichen Fragen:

1. Name: „Der Hof“, „Klostergarten“ oder „Brezelhof“?
2. Soll der Hof in der Bibliothek als eigene Kachel stehen oder nur über Brezelbach erreichbar sein?
3. Dürfen Klassen später gemeinsam einen Hof bestellen (wie das Klassenziel)? Das bräuchte eine Datenschutz-Entscheidung.
4. Reicht die Obergrenze von +50 % auf Brezelbach, oder soll der Hof nur Schmuck und kleine Gaben bringen?


## Feldflur: der Hof in Mutschelbach (24.12.2026)

Vor dem Südtor der Stadt liegt die Feldflur mit 64 Parzellen (2 × 4 × 8, beiderseits der Südstraße). Konzept mit Recherche: <https://claude.ai/artifact/5oFVShusttmvXJacDvp9Xc>; Entscheidung Cornelius per Karte: Parzellen nebeneinander.

- **Etappe 1 (umgesetzt):** Die erste freie Parzelle am Tor ist die eigene. Ihre Beete sind die des Hofs: säen, gießen und ernten in 3D, gleicher Stand wie `#/hof`; das Schild führt zum Hof (Kreuzen, Stationen, Rezepte). Lage an einer Stelle: `FELDFLUR` in `packages/worlds/mutschelbach/src/feldflur.ts`, Zeichnung `ui/Feldflur.tsx`, Anbindung `apps/web/src/console/welten/useFeldflur.ts`. Kein neuer Speicher, nichts geht an andere. In VR ohne die Pflöcke (Dreiecksgrenze).
- **Etappe 2 (umgesetzt 25.12.):** In privaten Räumen und in der Klassenstadt sieht man die Felder der anderen (Schild, Beete, Wuchsstand; beim Davorstehen Name und wie viel reif ist). Die Parzellen gehen in der Reihenfolge der Mitgliederliste an alle. Übertragen werden je Beet nur Stufe und Fruchtfarbe als Zahl (`{ type: 'feld' }`), nichts wird gespeichert; in der öffentlichen Stadt sendet niemand, und der Server verwirft es dort.
- **Offen:** Schmuck und Helfen auf Einladung; mehr Sorten, Ausbau, Tiere, Bestellungen; Außenfelder in den Landschaften. Feste Parzellen in der Klassenstadt nur mit Freigabe (Server-Speicher).

## Maibaum-Girlanden (Anbindung)

Im Maibaum-Fest hängt der fertige Maibaum Girlanden aus dem Hof-Vorrat: Ähren (Weizen), Apfelblüten (Äpfel), Honig – je Art einmal je Jahr, jede +1 % auf den Maibaum-Bonus, höchstens +6 %. Logik `hangGarland` in `packages/brezelbach/src/state.ts`, Knöpfe `HofGarlands` in `apps/web/src/console/brezelbach/FestExtras.tsx`, Tests in `packages/brezelbach/test/fests4.test.ts`.

## Abstimmung (28.11.2026)

Gerechnet mit den Werten im Code (`packages/hof/test/hof.test.ts`, Abschnitt „Abstimmung“): Alle 15 Rezepte brauchen zusammen etwa 66 Wasser, alle zehn Kreuzungen weitere 68, also **rund 134 Wasser**. Bei der vollen Tagesration (12) sind das gut 11 Tage, bei vier Partien am Tag (8 Wasser) etwa 17 Tage. Der Engpass ist das Wasser, nicht die Wachszeit (längste Pflanze 9 Stunden, vier Beete). Der Gewinn ist klein: ein Rezept gibt 5 oder 8 % auf **eine** Gebäudeart, die Taverne mit zwei Rezepten 16 % (Obergrenze 20 %). Brezelbach wächst auf den hohen Stufen um ein Vielfaches mehr, der Hof bleibt Beigabe. Der Test hält diese Grenzen fest; ändert jemand Werte, muss er sie bewusst anpassen. Eine Simulation über `test/sim.ts` ist nicht nötig, weil der Hof keinen Einfluss auf Preise hat.
