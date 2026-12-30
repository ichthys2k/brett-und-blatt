# Figurenzauber

Verdeckte Rollen in 3D, gewaltfrei, Vorbild ist die Familie der Rollenspiele à la „Murder Mystery“: eigene Regeln, eigene
Figuren. Seit 27.12.2026 in der Spielebibliothek, im Start-Regal „Welten & Abenteuer“, unter „3D-Welten“ und (schon vorher)
als Portal in Mutschelbach; Adresse `#/figurenzauber`. Die Kachel steht in `apps/web/src/lib/directGames.ts`, ihr Bild nimmt
die CI aus `#/figurenzauber?vorschau=1` (Karte mit eigener Figur, ohne Server). Drei Karten: „Burg Lichtenstein“ (Standard),
„Schule“ und „Altstadt“; die Raumleitung wählt im Warteraum (`figur`-Aktion `map`, nur zwischen den Runden).

In der Open World Mutschelbach stehen „Altstadt“ (bei Tübingen), „Burg Lichtenstein“ (am Albtrauf) und „Schule“
(auf der freien Wiese westlich von Betzingen) begehbar (`packages/worlds/mutschelbach/src/kartenorte.ts`); ihre Portale
führen auf `#/figurenzauber?karte=<id>`. Wer eine der Karten ändert, ändert damit auch die Welt. Die Schule steht dort
ebenerdig und ohne Keller: Das Gelände bleibt unverändert.

## Regeln

- 4 bis 32 Spielende, private Tische, kein Freitext, keine Sprache. Testbetrieb ab zwei nur mit `FIGUR_TEST=1`.
- Rollen: Verwandler (verzaubert durch Berühren oder Karte zu Holzfiguren), Wächter (enttarnt mit der Laterne; wer
  danebenleuchtet, wird selbst zur Figur), Gäste. Ab 13 je zwei Verwandler und Wächter.
- Ablauf: 15 s Vorsprung, dann die Runde (Burg: 4 Minuten), Verwandelte schweben als Geister und dürfen am Ende raten.
- Gäste gewinnen: Verwandler enttarnt, Zeit abgelaufen oder durchs Tor entkommen. Verwandler gewinnen: alle anderen
  verzaubert.
- **Ausgang:** erst alle vier Siegel, dann beide Winden zugleich besetzt. Das Tor bleibt 8 s nach dem Loslassen offen. Leben
  höchstens drei, rastet jede einmal besetzte Winde ein. An den Winden zählt jede lebende Figur, auch ein Verwandler –
  eine Platte, die nicht reagiert, würde die Rolle verraten.

## Computerspieler

Damit ein Tisch auch mit weniger als vier Menschen (auch allein) spielt: Die Raumleitung holt im Warteraum über
„🤖 Computer dazu“ Bots in drei Stufen und entfernt sie wieder (`figur`-Aktionen `addBot`, `removeBot`; nur solange keine
Runde läuft). Sie stehen als „Computer n 🤖“ in der Sicht (`view.bots`), nicht unter den Mitgliedern des Raums.

- **Fair:** Ein Bot bekommt nur seine eigene Sicht (`viewFor`) und die Zauber, die er selbst gesehen hat
  (`src/bot.ts`). Andere nimmt er nur in Sichtweite und ohne Wand dazwischen wahr, handelt erst nach einer
  Reaktionszeit und bewegt sich langsamer als Menschen. Ob ein Zug gilt, prüft `act` wie bei Menschen.

| Stufe | Tempo | Sicht | Reaktion | Kartenwurf bis | Pause nach einem Zauber |
| --- | --- | --- | --- | --- | --- |
| Leicht | 3,6 m/s | 22 m | 2,2 s | 8 m | 34 s |
| Mittel | 4,3 m/s | 28 m | 1,4 s | 12 m | 22 s |
| Schwer | 5,0 m/s | 32 m | 0,9 s | 16 m | 14 s |

- **Gäste:** teilen sich auf die Siegel auf, heben Laternen auf, besetzen freie Winden, gehen durchs Tor und weichen
  einem beobachteten Verwandler aus. **Wächter:** dasselbe, leuchtet aber nur auf jemanden, den er beim Zaubern gesehen
  hat (ohne Beweis nie). **Verwandler:** sucht einzelne Lebende, zaubert nicht vor Zeugen (außer in der letzten Minute),
  zuerst auf den Laternenträger, wenn er ihn kennt. **Verwandelte Bots** raten am Ende.
- **Wege:** Wegpunktnetz je Karte (`src/nav.ts`), jede Kante frei von Wänden (`test/nav.test.ts`); Leitern, Kanten und
  Zeittor, Gittertor und Aufzug ja, Parkour-Abkürzungen nein. Der Felssporn außerhalb (Stollen, Felsband im Norden) ist nicht im Netz: Dort
  finden Bots niemanden, der sich versteckt, erreichen ihn aber mit der Karte, wenn sie ihn sehen.
- **Mechaniken der Schule** (nur aus der eigenen Sicht, gleiche Reichweiten, mit Reaktionszeit):
  - *Stromschalter:* Ein Gast oder Wächter, dem das Dachsiegel zufällt, legt ihn um und fährt mit dem Aufzug hoch (meist,
    nicht jeder). Wer vor einem bekannten Verwandler flieht und in der Nähe ist, macht das Licht aus oder nimmt den Aufzug.
    Der Verwandler legt ihn um, kurz bevor er wieder zaubern kann; im Dunkeln zählen nur nahe Zeugen. Manche Wächter legen
    ihn beim Vorbeigehen zurück (die Laterne leuchtet sonst).
  - *Aufzug:* Einsteigen nur, wenn die Plattform unten steht und die Dunkelheit für die Fahrt reicht; endet sie vorher,
    fährt der Bot wieder hinunter und nimmt die Leitern.
  - *Gittertor:* Die meisten Bots gehen über den Zeitschalter durchs Tor statt über die Leiter. Im Wegpunktnetz führt jeder
    Weg durchs Tor zuerst über eine Platte.
- **Server:** Takt 250 ms (beim Raten 1 s) über den Wecker des Raums, nur solange ein Mensch verbunden ist. Ein reiner
  Bot-Schritt speichert nichts (`Room.botStep`); gespeichert wird bei Ereignissen, samt Gedächtnis der Bots.
- **Nicht:** kein Ducken und kein Kriechgang, keine Geheimgänge, keine Trittplatte am Geräteraum, keine Parkour-Abkürzungen (auch nicht das Hoftrampolin), keine Absprachen, kein Bluffen (die festen Sätze sind keine Absprachen).

## Steuerung

Wie die übrigen 3D-Welten (`useVollbildMaus` aus `welt3d`, `ConsoleFigurenzauber.tsx`): Ab dem Tisch liegt das Spiel randlos
über der ganzen Seite und geht beim ersten Klick bzw. Tipp ins Vollbild (`?vollbild=0` schaltet das Browser-Vollbild ab,
auch im Weltmenü); Anlegen und Beitreten bleiben eine Menüseite. Ein Klick aufs Spielfeld fängt die Maus, Warteraum,
Ergebnis und Weltmenü geben sie frei und holen sie nach dem Schließen zurück.

| Was | Tastatur und Maus | Controller | Finger |
| --- | --- | --- | --- |
| Umsehen / Laufen | Maus / WASD | Sticks | Wischen bzw. Stick |
| Springen, Hecht, Ducken (Geist: tiefer) | Leertaste, X, Z | A, X, B | Daumenknöpfe |
| Sätze und Gesten (Rad) | G | Steuerkreuz runter (das Steuerkreuz läuft darum nicht) | Knopf, „Leute“ oder Weltmenü |
| Berühren bzw. Laterne | Linksklick oder F | RT | Daumenknopf |
| Zauberkarte | Rechtsklick oder R | LT | Daumenknopf |
| Siegel, Laterne aufheben, Entkommen, Stromschalter, Geheimweg | E | LT (Verwandler: ohne Kartenziel) | Knopf im Ereignisband |
| weggelegten Warteraum bzw. Ergebnis zeigen | T oder Weltmenü | Weltmenü | Knopf bzw. Weltmenü |
| Rollenkarte weglegen | Linksklick oder F | RT | „Verstanden“ |

Esc schließt Warteraum bzw. Ergebnis (wie „Umschauen“) und öffnet sonst das Weltmenü; ohne Vollbild gibt das erste Esc nur
die Maus frei (Browser-Regel). Im Vollbild beendet es erst langes Drücken. Raten geht im Ergebnisfenster.

## Sätze und Gesten

Nur feste Bausteine, kein Freitext und keine Sprache (`packages/worlds/figurenzauber/src/sayings.ts`: 19 Sätze wie „Komm
mit!“ oder „Hilf mir an der Winde!“, 7 Gesten aus den Emotes der Welten). Ins Netz geht nur die Nummer (`figur`-Aktion `say`).

- **Wer es wahrnimmt:** Figuren im Umkreis von 16 m mit freier Sicht (Server, `sayAudience`). In einer Runde sprechen und
  hören nur Lebende; Verwandelte, Enttarnte und Zuschauer bleiben still, auch im Ratefenster. Rollen spielen keine Rolle.
- **Anzeige:** Sprechblase über der Figur (nur, solange man sie sieht), Zeile im Ereignisband, Gesten als Bewegung.
- **Bremse:** höchstens ein Satz je 1,5 s und 8 je 30 s (wie in den Welten).
- **Abschalten:** Ruhemodus je Gerät (derselbe wie in den Welten); die Raumleitung schaltet Sätze für den Tisch aus;
  „Leute“ oben rechts blendet einzelne aus oder meldet sie. „Hilfe“ nennt die Anlaufstellen.
- **Computerspieler:** höchstens alle 20 s, jeder Satz einmal je Runde, nur aus eigener Sicht und wenn jemand in der Nähe
  zu sehen ist; für alle Rollen gleich.

## Klänge und Hinweise

Man hört, wo gezaubert wird und was passiert (`apps/web/src/console/figurenzauber/sounds.ts` als reine Zuordnung,
`FigurSounds.tsx` spielt und zeigt an). Nur Klänge aus dem Katalog; Lautstärke und „Ton aus“ wie überall, beim Verlassen
verstummt alles. Zu jedem Klang mit Ort steht am Bildschirmrand ein Hinweis in Achteln zur Blickrichtung („Zauber ·
rechts, nah“); Ansagen ohne Ort stehen im Ereignisband. Richtung im Stereobild, Lautstärke nach Entfernung (bis 6 m gleich
laut).

| Ereignis | Klang |
| --- | --- |
| Berühren bzw. nur gehörter Zauber | `ds-zauber` |
| Zauberkarte (gesehen) | `drachen-angriff`, dann `ds-zauber` |
| Laterne | `fz-laterne` |
| Verwandlung | `kenney-aufprall-holz` |
| selbst verwandelt | `leben-weg` |
| Verwandler enttarnt | `stapel-fertig` |
| Schritte anderer (bis 12 m, geduckt still) | `fz-schritt` |
| Gleitschirm (eigener als Dauerklang, andere beim Öffnen) | `fz-gleitschirm` |
| Siegel genommen | `punkte-sammeln` |
| Winde besetzt | `fz-winde` |
| Schule: Licht aus / wieder an | `tuer-zu` mit `kenney-aufprall-metall` / `kenney-aufprall-metall` |
| Schule: Aufzug fährt an, Scheppern im Schacht | `kenney-aufprall-metall` |
| Schule: Trampolin / Dachziegel / Geheimweg | `kenney-landen` / `kenney-aufprall-stein` / `kenney-abbauen-holz` |
| Tor auf / zu | `tuer-auf` / `tuer-zu` |
| Fallgatter | `fz-fallgatter` |
| Neue Runde / Los | `ansage` / `los-pfiff` |
| 30 s / letzte 10 s | `zeit-knapp` / `countdown-tick` |
| Zeit um / Runde zu Ende | `zeit-um` / `ansage` |
| Auflösung, dann gewonnen bzw. verloren | `quiz-aufloesung`, `runde-gewonnen` / `runde-verloren` |
| Laterne aufgehoben / abgelehnt | `kenney-hud-ablegen` / `kenney-hud-geht-nicht` |

- **Geheimnisse:** Wer einen Zauber nicht sieht, aber höchstens 24 m entfernt ist (`FZ_HEAR_RANGE`), bekommt vom Server nur
  `cue`: Zauber oder Laterne und den auf 4 m gerundeten Ort, nie wer. Die eigene Rolle klingt erst bei der Auflösung
  (Geräte im selben Zimmer hören einander). Computerspieler hören nichts.
- **Grenze:** Die Posen aller gehen wie bisher an alle; ein veränderter Client könnte daraus schließen, wer am Ort eines
  gehörten Zaubers stand.
- **Klänge** (Auswahl Cornelius 27.12.): Fallgatter, Gleitschirm, Laterne, Winde und Schritte sind eigene Klänge
  (`fz-…`), die Verwandlung behält ihren.

## Karte „Burg Lichtenstein“

Eigene, vereinfachte Klötzchen-Fassung in Kenney-Optik (`packages/worlds/figurenzauber/src/burg/`): `map.ts` (Kästen,
Leitern, Winden, Fallgatter, Kriechgänge, Grenzen; ohne Grafik, später auch für Schneegestöber nutzbar), `decor.ts`
(Kenney-Teile). Was die Sicht versperrt, ist genau ein Kasten und wird so gezeichnet (`BurgKarte.tsx`).

| Ebene | Orte |
| --- | --- |
| Hof (0 m) | Vorburg (Start) mit Bastion, Zwingermauer (Fallgatter 9 s auf / 7 s zu, Kriechgang, Leitern), Hof mit Turm, Kapelle, Hauptbau |
| oben | Turm in drei Stufen (11,4 m), Kapellendach, Dach des Hauptbaus mit Altan |
| unten (−4 m) | trockener Graben, Felsband rundum, Kasematten mit Keller |

| Ziel | Weg 1 | Weg 2 |
| --- | --- | --- |
| Siegel Turm | drei Leitern | Wandlauf an der Westseite, je Stufe |
| Siegel Kapellendach | Leiter von Norden | Wandsprung zwischen Strebepfeiler und Westwand |
| Siegel Keller | Längsgang vom Graben | geduckt durch den Kriechspalt vom Quergang |
| Siegel Altan | Leiter im Saal durch die Dachluke | Anbau, dann Kantengriff |
| Winde Bastion | Kantengriff | über die Ringmauer |

- Geheime Abkürzungen: Schacht hinter dem Altar der Kapelle in die Kasematten; Stollen vom nördlichen Felsband in den Saal.
- Vom Turm trägt der Gleitschirm (Sprung halten) bis aufs Felsband; zurück durch Stollen oder Leitern.
- Die Wege sind mit der echten Bewegung getestet (`apps/web/test/figurenzauberBurg.test.ts`).
- Kamera: eigene Rechnung gegen die Kästen (`clearFraction`), bei Wand im Rücken von oben, im Kriechgang flach.
- Mit dem Finger duckt sich die Figur im Kriechgang von selbst (bei Wächter und Verwandler ist kein Daumenplatz frei).

## Karte „Schule“

Schulhaus mit zwei Stockwerken und begehbarem Dach, Turnhalle mit Empore, Keller und Pausenhof
(`packages/worlds/figurenzauber/src/schule/`: `map.ts` nur Daten, `decor.ts` Kenney-Teile, Möbel aus dem Furniture Kit
genau in ihren Sicht-Kästen; `SchuleKarte.tsx`). Runde 4 Minuten, bis 32 Startplätze auf dem Hof.

| Ziel | Weg 1 | Weg 2 |
| --- | --- | --- |
| Siegel Dach | Feuerleiter außen | Dachluke aus dem Flur oben |
| Siegel Empore | Leiter in der Turnhalle | Trampolin |
| Siegel Keller | Leiter im Klassenraum A (Kohlenschacht), dann geduckt durch den Schacht | Luke im Treppenhaus |
| Siegel Musikraum | Treppe (oder Aufzug) | Balkonleiter von Norden |
| Hofmauer | Kriechloch oder Leitern | Gittertor mit Zeitschalter (Platte, 6 s offen) |
| Winde Kletterturm | Wandlauf an der Westseite | Leiter von Osten |

Winde zwei steht im Fahrradschuppen.

**Pausenhof:** Klettergerüst (Sprossenwand mit Leiter, unten durchlaufbar), Trampolin vor der Hofmauer (trägt hinüber, ist zu
hören), zwei Tischtennisplatten, Bänke, Skaterkasten, Fahrradständer, Bäume mit Stamm und Krone, zwei Container mit Kisten
als Stufen; aufs Pflaster sind Hüpfkästchen und ein Spielfeld gemalt. Alles Feste ist ein Kasten in `map.ts`; Bänke, Kisten, Container und Zaunstücke füllt `decor.ts` mit
Kenney-Modellen (`k:<paket>/<modell>`), Bäume und Geräte sind Klötzchen-Kästen.

Der Geräteraum der Halle öffnet nur, solange jemand auf der Trittplatte steht, hinten
hat er eine Klappe zum Durchkriechen.

- **Stromschalter** (Eingangshalle, jede lebende Figur): Licht aus, dafür fährt der Aufzug bis aufs Dach; 25 s, dann 35 s
  Pause. Zurücklegen geht nach 3 s (Konter). Es wird dämmrig, nicht schwarz; alle hören und sehen es, die Restzeit steht
  beim Ziel. Namen sieht man nur bis 6 m, Computerspieler sehen weniger weit.
- **Laternen leuchten im Dunkeln:** Wer eine trägt, ist von weitem zu sehen (`view.glowing`), damit ist der Wächter in
  dieser Zeit erkennbar. Das ist Absicht.
- **Geheimwege des Verwandlers** (nur er, alle 15 s): Schrank in Klassenraum B in den Heizungskeller, lose Bretter in der
  Turnhalle auf den Hof. Lose Dielen verraten die Stelle, beim Benutzen knarrt es an beiden Enden.
- **Spuren:** Schacht, Kriechloch und Klappe scheppern, Trampolin und Dachziegel sind zu hören (je Figur höchstens alle 3 s).
- Die Wege sind mit der echten Bewegung getestet (`apps/web/test/figurenzauberSchule.test.ts`), Bots spielen die Karte zu
  Ende (`packages/online/test/figurenzauberBots.test.ts`).

## Karte „Altstadt“

Marktplatz in einer Stadtmauer, viel Weg über die Dächer (`packages/worlds/figurenzauber/src/altstadt/`: `map.ts` nur
Daten, `decor.ts` Kenney-Teile; `AltstadtKarte.tsx`). Rathaus mit Durchgang, fünf Häuser, begehbarer Speicher, Schmiede
mit ummauertem Hinterhof und ein Kirchturm in zwei Stufen. Runde 4 Minuten, bis 32 Startplätze auf dem Markt. Planken
verbinden Dächer. Helfer für Kästen, Wände und Leitern teilt sie sich mit der Schule (`src/boxes.ts`).

| Ziel | Weg 1 | Weg 2 |
| --- | --- | --- |
| Siegel Turm | zwei Leitern | Wandlauf an der Westseite, dann die obere Leiter |
| Siegel Rathausdach | Leiter an der Bäckerei, dann über die Planke | Markise vor dem Rathaus (Trampolin) |
| Siegel Hinterhof | über die Mauer (Leitern) | Kriechloch an der Ostseite |
| Siegel Lager | Lagertor mit Zeitschalter (Platte, 6 s offen) | Kriechklappe |
| Winde Mühlhaus | Leiter von Osten | Wandsprung am Schornsteinpfeiler |
| Winde Bäckerei | Leiter von der Nordgasse | über die Dächer |

- Zeittor im Rathaus-Durchgang: 9 s offen, 7 s zu.
- Das Kontordach erreicht man auch mit Wandlauf an der Westseite.
- Geheimwege des Verwandlers: Brunnenschacht aufs Gasthofdach, lose Bretter im Hinterhof aufs Kontordach.
- Spuren: Kriechloch und Klappe scheppern, Markise und Dachziegel sind zu hören.
- Die Wege sind mit der echten Bewegung getestet (`apps/web/test/figurenzauberAltstadt.test.ts`), Bots spielen die Karte
  zu Ende.

## Runde in der Open World

Die Runde ist eine eigene Instanz, die Umgebung von Mutschelbach ist ihre Kulisse
(`packages/worlds/mutschelbach/src/ui/KartenKulisse.tsx`): Gelände, Fluss, Wald und Bauten im Umkreis von 260 m um den
Platz der Karte, um den Kartenursprung verschoben. Regeln, Server und Kollision rechnen weiter nur in Kartenkoordinaten.
In der Kulisse kann man nicht laufen, und andere in der Welt sehen die Runde nicht.

## Offen

- Kulisse der Runde auf echtem Handy messen.

- Altstadt mit Menschen ausprobieren: Größe, Dachwege, ob die Winden zu weit auseinander liegen.
- Schule mit Menschen ausprobieren: Dauer der Dunkelheit, ob der Aufzug genutzt wird, Größe der Karte bei wenigen, neuer
  Pausenhof (Deckung, Sichtlinien, Kletterwege).

- Bots mit Menschen ausprobieren (Stärke, Tempo, Pausen).
- Mit vier und mehr echten Menschen ausprobieren: Rundendauer, Wege, Zahl der Siegel und Winden (nicht nach Gruppengröße
  gestaffelt).
- Der Server hat keine Physik: Er prüft Tempo und Kartengrenzen, nicht ob jemand durch Wände läuft.
- Klänge mit Menschen abhören (Lautstärke, Hörradius, ob die Schritte stören).
- Geisterfunken, VR; Gesten mit mehreren Menschen und Sprechblasen auf echtem Handy ausprobieren; Controller und echtes Handy noch nicht in der Hand gehabt (auch nicht mit Vollbild und gefangener Maus).
- Nicht in den Torbögen des Dorfs (`PORTAL_ZIELE_GEPRUEFT` in `apps/web/src/lib/dorfPortale.ts`).
- Schneegestöber könnte die Burg übernehmen (dort steht bisher der erfundene Bausatz `schloss`).
