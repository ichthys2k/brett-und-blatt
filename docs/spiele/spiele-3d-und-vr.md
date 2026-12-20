# Spiele in 2D, 3D und VR – ein Tisch für alle Formate

Stand 28.11.2026 · Konzept und Etappenplan mit Entscheidungen, noch nichts gebaut · Vorhaben [#963](https://github.com/ichthys2k/brett-und-blatt/issues/963) · Fortsetzung von Vorhaben [#906](https://github.com/ichthys2k/brett-und-blatt/issues/906) (VR-Taverne T0–T7) · Plan der Taverne: [`vr-taverne.md`](vr-taverne.md)

## Auftrag (Cornelius, 28.11.2026)

> Überlege, wie du die kommenden Etappen planen kannst, um den VR-Modus weiter auszubauen. Reflektiere die verschiedenen Spiele: Welche davon sind schon so umgesetzt, dass sie wirklich für VR gut funktionieren? Bei welchen kann man noch nachfassen, um ein authentisches VR-Spielerlebnis zu bekommen, das seinem Namen gerecht wird und den VR-Modus wirklich voll ausnutzt? Reflektiere dann, wie eine 3D-Version ohne VR-Unterstützung (z. B. am Handy oder am Desktop) aussehen kann. Wie müssen Steuerung und Spielmechaniken funktionieren, damit man 2D im Browser, 3D im Browser, 2D und 3D im Handy und den VR-Modus gut spielen kann und jeder Spielmodus seinem Format gerecht wird? Schau, wie du das standardisieren kannst. Gehe auch das Drachenspiel und den Narrenhof an. Scheue dich nicht, größere Umbaumaßnahmen zu übernehmen, wenn sie der Sache dienen.

## Kurzfassung

1. **Heute** laufen alle 55 Online-Spiele in der VR-App, aber sehr unterschiedlich gut: 22 Spiele haben ein eigenes 3D-Brett, 11 Kartenspiele einen Kartentisch, 10 Spiele ein Eingabepult – und **rund 20 Spiele erscheinen nur als Spieltafel** (Text auf einer Tafel, Züge über Knöpfe). Darunter sind gerade die Spiele, die in VR am meisten Spaß machen könnten: Obstglocke (Glocke schlagen), Kartenblitz (gleichzeitig ablegen), Wer bin ich? (Karte an der Stirn), Bingo (Tupfer), Drachenspiel und Narrenhof.
2. **Das Kernproblem ist die Bauweise:** Jede Darstellung ist von Hand gebaut, doppelt sogar: Die VR-App zeichnet ihre Bretter in rund 3 000 Zeilen (`apps/xr/src/scene/boards*.tsx`, `cards.tsx`), die Web-App hat eigene 2D-Oberflächen und für Schach (`packages/schach3d`) und Würfel (`packages/dice3d`) eigene 3D-Bausteine. So bekommt nie jedes Spiel jedes Format.
3. **Vorschlag: der Tisch-Baukasten.** Jedes Spiel beschreibt einmal, *was auf dem Tisch liegt* (Felder, Figuren, Karten, Stapel, Würfel, Plättchen, Glocke …) und *welche Handlung welchen Zug auslöst*. Daraus zeichnen gemeinsame Bausteine das Spiel in **3D im Browser, 3D am Handy und in VR** – mit Physik, Greifen, Umwerfen und Mitspielern gratis. Die **2D-Oberflächen bleiben** handgebaut, denn am Handy im Hochformat ist eine gute 2D-Fläche jedem 3D-Tisch überlegen.
4. **Ein Handlungsvokabular für alle Formate:** Rund ein Dutzend Grundhandlungen (antippen, ziehen und ablegen, Karte spielen, vom Stapel nehmen, würfeln, umdrehen, heimlich ansehen, schnell schlagen, aus mehreren wählen, eingeben …). Jede Handlung hat je Format eine feste Bedienung (Maus, Finger, Steuerkreuz, Strahl, Hand). Spiele beschreiben nur Handlungen, nie Eingabegeräte.
5. **Großer Umbau, schrittweise:** Erst den Baukasten mit drei Brettspielen bauen, ohne dass sich in VR etwas ändert; dann die Web-App um einen 3D-Modus ergänzen; dann Spiel für Spiel umziehen und dabei die Spieltafel-Spiele echt räumlich machen. **Drachenspiel** wird ein Kampftisch mit Sockeln, auf denen die Tiere stehen; der **Narrenhof** eine Narrenbühne am Königshof.

## 1. Bestand: Welche Spiele funktionieren in VR wirklich?

Maßstab für „wirklich VR“: Man **tut** im Spiel, was man am echten Tisch tut (greifen, würfeln, Karten halten, schlagen, zeigen), sieht Mitspieler als Körper, Verdecktes bleibt körperlich verdeckt (Hand, Becher, Rückseite), und die Bedienung über Knöpfe und Fenster ist die Ausnahme.

**Legende:** ✅ gut – 🔶 spielbar, aber nachfassen – ❌ nur Spieltafel oder Pult, eigentlich kein VR

### Brettspiele mit eigenem 3D-Brett (22)

| Spiel | Heute | Bewertung | Was fehlt für echtes VR |
| --- | --- | --- | --- |
| Schach, Dame, Mühle | 3D, Greifen mit Einrasten, Geschlagenes am Rand, Umwerfen | ✅ | Figuren mit Charakter wie in `schach3d` (Kampfszenen) auch in VR; Uhr als echte Schachuhr zum Drücken |
| Go, Gomoku, Reversi | Steine aus der Schale setzen, Umwerfen | ✅ | Reversi: Steine wirklich umdrehen (Animation); Go: Gefangene in den Deckel legen |
| Tic-Tac-Toe, Vier in einer Reihe | Setzen bzw. Scheibe einwerfen | ✅ | Vier in einer Reihe: Scheiben fallen hörbar, Hebel zum Leeren am Ende |
| Würfelblock, Mäxle, Nicht ärgern! | Becher schütteln, Würfel rollen (Optik) | 🔶 | Würfel rollen mit **echter Physik** (Ergebnis bleibt vom Server, Würfel „kippen“ am Ende auf den Wert); Mäxle: **Becher anheben und heimlich schauen**, Becher weitergeben – der Kern des Spiels fehlt heute |
| Vierer-Schach, Sternhalma | 3D, Ziehen | ✅ | – |
| Ultimate Tic-Tac-Toe, Teiler-Duell | 3D, Antippen | 🔶 | wenig Körperlichkeit; reicht |
| Schiffe versenken | Kugel auf das gegnerische Feld | 🔶 | wie das echte Spiel: **eigenes aufrechtes Brett mit Sichtschutz**, Flotte selbst setzen (heute zufällig), Stecker stecken |
| Domino | Steine aus der Hand an die Kette | 🔶 | Steine **stehend vor sich** (verdeckt für andere), Kette mit Physik |
| Wortgitter, Farbe & Form, Grafschaft | Plättchen auf leuchtende Felder | 🔶 | Plättchenbank wie echt (Bänkchen vor sich), Säckchen zum Ziehen |
| Paare finden | Karten antippen | 🔶 | **Karten mit der Hand umdrehen** – Memory ist in VR besonders schön |
| Tiefflug | Raster und Stapel | 🔶 | eigenes Raster als Tafel vor sich |

### Kartenspiele (11)

Mau-Mau, Eins!, Skat, Doppelkopf, Schafkopf, Binokel, Präsident, Speed, Schwarzer Peter, Elf zuerst!, Poker: Fächer an der Hand, Karte greifen und in die Mitte werfen, Stiche wandern zum Gewinner, Gegner halten aufrechte Fächer. **Bewertung ✅ für die Stichspiele, 🔶 für den Rest:**

- **Schwarzer Peter:** Ziehen aus dem Fächer des Nachbarn ist der Spaß – heute leuchten dessen Karten nur. Besser: Der Nachbar hält seinen Fächer **zu mir hin**, ich ziehe eine Karte heraus.
- **Speed, Elf zuerst!:** Echtzeit-Ablegen mit beiden Händen; heute gleich wie Antippen.
- **Poker:** Einsätze nur im Fenster. Besser: Chips (als Holzmarken, kein Geld-Look) zum Schieben.
- **Reizen, Ansagen** (Skat, Doppelkopf, Schafkopf, Binokel) laufen über das Fenster – in VR wären **Ansagekarten** oder Handzeichen schöner.

### Spiele mit Eingabepult (10)

Schätzmeister, Zeitstrahl, Wort-Salat, Kategorien-Sprint, Verboten!, Wer bin ich?, Rechenmauer, Zielzahl, Enten-Rallye, Fix gefunden!: Eingabe über ein Pult schräg vor einem (Zahlenfeld, Tastatur, Reihenfolge). **Bewertung ❌/🔶** – das ist ein Formular in 3D, kein VR. Ideen:

| Spiel | Echtes VR |
| --- | --- |
| Zeitstrahl | Ereigniskarten an eine **Wäscheleine** über dem Tisch hängen |
| Wort-Salat, Zielzahl | **Buchstaben- bzw. Zahlenplättchen** in eine Rinne legen |
| Rechenmauer | **Steine** mit Zahlen zur Mauer stapeln |
| Wer bin ich? | Die eigene Karte schwebt **über dem eigenen Kopf** – alle anderen sehen sie, man selbst nicht |
| Verboten! | Begriffskarte in der Hand, nur man selbst sieht sie; Sanduhr auf dem Tisch |
| Schätzmeister | Schätzglas mit Schieber an der Seite |
| Enten-Rallye | **Wasserrinne** mit Entchen auf dem Tisch |
| Fix gefunden! | zwei große Karten, auf das gemeinsame Symbol **zeigen** (passt schon fast) |
| Kategorien-Sprint | Kreidetafel mit Tastatur bleibt (Schreiben ist in VR mühsam) |

### Nur Spieltafel (≈ 20)

Bibel-Quiz, Bingo, Drachenspiel, Drachentürme, Flüsterwald, Galgenmännchen, Kartenblitz, Marktplatz, Marktstände, Mehrheitsfrage, Maulwurfsgänge, Narrenhof, Obstglocke, Quartett, Rübenacker, Zehn Stufen, Wölfe im Schafspelz und die drei Quiz-Hüllen. **Bewertung ❌.** Die Ideen dazu stehen in den Etappen S5–S9. Ein schneller Gewinn: Die **Quiz-Hüllen** (Quiz: Tic-Tac-Toe, Vier in einer Reihe, Schiffe versenken) erscheinen heute als Tafel, obwohl ihr Brett in 3D längst existiert – Frage als Tafel über dem Brett, Brett darunter.

### Fazit

Wirklich VR sind heute die **klassischen Brettspiele und die Stichspiele** (etwa 20 Spiele). Weitere 15 sind spielbar, nutzen VR aber kaum, und rund 30 sind in VR nur Bildschirme im Raum. Am meisten gewinnen: **Reaktionsspiele** (Obstglocke, Kartenblitz, Speed – Körper und Gleichzeitigkeit), **Spiele mit Verdecktem** (Mäxle, Wer bin ich?, Schwarzer Peter, Wölfe im Schafspelz – das Verbergen ist körperlich) und die beiden **großen eigenen Spiele** (Drachenspiel, Narrenhof).

## 2. Vier Formate – was jedes Format gut kann

| | 2D Browser (Rechner) | 3D Browser (Rechner) | Handy (2D / 3D) | VR (Quest) |
| --- | --- | --- | --- | --- |
| Wofür | schnell, klar, barrierearm; der Standard | Atmosphäre am großen Bildschirm, Spielen mit VR-Freunden | 2D im Hochformat ist der Standard; 3D nur im **Querformat** | Gemeinschaft, Körper, Hände |
| Kamera | – | **Tischblick** vom eigenen Platz, Drehen mit rechter Maustaste, Rad zum Heranholen, Doppelklick zentriert; Ich-Sicht nur in der Taverne | Tischblick, zwei Finger drehen/zoomen; ein Finger bleibt fürs Spielen | Kopf |
| Spielen | Klick, Ziehen | Klick auf Ziele, Ziehen und Ablegen | Tippen (Ziehen optional) | Strahl, Hand, Greifen, Physik |
| Eigene Hand / Verdecktes | im Bild | **2D-Leiste unten** über der Szene (lesbar!), 3D-Fächer nur zur Zierde | 2D-Leiste unten | Fächer in der Hand |
| Menüs, Ansagen | Seite | Leiste/Fenster in 2D über der Szene | wie 2D | Fenster über dem Tisch, Handgelenk |
| Steuerkreuz/Gamepad | Konsolen-Oberfläche | **Fokus springt räumlich** zwischen Zielen (nächstes Ziel in Pfeilrichtung), A = antippen | wie Rechner | Sticks (Bewegen) |
| Barrierefreiheit | volle Zugliste | Zugliste daneben (wie heute in der XR-Leiste), `aria-label` aus `describeMove` | dito | Antippen statt Greifen bleibt immer |
| Leistung | – | 60 Bilder/s Mittelklasse-Rechner | 60 Bilder/s Mittelklasse, halbe Auflösung erlaubt | 72 Bilder/s Quest 3, Richtwerte aus `perf.ts` |

**Grundregel:** *Lesbares bleibt 2D.* Eigene Karten, Zahlen, Texte und Menüs sind in 3D am Bildschirm schwer zu lesen – deshalb zeigt der 3D-Modus im Browser sie als 2D-Leiste über der Szene (wie Kartenspiele am Handy), und nur in der Brille wandern sie in die Hand.

## 3. Standardisieren: der Tisch-Baukasten

### 3.1 Handlungsvokabular

Jedes Spiel lässt sich aus diesen Grundhandlungen bauen. Die Handlung kennt nur Objekte und Ziele, nie das Eingabegerät; der Zug kommt wie heute aus `legalMoves` des Servers (die App kennt weiter keine Regeln).

| Handlung | Beispiel | 2D / 3D Maus | Finger | Steuerkreuz | VR |
| --- | --- | --- | --- | --- | --- |
| **antippen** | Feld, Knopf | Klick | Tippen | Fokus + A | Strahl + Abzug, Finger tippt |
| **ziehen und ablegen** | Figur, Stein, Plättchen | Ziehen (oder zwei Klicks) | Ziehen (oder zweimal tippen) | A, Pfeile, A | greifen, loslassen (Einrasten) |
| **Karte spielen** | Mau-Mau | Karte in der Leiste klicken / in die Mitte ziehen | tippen / wischen nach oben | Fokus in der Leiste | Karte aus dem Fächer werfen |
| **vom Stapel nehmen** | Nachziehen | Klick auf Stapel | Tippen | A | Karte greifen |
| **würfeln** | Würfelblock | Knopf / Becher ziehen | Knopf / Handy schütteln | A | Becher schütteln |
| **heimlich ansehen** | Mäxle, Rolle | gedrückt halten | gedrückt halten | Taste halten | Becher anheben, Karte zu sich drehen |
| **umdrehen** | Memory, Reversi | Klick | Tippen | A | Karte drehen |
| **aus fremder Hand ziehen** | Schwarzer Peter | Klick auf Rückseite | Tippen | A | aus dem Fächer des Nachbarn ziehen |
| **schnell schlagen** | Obstglocke, Kartenblitz | Leertaste / Klick | großer Knopf | A | Glocke schlagen, Karte knallen |
| **aus mehreren wählen** | Wunschfarbe, Ansage | Knöpfe | Knöpfe | Fokus | Knöpfe neben der Hand / Ansagekarten |
| **eingeben** | Zahl, Wort | Tastatur | Tastatur | Bildschirmtastatur | Plättchen legen oder Pult |
| **zeigen / abstimmen** | Wölfe im Schafspelz | Klick auf Person | Tippen | Fokus | auf Person zeigen + Abzug |

### 3.2 Tischbeschreibung je Spiel

Jedes Spiel bekommt eine kleine, reine Datei `packages/games/<id>/src/tisch.ts`, die **aus der Sicht** (`playerView`) und den **erlaubten Zügen** eine Tischbeschreibung macht:

```ts
interface Tisch {
  zonen: Zone[];        // Brett (Raster, Punkte, Ring), Hand, Stapel, Ablage, Schale, Leiste, Ablage je Platz …
  objekte: Objekt[];    // Figur, Stein, Karte (Vorder-/Rückseite), Plättchen, Würfel, Marke, Becher, Glocke …
  handlungen: Handlung[]; // je erlaubtem Zug: Art (s. o.), Objekt(e), Ziel, Zugindex, Zugtext
  hinweis?: string;     // „Karte antippen oder in die Mitte legen“
}
```

Das ist die Verallgemeinerung dessen, was es heute schon verstreut gibt: `boardMoveIndexes`, `cardMoveIndexes`, `input-spec.ts`, `tafel-lines.ts` in der VR-App, die Adapter der SNES-App (`apps/snes/test/spiele/`) und die Zugtexte (`describeMove`, #335). Wichtig: **nichts Verdecktes** (Tests wie `gameContractChecks` prüfen das mit), Objekte mit **fester Kennung**, damit Animationen (Karte fliegt, Figur zieht) und Physik (Umwerfen, Aufräumen) von selbst funktionieren.

### 3.3 Gemeinsame 3D-Bausteine

Ein neues Paket **`packages/tisch3d`** (React Three Fiber, nur nachgeladen) zeichnet jede Tischbeschreibung: Raster- und Punktbretter, Figurensätze (inklusive der `schach3d`-Figuren und ihrer Choreografie), Karten (Fächer, Stapel, Stich, Ablage, verdeckt), Plättchen, Würfel (aus `dice3d`), Marken, Becher, Glocke, Tafeln; dazu Ziele, Einrasten, Fliegen, Umwerfen (T7), Großansicht (`CardInspect`), Zugtexte als Bedienhilfe.

Es läuft in **zwei Hüllen**:

- **Web-App:** neuer Umschalter „2D | 3D“ je Spiel in `Play.tsx` (gemerkt je Spiel und Gerät), 3D lazy; Kamera „Tischblick“, 2D-Leiste für die eigene Hand und Ansagen, räumlicher Steuerkreuz-Fokus, Zugliste für Bildschirmleser. Auch für Hot-Seat und Spiele gegen Bots, nicht nur online.
- **VR-App:** ersetzt `boards*.tsx`, `cards.tsx`, `input.tsx` und die Spieltafel Schritt für Schritt; Greifen, Physik, Fächer an der Hand, Mitspieler wie heute.

Spiele ohne Tischbeschreibung fallen wie heute auf die **Spieltafel** zurück – nichts geht verloren, und jedes Spiel kann einzeln umziehen.

### 3.4 Was bleibt, was geht

- **Bleibt:** die 2D-Oberflächen der Spiele, das offene Protokoll, `legalMoves`/`describeMove`, die Spielleitung, alle Regeln.
- **Geht (nach dem Umzug):** die handgebauten VR-Bretter (`apps/xr/src/scene/boards*.tsx`, `cards.tsx`, `input.tsx`, `input-spec.ts`, Teile von `tafel-lines.ts`); `schach3d` und `dice3d` werden Teil von `tisch3d` (oder von ihm benutzt).
- **Tests:** je Spiel ein Vertragstest „jede erlaubte Handlung führt zu genau einem Zug“, „nichts Verdecktes in der Tischbeschreibung“; der Rauchtest startet jedes Spiel zusätzlich im 3D-Modus.

## 4. Drachenspiel in 3D und VR: der Kampftisch

Das Drachenspiel ist ein Sammelkarten-Duell (Turnier der Wappentiere): Mana, Tierkarten mit Angriff und Leben, Fähigkeiten, Helden mit 30 Leben. In 2D ist es eine dichte Oberfläche; in 3D/VR wird es ein **Kampftisch** zwischen den beiden Spielern:

- **Hand:** Karten im Fächer (VR) bzw. in der 2D-Leiste (Browser); Großansicht zeigt Werte und Fähigkeiten.
- **Feld:** sieben **Sockel** je Seite. Ausspielen = Karte auf einen Sockel legen → das Tier **erscheint als Figur** auf dem Sockel (Emoji-Figur bzw. gemaltes Wappentier als Pappaufsteller), Angriff/Leben als kleine Schilder am Sockel.
- **Angreifen** = eigenes Tier greifen und auf das Ziel ziehen (Strahl/Linie zeigt das Ziel); das Tier springt hinüber und zurück, Schaden fliegt als Zahl auf (Choreografie wie `schach3d`).
- **Mana** als Kristalle in einer Halterung, die leuchten; **Zug beenden** = Glocke bzw. großer Knopf an der Tischkante.
- **Helden** als Wappenschilde an den Tischenden; Leben als Kerben/Zahl.
- **Mulligan:** Startkarten liegen offen vor einem, wegwischen = zurücklegen.
- **Fähigkeiten sichtbar:** 🛡️ Schild vor dem Tier, 🫧 Blase um die Figur, 🌙 halb durchsichtig, ⚡ Funken.
- Gleiche Szene im 3D-Browser (Kamera schräg von oben), 2D bleibt für Handy hochkant.

## 5. Narrenhof in 3D und VR: die Narrenbühne

Der Narrenhof ist ein Deckbau-Spiel (52er-Blatt, Kombinationen, Mods, Läden, Bosse), gespielt als paralleler Lauf mit Duellen. In VR wird daraus eine **Narrenbühne am Königshof**:

- **Hand** im Fächer (8 Karten): antippen hebt eine Karte an (Auswahl), **auf die Bühne schieben** spielt sie, in den **Korb** werfen wirft ab.
- **Wertung als Schauspiel:** Die Karten liegen auf der Bühne, Punkte und Faktor zählen sichtbar hoch, der Hof (Porträts der Herrschaften) lacht – ein **Lachmeter** statt nüchterner Zahl.
- **Mods** stehen als kleine **Figuren auf einem Brett** vor einem (Reihenfolge durch Umstellen ändern – wichtig im Spiel).
- **Hofmarkt** (Laden) als **Marktstand**: Lieferungen als Pakete zum Aufreißen, Werkzeuge an Haken.
- **Bosse** als große Porträts am Thron hinter der Bühne.
- **Mehrspieler:** jeder an seiner Bühne nebeneinander in der Taverne; Duell-Ergebnisse als Banner.
- Viel Text (Mod-Wirkungen) → **Großansicht** ist Pflicht; im Browser-3D bleibt die rechte Leiste mit den Texten.

## 6. Etappen

Neues Vorhaben **„Ein Tisch für alle Formate“** mit eigenen Issues; die offenen Etappen der VR-Taverne (T8 Recherche offene Taverne, T9 offene Taverne, T10 Feinschliff) laufen unabhängig weiter.

| Etappe | Inhalt | braucht | Aufwand |
| --- | --- | --- | --- |
| **S1 (#964) Baukasten-Kern** | `Tisch`-Schnittstelle, Handlungsvokabular, `packages/tisch3d` mit Raster- und Punktbrett, Figuren, Steinen; Tic-Tac-Toe, Vier in einer Reihe, Mühle umgezogen; VR-App nutzt sie, **sichtbar unverändert**; Vertragstests | – | L |
| **S2 (#965) 3D-Modus in der Web-App** | Umschalter 2D/3D in `Play.tsx`, Kamera „Tischblick“ (Maus, Finger, Rad), räumlicher Steuerkreuz-Fokus, Zugliste, Leistung am Handy; Pilot mit den drei Spielen aus S1 und Schach (`schach3d` eingebunden) | S1 | L |
| **S3 (#966) Alle Bretter umziehen** | die übrigen 18 Brettspiele in den Baukasten; dabei: Reversi wenden, Go-Deckel, Schiffe versenken mit Sichtschutz und eigener Flotte, Domino stehend, Plättchenbänke, Memory umdrehen, Würfel mit echter Physik, **Mäxle-Becher heimlich anheben** | S1 | XL |
| **S4 (#967) Karten im Baukasten** | Fächer, Stapel, Stich, Ablage, verdeckte Hände als Bausteine; alle 11 Kartenspiele; Schwarzer Peter aus fremder Hand, Ansagekarten fürs Reizen, Poker-Marken; 2D-Leiste für Browser-3D | S1, S2 | XL |
| **S5 (#968) Reaktionsspiele** | Obstglocke (Glocke), Kartenblitz und Speed (Echtzeit-Ablegen mit beiden Händen), Fix gefunden! (zeigen); Latenz-Ausgleich prüfen | S4 | L |
| **S6 (#969) Verdecktes und Gesellschaft** | Wer bin ich? (Karte über dem Kopf), Verboten!, Wölfe im Schafspelz (Rollenkarte, Abstimmen durch Zeigen), Quartett (Karte halten, Wert antippen), Bingo (Tupfer), Galgenmännchen (Kreidetafel), Mehrheitsfrage, Bibel-Quiz | S4 | L |
| **S7 (#970) Eingabe-Spiele körperlich** | Zeitstrahl (Wäscheleine), Wort-Salat, Zielzahl (Plättchen), Rechenmauer (Steine stapeln), Enten-Rallye (Wasserrinne), Schätzmeister (Glas) | S3 | L |
| **S8 (#971) Drachenspiel** | Kampftisch (Abschnitt 4) | S4 | L |
| **S9 (#972) Narrenhof** | Narrenbühne (Abschnitt 5) | S4 | XL |
| **S10 (#973) Familienspiele** | Rübenacker, Maulwurfsgänge, Flüsterwald, Drachentürme, Marktplatz, Marktstände, Zehn Stufen | S3, S4 | L |
| **Sofort (klein, #974)** | Quiz-Hüllen zeigen ihr 3D-Brett mit der Frage darüber | – | S |

**Reihenfolge-Empfehlung:** S1 → S2 (dann gibt es den 3D-Modus im Browser schon für vier Spiele) → S4 → S8 → S3 → S5/S6 → S9 → S7/S10. Drachenspiel vor dem Narrenhof, weil es mit Sockeln und Angriffen den Baukasten um „Figuren auf Karten“ erweitert, die der Narrenhof (Mods als Figuren) wieder braucht.

## 6a. Stand S1 (#964, 28.11.2026)

- **Kern** in `packages/engine/src/table/`:
  - `types.ts`: `TableSpec` mit Zonen `grid`, `points`, `rack`, `supply`, `buttons`; `TableObject`; `TableAction` mit Art und Weg; Handlungsvokabular `ActionKind`.
  - `select.ts`: `select`, `drop`, `highlighted`, `dropTargets`.
- **Wege statt Sonderfälle:** Eine Handlung ist eine Folge von Stellen.
  - Tic-Tac-Toe: Schale → Feld.
  - Mühle: Vorrat oder Stein → Ziel → ggf. die zu schlagenden Steine.
  - Vier in einer Reihe: bereitliegende Scheibe → Spalte. PopOut über einen Knopf unter der Spalte.
  - Antippen geht Stelle für Stelle. Ein Ziel ohne Herkunft nimmt stillschweigend aus dem eigenen Vorrat, so wie bisher „leeres Feld antippen“.
  - Greifen ist „Herkunft greifen, auf dem Ziel loslassen“.
- **Vertragstest:** `tableContractChecks` und `checkTable` in `@brett-und-blatt/engine/testing` prüfen in Zufallspartien:
  - Jede Handlung ist genau ein Zug, jeder Zug liegt auf dem Tisch.
  - Kein Weg ist Anfang eines anderen.
  - Antippen entlang des Wegs ergibt genau diesen Zug.
  - Stellen sind gültig, Kennungen eindeutig.
  - Der Tisch hängt nur an Sicht und Zügen, und wer nicht am Zug ist, hat keine Handlungen.
- **Spiele:** `packages/games/{tic-tac-toe,four-in-a-row,mill}/src/tisch.ts` mit Tests `test/tisch.test.ts`, auch mit PopOut und allen Mühle-Regeln.
- **`packages/tisch3d`:** `TableView` zeichnet Zonen, Steine, Ziele, Vorräte und den gegriffenen Stein, ohne Regeln. Greifen, Umwerfen, Knöpfe, Schale und Vibration bringt die App als `TableHost` mit; in S2 setzt die Web-App dort einfachere Fassungen ein. Lage-Rechnung in `layout.ts`.
- **VR-App:** `apps/xr/src/tables.ts` (Spiel → Tisch) und `scene/BaukastenTable.tsx`. Die alten Bretter der drei Spiele sind entfernt, ebenso ihre Einträge in `boardMoveIndexes`.
- **Geprüft:** im Hintergrund-Chromium gegen Bots mit Bildern; Antippen setzt bei allen drei Spielen. Aussehen wie vorher, Kennungen der Steine (`ttt-…`, `vier-…`, `muehle-…`) unverändert, damit Umwerfen und Aufräumen gleich bleiben.
- **Nicht in der Brille geprüft:** Greifen mit Hand und Strahl.

## 6b. Stand S2 (#965, 28.11.2026)

- **Umschalter:** Knopf „3D“/„2D“ in der Kopfzeile der Partie (`apps/web/src/components/table3d/Toggle3DButton.tsx`). Die Wahl gilt je Spiel und Gerät (`useBoard3D`, derselbe Speicher wie beim Schach-3D-Brett), 2D bleibt Standard.
  - Nicht am Tisch-Bildschirm und nicht in der Hand-Ansicht.
  - Am Handy nur im Querformat (`knsLayout`); im Hochformat bleibt das flache Spielfeld.
- **Welche Spiele:** jedes mit `packages/games/<id>/src/tisch.ts`. Die Web-App findet sie über `import.meta.glob` (`table3d/tables.ts`) und lädt den Tisch erst beim Einschalten. Ein neues Spiel mit `tisch.ts` bekommt den 3D-Modus also von selbst. Schach behält sein eigenes 3D-Brett (`schach3d`, #710).
- **Ansicht** (`table3d/Table3D.tsx`, nachgeladen, 19 KB plus three.js): `TableView` aus `tisch3d` mit einem Web-Gastgeber.
  - Greifen: Der Stein folgt dem Zeiger auf einer gedachten Ebene. Loslassen rastet ein, und ohne Bewegung zählt der Klick.
  - Knöpfe aus einer Canvas-Textur, eine einfache Schale, kein Umwerfen.
- **Tischblick:** Rechte Maustaste bzw. zwei Finger drehen, Rad bzw. Spreizen zoomt, Doppelklick oder ⟲ stellt zurück. Der Bildausschnitt richtet sich nach dem Inhalt (`framingFor`): Flache Bretter werden schräg von oben gezeigt, ein Gestell von vorn. Hat die Kulisse einen eigenen Blick (Marktplatz, #1498), gilt dieser samt Grenzen fürs Drehen und Zoomen; Kulissen und ihre Zuordnung je Tischart: `docs/grafik/kulisse-entwerfen.md`.
- **Steuerkreuz und Tastatur:** räumlicher Fokus in `tisch3d` (`stepFocus` in `layout.ts`, weißer Ring). Pfeile springen zum nächsten Ziel in der Richtung; der erste Druck landet am Ziel nächst dem eigenen Platz. A bzw. Eingabe tippt an, B bzw. Escape hebt die Auswahl auf.
- **Bildschirmleser:** unsichtbare Zugliste mit den Zugtexten (`describeMove`) im 3D-Tisch.
- **Rauchtest:** Jedes Spiel mit `tisch.ts` startet zusätzlich im Querformat in 3D. Geprüft wird: Bild da, Zugliste, Zug per Pfeiltaste und Eingabe, kein waagerechtes Rollen. Im Hochformat darf kein 3D erscheinen.
- **Geprüft:** in Chromium (Software-Grafik), alle drei Spiele gegen Bots. Klick, Tastatur und Ziehen setzen jeweils.
- **Offen:** Die Bildrate an einem echten Mittelklasse-Handy im Querformat (Ziel 60 Bilder/s) ist nicht gemessen; das muss Cornelius am Gerät ansehen. Online ist nur über dieselbe `Play.tsx` abgedeckt, nicht eigens geprüft.

## 6c. Stand S4a (#967, 28.11.2026)

S4 ist geteilt: **S4a** bringt die Karten-Bausteine und drei Spiele mit verschiedenen Formen. **S4b** zieht die übrigen acht Kartenspiele um, dazu den VR-Kartentisch (Fächer an der Hand, Flüge, Greifen) nach `tisch3d` sowie Ansagekarten und Poker-Marken.

- **Kartenzonen** in `packages/engine/src/table/types.ts`:
  - `hand` (eigene Hand), `pile` (offene Ablage), `stock` (Nachziehstapel, Stelle 0 = ziehen), `row` (offene Reihe), `seat-hand` (Hand eines anderen Platzes, Stelle i = i-te Karte zum Ziehen).
  - Kartenobjekte `CardObject` mit `face` oder `null` für die Rückseite, dazu `seating` (Zahl der Plätze, eigener Platz).
  - Knöpfe ohne feste Lage legt die Darstellung in eine Reihe vor den eigenen Platz.
- **Kartenbilder** gemeinsam in `packages/engine/src/table/faces.ts` (`frenchFace`, `suitLabel`), bisher nur in der VR-App.
- **Spiele:**
  - `mau-mau/src/tisch.ts`: Karte antippen, beim Buben danach die Wunschfarbe; Stapel = ziehen; „Weiter“ und „Mau vergessen“ als Knöpfe.
  - `black-peter/src/tisch.ts`: Karte aus der Hand des Nachbarn antippen; „Mischen“; abgelegte Paare offen in der Mitte.
  - `elevens/src/tisch.ts`: vier Farbreihen; „Zug beenden“.
  - Vertragstests mit 2 und 4 Plätzen.
- **`tisch3d`** (`cards.tsx`): Kartenbild wie in der VR-App, Fächer, Stapel, Reihen und die Hände der anderen rund um den Tisch (`seatAngle`). Rückseiten leuchten, wenn man aus ihnen ziehen soll.
- **Web-3D:** Die drei Spiele bekommen den 3D-Modus von selbst. Die eigene Hand und die Wahlknöpfe liegen als **lesbare 2D-Leiste** unten (Grundregel „Lesbares bleibt 2D“), spielbare Karten sind umrandet. Der Blick geht zum eigenen Platz, damit der 3D-Fächer über der Leiste liegt.
- **VR-App:** Ihr Kartentisch bleibt (Fächer an der Hand, Flüge, Greifen). Für die drei Spiele kommen die Karten aber aus `tisch.ts` (`cardViewFromTable` in `apps/xr/src/scene/card-views.ts`, `CARD_TABLES` in `tables.ts`). Neu: Bei Schwarzer Peter liegen die abgelegten Paare in der Mitte.
- **Rauchtest:** Die drei Kartenspiele laufen im 3D-Teil mit. Er drückt zweimal „Pfeil hoch + Eingabe“, damit auch der Bube mit Wunschfarbe als Zug zählt.

## 6d. Stand S4b (#967, 28.11.2026)

- **Gemeinsamer Helfer** `cardGameTable` (`packages/engine/src/table/cardGame.ts`). Ein Spiel nennt aus seiner Sicht Hand, Stapel, Stich, Reihen, Kartenzahl der anderen und Marken, dazu seine Zugtexte. Der Helfer baut daraus:
  - **Kartenzüge** als Weg über die Handkarten in Handreihenfolge, bei Speed dazu der Zielstapel.
  - **Wahlknöpfe** mit dem Zugtext, wenn zu denselben Karten mehrere Züge gehören (Farbwahl, Ziel, „Eins!“).
  - **„Ausspielen“** als Abschluss, wenn ein Kartenweg Anfang eines anderen ist (eine Karte oder ein Paar beim Präsidenten, Drücken).
  - **Ziehen** über den Stapel.
  - **Knöpfe** für alle übrigen Züge (Reizen, Ansagen, Vorbehalt, Stoßen, Passen, Einsätze). Das sind die „Ansagekarten“ des Plans; ihre Texte sind die Zugtexte (`describeMove`).
- **Neue Zonen:** `trick` (Karte liegt vor dem Platz, der sie spielte; `CardObject.from`) und `chips` (Holzmarken je Platz und Pot, ohne Geldbild; die Stapelhöhe wächst logarithmisch).
- **Alle 11 Kartenspiele** haben `tisch.ts` mit Vertragstest über alle Platzzahlen: Eins!, Skat, Doppelkopf, Schafkopf, Binokel, Präsident, Speed und Poker, dazu die drei aus S4a.
- **Vertragstest beschleunigt:** Die Anfangsprüfung läuft über eine Menge statt paarweise. Das schrittweise Antippen wird an höchstens 300 Handlungen geprüft. Beim Drücken im Binokel gibt es alle Kombinationen (über tausend Züge).
- **Web-3D:**
  - Alle Kartenspiele haben den 3D-Modus.
  - Knöpfe stehen im Web nur in der 2D-Leiste (`floatingButtons={false}`). Ab acht Knöpfen zeigt die Leiste die ersten sechs und „… weitere“ (die Reizwerte im Skat).
  - Der Stich liegt in der Mitte, die Poker-Marken vor jedem Platz und als Pot.
- **VR-App:** Ihr Kartentisch liest alle 11 Kartenspiele aus `tisch.ts`, auch den Stich (`cardViewFromTable`). Reizen und Ansagen stehen dort weiter im Fenster über dem Tisch.
- **Rauchtest:** Er wartet bis zu 15 Sekunden, bis man selbst am Zug ist, weil bei Doppelkopf und Schafkopf Bots beginnen können. Alle 11 Kartenspiele sind grün.
- **Offen (S4c):**
  - Der VR-Kartentisch selbst (Fächer an der Hand, Flüge, Greifen) zieht nach `tisch3d` um.
  - In der Brille fehlen noch Poker-Marken sowie Reizen und Ansagen als Karten neben der Hand.
  - Bei Mehrkartenzügen müssen die Karten noch in Handreihenfolge gewählt werden.

## 6e. Stand S4c (#967, 28.11.2026)

- **Karten in beliebiger Reihenfolge:** `TableSpec.unordered` nennt Zonen, in denen beim Antippen nur die Menge zählt (Kartenspiele: `['hand']`).
  - `select`, `highlighted`, `nextSpots`, `actionsFrom`, `drop` und `dropTargets` nehmen die Menge als weiteren Wert; `selectionSets(spec)` liefert Vorräte und ungeordnete Zonen.
  - Der Weg bleibt aufsteigend sortiert. Eine schon gewählte Karte nochmals antippen nimmt sie heraus.
  - `cardGameTable` schließt mit „Ausspielen“ ab, sobald eine Karte in Kartenzügen verschiedener Länge vorkommt (vorsichtig und linear, auch bei über tausend Kombinationen).
  - Der Vertragstest prüft zusätzlich: Anfang aufsteigend, keine Menge Anfang einer anderen, rückwärts angetippt derselbe Zug.
- **VR-Kartentisch** (`apps/xr/src/scene/cards.tsx`): Keine eigene Zuglogik mehr.
  - Hand, Nachziehstapel, Ablagen (Speed: Karte auf den gewählten Stapel ziehen), fremde Hände (Schwarzer Peter) und Knöpfe laufen über die Auswahl des Baukastens, wie im Web-3D.
  - **Ansage-Tafeln:** Wahl, „Ausspielen“, Reizen, Ansagen, Vorbehalt und Einsätze stehen als Tafeln neben dem Fächer, bei mehr als acht seitenweise („weitere 1/11 ›“). Das Fenster über dem Tisch zeigt bei Kartenspielen keine Züge mehr.
  - **Poker-Marken** aus Holz vor jedem Platz und als Pot, mit kleiner Zahl darüber.
  - Kartenbild und Marken kommen aus `tisch3d` (`cardTexture`, `ChipStack`). Die alten Übersetzer je Spiel in `card-views.ts` (Eins!, Elf zuerst!, Französisch …) und `cardsOfMove`/`cardMoveIndexes` sind entfernt.
- **Bewusst in der VR-App geblieben:** Fächer an der Haltehand, Greifen und Werfen und die Kartenflüge hängen an der Hand- und Kopfverfolgung der Brille. Sie bleiben Gastgeber-Sache, so wie Greifen und Umwerfen bei den Brettspielen (`TableHost`).
- **Geprüft:** Tests (`tests/xr-karten.test.ts` prüft je Kartenspiel, dass jeder Zug am Tisch liegt), Vertragstests aller Kartenspiele. In der VR-App im Browser: Poker (Tafeln, Marken) und Skat (Reizen über die Tafel).
- **Nicht geprüft:** in der Quest mit Hand und Strahl, Präsident mit Mehrkartenwahl in der Brille.

## 6f. Stand S8 Drachenspiel (#971, 28.11.2026)

- **Neue Bausteine im Baukasten** (`packages/engine/src/table/types.ts`):
  - Zonen `arena` (Sockelreihe eines Platzes, Stelle i = Sockel i), `hero` (Held als Wappenschild; Stelle 0 = Angreifer oder Ziel; Leben, Rüstung, Angriff mit Rüstzeug) und `mana` (Kristalle, nur zum Ansehen).
  - Objektart `figure` (Tier mit Bild, Name, Angriff, Leben und sichtbaren Fähigkeiten `taunt`, `bubble`, `stealth`, `poison`, `frozen`, `asleep`, `building`), Handlungsart `attack`.
  - `isFigure`, `isPiece`. Der Vertragstest prüft, dass Figuren nur auf Sockeln stehen.
- **`tisch3d`** (`src/arena.tsx`, getestet in `test/arena.test.ts`):
  - Steinsockel; Tiere als aufrechte Aufsteller mit Bild, darunter Angriff (gelb) und Leben (rot, beschädigt mit hellerer Zahl).
  - Fähigkeiten sichtbar: Schild davor (Spott), Blase, halb durchsichtig (getarnt), Eisschleier, Giftperle, 💤.
  - Held als Wappenschild, Mana-Kristalle in einer Halterung.
  - Figuren und Held lassen sich greifen und auf ein Ziel ziehen. Freie Sockel leuchten als Ziel.
  - Knöpfe ohne feste Lage werden über alle Knopfgruppen durchgezählt (vorher lagen „Ausspielen“ und „Zug beenden“ übereinander). Beim Kampftisch stehen sie als Spalte links neben den Sockeln.
- **`packages/games/drachenspiel/src/tisch.ts`:**
  - Handkarte → freier Sockel (Tier) bzw. → Ziel (Zauber, Kampfschrei). Ohne Ziel (Zauber, Falle, Auftrag) endet der Weg mit „Ausspielen“.
  - Tier oder Held mit Rüstzeug → Ziel heißt angreifen.
  - Startkarten tauschen: Karten in beliebiger Reihenfolge antippen (`unordered`), dann „Fertig (gewählte tauschen)“.
  - Deckwahl, Zug beenden, Hauskraft, Wahl, Tauschen und Bau nutzen sind Knöpfe mit Zugtext.
  - Gegnerhand nur als Rückseiten.
- **Formate:** Web-3D von selbst (Knopf „3D“). In der VR-App über `TABLES` (`apps/xr/src/tables.ts`); die Spieltafel entfällt dort, das Fenster zeigt keine Züge mehr.
- **Web-3D füllt die Spielfläche** (`.bub-3d-table` mit `height: 100%` statt fester 78 vh).
- **Geprüft:**
  - Vertragstest über 6 Zufallspartien.
  - Rauchtest mit 3D-Teil.
  - Im Web-3D eine Partie gegen den Bot über 14 Züge: Deckwahl, Tauschen, Tiere ausspielen, Angriffe auf den Helden.
  - In der VR-App im Browser: Deckwahl per Klick, Kartentausch.
- **Offen:**
  - Großansicht der Karten mit Name, Werten und Regeltext. Die Karten zeigen bisher nur Bild und Kosten; in 2D gibt es die Großansicht.
  - Sprung- und Schadenszahl-Animation beim Angriff.
  - Glocke statt Knopf zum Zugende.
  - Wegwischen beim Tauschen.
  - Gemalte Wappentiere statt Emojis.
  - Online-Partie mit zwei Geräten; Quest.

## 6g. Stand S3a Steine auf Raster (#966, 28.11.2026)

S3 ist in sechs Teile geteilt (alle umgesetzt):
- **S3a** Steine auf Raster: Reversi, Gomoku, Go, Ultimate Tic-Tac-Toe
- **S3b** Figuren: Dame, Schach, Vierer-Schach, Sternhalma
- **S3c** Würfel: Würfelblock, Mäxle, Nicht ärgern!
- **S3d** Plättchen: Teiler-Duell, Grafschaft
- **S3e** Legespiele mit Mehrfach-Zügen: Domino, Wortgitter, Farbe & Form
- **S3f** Schiffe versenken, Paare, Tiefflug

Stand S3a:
- **Raster** (`GridZone`): `lines: 'points'` zieht Linien durch die Feldmitten (Go, Gomoku). `blocks` zeichnet kräftigere Linien alle n Felder (Ultimate). `lineColor`, `plate: [0, 0]` ohne Platte und `lift` erlauben ein Überlagerungsraster (die großen Zeichen gewonnener Felder bei Ultimate). Steine auf einem Raster haben 43 % der Feldgröße.
- **`tisch.ts`** für Reversi, Gomoku, Go und Ultimate Tic-Tac-Toe, mit Vertragstests:
  - Setzen heißt: Stein aus der Schale auf das Feld; Antippen genügt.
  - Go: In der Auszählung tippt man Steine an, um sie als tot zu markieren; tote Steine leuchten. Passen, Zustimmen und Weiterspielen sind Knöpfe; der Hinweis zeigt die Gefangenen.
  - Ultimate: Der Hinweis nennt das kleine Feld, in dem man spielen muss.
- **VR-App:** Die vier Spiele laufen über den Baukasten. Das alte Steinbrett (`GridBoard`) und das Ultimate-Brett sind entfernt.
- **Geprüft:** Vertragstests; im Web-3D je drei Züge mit Bild.
- **Offen:**
  - Reversi: Steine sichtbar umdrehen.
  - Go: Gefangene im Deckel.

## 6h. Stand S3b Figuren (#966, 28.11.2026)

- **Figuren im Baukasten** (`PieceLook`):
  - Schachfiguren `pawn` … `king`, Damestein `checker` (mit `crowned` als Dame), Murmel `marble`.
  - Neue Farben `blue`, `orange`, `purple`, `grey` (ausgeschiedene Spieler).
  - Gezeichnet in `tisch3d` (`ChessFigure`, Maße wie die bisherigen VR-Figuren, nach Feldgröße skaliert).
- **Bretter:**
  - Raster mit Schachbrettmuster (`checkered`) und Lücken (`holes`, Ecken beim Vierer-Schach).
  - Punktebrett als Sechseck (`shape: 'hex'`) mit Mulden (`holes`) und Figurengröße nach Punktabstand (`cell`).
- **Wege mit Wahl:** `routeActions` (`packages/engine/src/table/routes.ts`) gibt gleichen Wegen Wahlknöpfe mit dem Zugtext. Das betrifft die Umwandlung beim Schach und Vierer-Schach sowie verschiedene Sprungwege bei der Dame.
- **`tisch.ts` mit Vertragstests** (kleinste und größte Platzzahl):
  - Schach und Dame: Brett für Schwarz gedreht.
  - Vierer-Schach: so gedreht, dass die eigene Farbe vorn sitzt.
  - Sternhalma: Stern gedreht, eigene Zacke vorn.
  - Remis, Beanspruchen und Passen sind Knöpfe.
- **Web-App:** Dame, Vierer-Schach und Sternhalma bekommen den 3D-Knopf. **Schach behält dort sein eigenes 3D-Brett** (`schach3d`); sein `tisch.ts` dient der VR-App (`OWN_3D` in `table3d/tables.ts`).
- **VR-App:** Die vier Spiele laufen über den Baukasten; `ChessBoard`, `boards2.tsx` (Dame), `FourPlayerChessBoard` und `ChineseCheckersBoard` sind entfernt. Die Schachfigur für die geschlagenen Figuren am Rand (`Captured.tsx`) bleibt.
- **Knöpfe neben der Schale:** Knöpfe ohne feste Lage rücken zur Seite, wenn vorn eine Schale steht (Go: „Passen“).
- **Geprüft:** Vertragstests; Web-3D je zwei Züge mit Bild (Dame, Vierer-Schach, Sternhalma); VR-App im Browser: Schach und Go.
- **Offen:**
  - Figuren mit Charakter wie in `schach3d` auch in VR.
  - Geschlagene Figuren am Rand für die Baukasten-Spiele.

## 6i. Stand S3c Würfel (#966, 28.11.2026)

- **Würfel im Baukasten** (`DiceZone`):
  - Stelle i = Würfel i; Antippen hält bzw. gibt frei, gehaltene Würfel stehen höher.
  - `null` = unbekannt. `covered`: Ein umgedrehter Becher deckt die Würfel zu (Mäxle bei allen, die nicht gewürfelt haben).
  - `tick` löst die Rollanimation aus; das Ergebnis kommt weiter vom Server.
- **Becher** (`CupZone`): Stelle 0 = würfeln.
- **Laufbrett:** runde Platte (`shape: 'round'`), farbige Felder je Punkt (`spots`), Spielfigur `peg`, Farbe `teal`.
- **Darstellung** in `tisch3d/src/dice.tsx` (`DieMesh` mit Augen, `CupMesh`).
- **`tisch.ts` mit Vertragstests:**
  - Würfelblock: Würfel halten, Becher, 13 Kategorien als Knöpfe.
  - Mäxle: Becher deckt für die anderen zu; Ansagen, Glauben, Anzweifeln als Knöpfe.
  - Nicht ärgern!: Laufstrecke, Häuser und Ziele als Punkte; eigene Figur antippen = ziehen; die eigene Startecke liegt vorn.
- **Knöpfe ohne feste Lage:** ab fünf Knöpfen zu dritt je Reihe. Web-3D: Die Kamera fasst Würfeltische weiter.
- **VR-App:** Die drei Spiele laufen über den Baukasten; `KniffelBoard`, `MaexleBoard`, `LudoBoard`, `Die` und `RollCup` sind entfernt. Der Antipp-Test prüft den Abstand von Becher und Würfeln jetzt am Baukasten-Tisch.
- **Geprüft:** Vertragstests; Web-3D je drei Züge mit Bild; VR-App im Browser: Würfelblock, Würfeln per Klick auf den Becher.
- **Offen:**
  - Becher greifen und schütteln in VR (bisher Antippen bzw. Loslassen), Würfel mit Physik.
  - Mäxle: Becher heimlich anheben und weitergeben.
  - Nicht ärgern!: Figur auf das Zielfeld ziehen statt nur antippen.

## 6j. Stand S3d Plättchen (#966, 28.11.2026)

- **Plättchen im Baukasten** (`TileObject`): quadratisch mit Zahl oder Buchstabe, oder sechseckig mit Landschaft; der Besitzer steht als farbiger Rand darauf. Gezeichnet von `tisch3d/src/tiles.tsx`; antippen, greifen und aufs Ziel legen laufen über die Auswahl wie bei Steinen.
- **Bank** (`BenchZone`): Plättchenbank vor dem eigenen Platz, leicht aufgestellt (Markt bei Grafschaft; Bänkchen bei Wortgitter folgt in S3e).
- **Punktebrett ohne Platte** (`plate: [0, 0]`) für freie Landschaften.
- **`tisch.ts` mit Vertragstests:**
  - Teiler-Duell: Zahlenplättchen 1 bis n im Raster, nach Besitzer eingefärbt; nehmen = antippen.
  - Grafschaft: Plättchen vom Markt auf einen leuchtenden Platz legen; die Punkte des Bretts sind alle liegenden Plättchen und alle erlaubten Plätze.
- **VR-App:** Beide Spiele laufen über den Baukasten; `FactorGridBoard` und `GrafschaftBoard` sind entfernt, ebenso `Tile`, `Hex` und ein Teil der Hilfen in `boards3.tsx`. Dort bleibt nur noch Schiffe versenken.
- **Web-Kamera:** Bei einer Bank sind Bank und Brett zusammen im Bild.
- **Geprüft:** Vertragstests; Web-3D je drei Züge mit Bild.
- **Offen:** Plättchen mit Hand greifen und ablegen in VR; Bank mit Säckchen zum Ziehen.

## 6k. Stand S3e Legespiele (#966, 28.11.2026)

- **Mehrstein-Züge über Wahlknöpfe:** Ein Zug mit mehreren Plättchen (Wort, Reihe) ist kein Weg über alle Felder, sondern **erstes Plättchen auf seinen Platz** (Wortgitter: oben links; Farbe & Form: das erste des Zugs). Führen mehrere Züge über denselben Weg, folgt der Wahlknopf mit dem Zugtext (`routeActions`). So bleibt jede Auswahl eindeutig, ohne dass die Darstellung Regeln kennt.
- **Knöpfe in `tisch3d`:** Nur die gerade wählbaren Knöpfe ohne feste Lage erscheinen, bei mehr als acht seitenweise („weitere 1/n ›“). Das war für das Wortgitter nötig (am Anfang über 17 000 Züge, später meist einige Dutzend je Startfeld) und gilt für alle Baukasten-Spiele.
- **Dominostein** (`TileObject.shape: 'domino'`, `halves`): zwei Hälften mit Augen bis 6, darüber Zahlen.
- **`tisch.ts` mit Vertragstests:**
  - Wortgitter: 15 × 15 Felder, Bänkchen als Bank; erster Buchstabe aufs Startfeld; Tauschen, Passen, Abstimmung über ein Wort als Knöpfe.
  - Farbe & Form: offenes Raster wächst mit den Plättchen; erstes Plättchen aufs Feld; Tauschen und Passen als Knöpfe.
  - Domino: Kette als Schlange, Spinner-Äste und Mexican-Train-Reihen darunter, Steine als Bank; Stein auf die Kette legen, bei mehreren Enden Wahl. Der Vertragstest läuft über alle vier Varianten.
- **VR-App:** Die drei Spiele laufen über den Baukasten; `DominoBoard`, `WordGridBoard` und `ColorShapeBoard` sind entfernt. In `boards4.tsx` bleiben nur `Tile` und `Choices` für Paare finden.
- **Geprüft:** Vertragstests; Web-3D je drei Züge mit Bild.
- **Offen:**
  - Doppelsteine quer legen.
  - Wertpunkte auf den Buchstaben und Prämienfelder beim Wortgitter.
  - Wort in VR Buchstabe für Buchstabe legen statt über das Startfeld.

## 6l. Stand S3f Schiffe versenken, Paare, Tiefflug (#966, 28.11.2026)

- **Raster nebeneinander:** `GridZone.at` setzt die Mitte eines Rasters. Schiffe versenken hat zwei Meere (links eigene Flotte und Schüsse des Gegners, rechts das Meer des Gegners mit den eigenen Schüssen), Tiefflug je ein Raster pro Platz (eigenes vorn).
- **`tisch.ts` mit Vertragstests:**
  - Schiffe versenken: Schiff-Felder als Scheiben, Schüsse als Stifte (Wasser weiß, Treffer rot); schießen = Kugel aus der Schale aufs gegnerische Feld; Flotte aufstellen als Knopf.
  - Paare finden: Raster mit rotem Rücken bzw. offenem Wort oder Bild; genommene Paare sind vom Tisch; Karte antippen = aufdecken.
  - Tiefflug: Raster der Plätze, in der Mitte Stapel, Ablage und die gezogene Karte; Aufdecken, Tauschen, Umdrehen am eigenen Feld (bei mehreren Möglichkeiten Wahl); Ablegen, Fertig und Aktionen als Knöpfe.
- **VR-App:** **Alle handgebauten Bretter sind entfernt** (`boards.tsx` bis `boards5.tsx`). Es bleiben nur `scene/ChessPiece.tsx` (Figur für die geschlagenen Figuren am Rand) und die Tafel `scene/boards5.tsx` für Spiele ohne eigenen Tisch. Aufgeräumt sind auch `Tile`, `Choices` und `boardMoveIndexes`.
- **Web-Kamera:** Bei Rastern am Tischrand (Tiefflug) etwas weiter weg.
- **Damit sind alle 31 Spiele mit Brett, Karten, Würfeln oder Plättchen im Baukasten:** drei Brettspiele (S1), 11 Kartenspiele (S4), Drachenspiel (S8) und die übrigen aus S3a–S3f.
- **Offen:** Spiele ohne Tisch (Eingabe-Spiele, Quiz, Gesellschaftsspiele, Reaktionsspiele) laufen weiter über Tafel und Eingabepult; sie folgen mit S5–S7, S9 und S10.

## 6m. Stand S5 Reaktionsspiele (#968, 28.11.2026)

- **Glocke** (`BellZone`, `tisch3d/src/dice.tsx`): Messingkuppel in der Tischmitte; Stelle 0 = läuten. Sie läutet beim Antippen sofort; wer zuerst kommt, entscheidet der Server nach Eingang (Entscheidung 28.11.2026), es gibt keinen Latenz-Ausgleich.
- **`tisch.ts` mit Vertragstests:**
  - Obstglocke: vor jedem Platz der offene Stapel (oberste Karte mit den Früchten) und der verdeckte Stapel, in der Mitte die Glocke; Hinweis „Ziel: n“.
  - Kartenblitz (Ligretto): in der Mitte die Stapel nach Farbe, davor das eigene Blatt (Kartenblitz-Stapel, offene Reihe, Talon, verdeckte Hand). Karte aus Stapel, Reihe oder Talon auf einen Mittelstapel legen oder auf „Neuer Stapel“; umdrehen = Hand antippen; „Komme nicht weiter“ und „Bereit“ als Knöpfe.
  - Speed hat seinen Tisch seit S4b.
- **VR-App und Web-3D:** Beide Spiele laufen am Tisch statt auf der Tafel; im Browser bekommen sie den 3D-Knopf.
- **Rauchtest:** Fehlschläge nennen jetzt den Grund; mit `RAUCHTEST_FEHLERBILD=<Ordner>` speichert er ein Bild der Seite.
- **Offen:**
  - Beide Hände gleichzeitig bei Kartenblitz (Karte greifen und ablegen mit beiden Händen).
  - Spielstände der anderen bei Kartenblitz am Tisch.

## 6n. Stand S5b Fix gefunden! – freie Wahl im Baukasten (#968, 28.11.2026)

Cornelius hat am 28.11.2026 entschieden: Der Baukasten bekommt eine Handlung mit freier Wahl.

- **Problem:** Beim Zeigen ist auch ein falsches Symbol ein gültiger Zug (es kostet nur die Sperre), er steht aber nicht in `legalMoves`; dort steht nur der Zug mit dem richtigen Symbol.
- **Lösung:** `TableAction.set = { field, value }`. Die Handlung steht für den Zug `legalMoves[move]` mit diesem Wert (`{ ...legalMoves[move], [field]: value }`). Je Symbol gibt es eine Handlung, alle teilen sich denselben Zug. Die Auswahl (Antippen, Greifen, Fokus) bleibt unverändert.
  - Der Vertragstest prüft, dass das Feld im Zug vorkommt und der Wert eine ganze Zahl ist; mehrere Handlungen je Zug sind nur mit `set` erlaubt.
  - Web-3D und VR-App senden den veränderten Zug; die VR-App schickt ihn direkt an den Server, wenn er nicht in `legalMoves` steht.
- **`TableSpec.secretMoves`:** Die Zugtexte (`describeMove`) würden das richtige Symbol nennen („🐶 auf Platz 2“). Der Tisch gibt sie deshalb nicht aus; die Zugliste für Bildschirmleser zeigt „Zug n“.
- **Fix gefunden!** (`symbol-match/src/tisch.ts`): Die Karte, mit der verglichen wird (Mitte, bei „Heißer Kartoffel“ die eigene oberste), liegt als Kreis aus Symbolplättchen in der Mitte, ringsum die obersten Karten der Plätze. Zeigen = Symbol antippen; bei mehreren Zielen (Geschenk, Heiße Kartoffel) vorher die Karte des Platzes wählen. Test mit richtigem und falschem Symbol; Vertragstest für vier Spielarten.
- **VR-App:** Das alte Eingabepult für Fix gefunden! (`SymbolsInput`) ist entfernt.
- **Bekannt:** `legalMoves` enthält weiterhin das richtige Symbol (das war schon vorher so); ein Client, der die Züge liest, könnte es entnehmen. Der Tisch selbst verrät es nicht. Eine echte Geheimhaltung bräuchte eine Änderung am Protokoll.
- **Rauchtest:** Bei gleichbleibender Zugliste gilt ein Zug auch als ausgelöst, wenn sich die Seite ändert.

## 6o. Stand S6 Verdecktes und Gesellschaft (#969, 28.11.2026)

- **Neue Bausteine:**
  - `moveButtons` (`packages/engine/src/table/buttons.ts`): Alles ohne Ort auf dem Tisch (Weiter, Passen, Antworten, Abstimmen) wird ein Knopf mit dem Zugtext.
  - **Schild** (`SignZone`, `SignMesh`): aufrechte Tafel hinter der Tischmitte für Frage, Wort oder Hinweis; nur zum Lesen.
- **`tisch.ts` mit Vertragstests für acht Spiele:**
  - **Wer bin ich?** Die Begriffe der anderen liegen offen auf Karten über ihren Köpfen, der eigene bleibt verdeckt (steht in der Sicht nicht). Fragen, Raten, Passen und Antworten als Knöpfe.
  - **Wölfe im Schafspelz:** eigene Rollenkarte offen in der Hand, die der anderen verdeckt (offen nur, was die Sicht erlaubt). Wählen, Wählenlassen und Abstimmen heißt auf die Karte der Person zeigen; Übrige als Knöpfe.
  - **Quartett:** Trumpf mit eigener oberster Karte, Sammeln mit eigener Hand; Eigenschaft wählen und Fragen als Knöpfe.
  - **Bingo:** eigene Karte als Raster aus Plättchen, markiert in Grün; Tupfer durch Antippen; die gezogenen Einträge auf dem Schild.
  - **Galgenmännchen:** Wort mit Lücken und Fehlern auf dem Schild, die Buchstaben als Plättchen zum Antippen.
  - **Mehrheitsfrage** und **Bibel-Quiz:** Frage auf dem Schild, Antworten als Knöpfe.
  - **Verboten!** (`describe-duel`): Begriff und Sperrwörter auf dem Schild, nur für die, die ihn sehen dürfen; „Erraten!“ und „Sperrwort gefallen!“ als Knöpfe.
- **Geheimnisse:** Die Tische bauen nur aus der Sicht. Was die Sicht verbirgt, erscheint nicht (eigener Begriff, fremde Rollen, richtige Antworten).
- **Rauchtest:** Er deckt bei Hot-Seat-Spielen („… – zeigen“) den Tisch des Platzes auf.
- **Offen:** Sanduhr bei Verboten!, Karte über dem Kopf in VR (bisher in der Reihe der Plätze), Abstimmen durch Zeigen mit der Hand in VR.

## 6p. Stand S7 und S9 (#970, #972, 28.11.2026)

### S7 Eingabe-Spiele körperlich – nicht umgesetzt, mit Begründung
Zeitstrahl, Wort-Salat, Zielzahl, Rechenmauer, Enten-Rallye und Schätzmeister haben **freie Antworten** (Zahl, Wort, Reihenfolge, Rechnung). In `legalMoves` stehen nur Beispiele mit der Lösung, die Handlung „genau ein erlaubter Zug“ des Baukastens passt also nicht. Ein Versuch, ihre Objekte nur anzuzeigen und die Antwort am Eingabepult zu lassen, hat nichts gewonnen: Das Pult deckt die Tischmitte, und im Browser gäbe der 3D-Modus keinen Weg zu antworten. Die Spiele bleiben deshalb bei Eingabepult (VR) und 2D-Spiel (Browser); Fix gefunden! (S5b) und Verboten!/Wer bin ich? (S6) sind die Beispiele, wo es ging. Für „körperlich“ (Wäscheleine, Rinne, Steine stapeln) bräuchte es eine eigene Entscheidung über freie Eingaben im Baukasten (Handlung `enter` mit Wert aus Tastatur, Zahlenfeld, Reihenfolge); der Aufwand liegt bei einem eigenen Vorhaben.

### S9 Narrenhof als Narrenbühne
- **`color-sorter/src/tisch.ts`** mit Vertragstest (Umsortieren der Hand ist bewusst nicht am Tisch):
  - Die eigene Hand als Karten. **Beliebig viele in beliebiger Reihenfolge wählen** (`unordered`, wie S4c), dann „Ausspielen“ oder „Abwerfen“; bei 218 möglichen Kombinationen je Art bleibt die Auswahl eindeutig.
  - Die Narren (Mods) als Plättchen auf einem Brett vor der Mitte; der Stand (Level, Runde, Marken, Hände, Abwürfe) auf dem Schild.
  - Laden, Päckchen, Sortieren, Weiter, Verkaufen als Knöpfe mit Zugtext (mehr als acht blättern).
- **Offen:** Spielen durch Schieben auf die Bühne und Abwurf in den Korb (Greifen), Wertung als Schauspiel mit Lachmeter, Hofmarkt als Marktstand mit Paketen, Bosse als Porträts am Thron, Mehrspieler an nebeneinanderliegenden Bühnen, Mod-Texte in der Großansicht.

## 6q. Stand S10 Familien- und Handelsspiele (#973, 28.11.2026)

- **`tisch.ts` mit Vertragstests für sieben Spiele:**
  - **Drachentürme:** 8 × 8 Felder, Türme (Platz 0) und Läufer (Platz 1) in den acht Farben; Ziehen durch Greifen; der Hinweis nennt die Farbe, die gezogen werden muss; für Platz 1 gedreht.
  - **Maulwurfsgänge:** Raster aus Gangteilen (Gerade, Kurve, Abzweig als Zeichen, Rübe 🥕, Maulwurf 🐭), Hasen als Figuren, das Freiteil daneben. Erst eine Schiebestelle am Rand antippen (bei mehreren Drehungen die Wahl als Knopf), dann das Ziel des Hasen.
  - **Rübenacker:** der Hügel mit der Spirale aus 26 Feldern, Wiese und Rübe, Hasen als Figuren; Hasen antippen zum Hüpfen (bei mehreren auf einem Feld die Wahl); Karte ziehen als Knopf.
  - **Flüsterwald:** Wegenetz mit Dorf, Schloss und 13 Bäumen (Plättchen mit dem, was man dort gesehen hat), Hasen als Figuren; Ziehen, Zaubern und Melden heißt das Ziel antippen, bei mehreren Möglichkeiten die Wahl.
  - **Marktplatz:** Ring aus 36 Feldern in der Farbe der Besitzer, Spielfiguren, Kasse auf dem Schild; Bauen, Verkaufen und Verpfänden am Feld antippen, der Rest als Knöpfe.
  - **Marktstände:** die Stände als Reihen, die eigene Hand als Karten (Ware, Sterne); Karte antippen, an einen Stand legen als Knopf.
  - **Zehn Stufen:** eigene Hand, Stapel und Ablage in der Mitte, die ausgelegten Stufen als Reihen; Ziehen durch Antippen von Stapel oder Ablage, Abwerfen durch Antippen der Karte, der Rest als Knöpfe.
- **VR-App und Web-3D:** Alle sieben Spiele laufen am Tisch statt auf der Tafel.
- **Offen:** Rübenacker mit drehbarer Rübe und Maulwurf-Hügel (bisher Punkt mit Hinweis), Drachentürme in den Feldfarben, Flüsterwald mit Bäumen zum Anheben, Marktplatz mit Würfel und Betrieben als Plättchen, Zehn Stufen mit Mehrkartenauswahl für das Auslegen (bisher Knöpfe mit Zugtext).

### Stand S5 bis S10 insgesamt
Spiele mit Tisch: alle Brett-, Karten-, Würfel- und Legespiele (S3, S4), Drachenspiel (S8), Reaktionsspiele (S5), Gesellschaftsspiele (S6), Narrenhof (S9) und die sieben Familienspiele (S10). **Ohne Tisch bleiben** die Spiele mit freien Antworten (S7: Zeitstrahl, Wort-Salat, Zielzahl, Rechenmauer, Enten-Rallye, Schätzmeister, Kategorien-Sprint), die Quiz-Hüllen (#974), Wissensrad, Rekordjahr und Solitär.

## 6r. Stand Quiz-Hüllen (#974, 29.11.2026)

- `quizTable(innerTable)` (`packages/engine/src/table/quiz.ts`): Der Tisch einer Quiz-Hülle ist der Tisch des Grundspiels, darüber die offene Frage als Schild; die Antworten sind Knöpfe („A: …“). Solange eine Frage offen ist, gibt es keine Spielzüge; danach gelten die Handlungen des Grundspiels, ihre Zugnummern zeigen auf die gehüllten Züge `{ type: 'play', move }`. Die Lösung steht nur im Spielstand, nie in der Sicht oder im Tisch.
- `tisch.ts` für Quiz: Tic-Tac-Toe, Vier in einer Reihe und Schiffe versenken (je eine Zeile: `quizTable(table des Grundspiels)`). Vertragstests ohne und mit Lernstoff (`quizBot` ist bewusst nicht am Tisch), dazu ein Test, dass die Frage ohne Lösung erscheint und nach der richtigen Antwort die Züge des Grundspiels gelten.
- Browser-3D und VR-App zeigen die Hüllen mit dem Brett des Grundspiels.

## 6s. Stand Feinheiten (#1025, 29.11.2026)

Umgesetzt (alles in `packages/tisch3d` und den `tisch.ts` der Spiele, keine Regeländerung):
- **Karten mit Namen und Text:** `CardFace.caption` und `CardFace.text` zeichnen Name und Regeltext klein auf die Karte (Drachenspiel-Handkarten) – die Großansicht ohne eigenes Fenster.
- **Glocke zum Zugende:** Drachenspiel setzt „Zug beenden“ als Glocke (`bell`-Zone) rechts neben die Sockel statt als Knopf.
- **Schadenszahlen:** `ChangePop` in `arena.tsx` lässt über Figuren und Helden jede Änderung des Lebens als Zahl aufsteigen (rot Schaden, grün Heilung).
- **Wenden:** `Flip` in `TableView.tsx` dreht jeden Stein bei Farbwechsel (Reversi, auch Go); dafür tragen Reversi- und Go-Steine nun eine feste Kennung je Feld.
- **Go-Deckel:** `SupplyZone.style: 'lid'` mit `count` zeigt die gefangenen Steine im Deckel neben dem Brett.
- **Mäxle:** `DiceZone.peek` – die eigenen Würfel liegen unter dem Becher, Antippen hebt ihn heimlich an (nur auf diesem Gerät), nach einigen Sekunden schließt er sich.
- **Narren-Plättchen:** `TileObject.description` liefert Name und Wirkung für Bildschirmleser und Hover.

Noch offen (bleibt in #1025): Schiffe selbst aufstellen mit Sichtschutz (braucht die Handlung „Eingabe“, siehe #1024), Würfel-Physik und Becher greifen/schütteln in VR, Angriffssprung und gemalte Wappentiere im Drachenspiel, Wegwischen beim Tauschen, die Gesten der Narrenbühne (Schieben, Korb, Lachmeter, Hofmarkt, Boss-Porträts, Mehrspieler-Bühnen), Doppelsteine quer, Prämienfelder, Tiefflug-Raster drehen, Kartenblitz mit beiden Händen.

## 6t. Stand S7 teilweise und weitere Feinheiten (#1024, #1025, 29.11.2026)

- **Freie Eingabe (`EntryZone`, Handlung `enter`):** `entryTable` (`packages/engine/src/table/entry.ts`) baut Schild mit Frage, eine Eingabe (`number`, `text`, `order`) und die übrigen Züge als Knöpfe. Der Wert geht als `TableAction.set` (jetzt `number | string | number[]`) in den Zug. Das Web-3D zeigt die Eingabe als Leiste unter dem Tisch (`EntryBar` in `Table3D.tsx`). Umgesetzt für **Schätzmeister** (Zahl), **Zeitstrahl** (Reihenfolge antippen), **Wort-Salat** (Wort) und **Enten-Rallye** (Zahl oder Auswahlzahlen als Knöpfe mit `set`; Bruchaufgaben bleiben im 2D-Spiel), **Rechenmauer** (`numbers`), **Zielzahl** (`calc`, Wert `{ steps, finalIndex }` über `set.field: '*'` und `withSet`) und **Kategorien-Sprint** (`texts`, ein Feld je Kategorie). Die Beispielzüge dieser Spiele verraten die Lösung: sie tragen `redactMove` (Protokoll 2) und gehen online ohne Antwort hinaus; `tableContractChecks` bekommt dafür `offTable` für die übrigen Beispielzüge.
- **Die VR-App behält für diese Spiele ihr Eingabepult** (`input-spec.ts`); sie haben dort keinen Tisch (`TABLES` ohne Eintrag).
- **Wortgitter:** Buchstabenpunkte in der Ecke (`TileObject.points`) und Prämienfelder als gefärbte Felder (`GridZone.tints`).
- **Kartenblitz:** Spielstände aller Plätze als Schild.
- **Schiffe selbst aufstellen:** Eingabeart `fleet` (Web-3D): Meer als Feldraster, längstes Schiff zuerst, waagerecht oder senkrecht, Berührverbot wird in der Leiste geprüft; der Knopf „zufällig“ bleibt. Die Leisten (Eingabe und Hand) stehen jetzt übereinander (`.bub-3d-bars`). In Hüllen (Quiz) gilt `set` für den gehüllten Zug über den Pfad `move.<Feld>` (`withSet`).
- **Narrenbühne:** Ausspielen und Abwerfen sind jetzt eine grüne Bühne und ein Korb (Deckel mit `SupplyZone.color`, Ziel als Punkt) statt Knöpfe: Karten wählen, dann auf die Bühne bzw. in den Korb setzen (in der Brille: loslassen darüber).
- **Narrenhof, mehr:** Lachmeter als Messbalken (`MeterZone`: Punkte gegen das Ziel, leuchtet ab dem Ziel), der Boss der Runde als Plättchen mit Beschreibung, der Hofmarkt als Reihe von Angebotsplättchen (Preis in der Ecke, Antippen kauft; Verkaufen und Umstellen bleiben Knöpfe). Test `tisch-markt.test.ts` erzwingt den Ladenzustand, weil Zufallspartien ihn kaum erreichen.
- **Schach (VR):** geschlagene Figuren liegen am Rand (Anfangsbestand minus Brett, Umwandlungen nicht als geschlagen gezählt, höchstens 15 je Seite).
- **Dame:** geschlagene Steine liegen am Rand (Anfangszahl minus Steine auf dem Brett, höchstens 12 je Seite). **Domino:** Doppelsteine liegen quer (`TileObject.across`).

**Bruchaufgaben der Enten-Rallye (3.12.2026, #1024):** Eingabeart `fraction` (`EntryZone.mode`, `parseFractionEntry` in `entry.ts`); der Wert `{ value, den? }` geht über `set.field` `*` in den Zug, im Web-3D als Feld „Bruch, z. B. 5/12“.

**Weiterhin offen (braucht Test in der Brille oder eigene Gestaltung):** die körperlichen Fassungen (Wäscheleine, Rinne, Steine stapeln, Schätzglas); Greifen und Schütteln des Bechers mit Würfelphysik in VR; Angriffssprung, gemalte Wappentiere und Wegwischen im Drachenspiel; Narrenbühne: gemalte Boss-Porträts, Mehrspieler-Bühnen; Rübenacker mit drehbarer Rübe, Flüsterwald mit anhebbaren Bäumen, Marktplatz mit Würfel und Betrieben als Plättchen; geschlagene Figuren am Rand bei Vierer-Schach (Dame und Schach sind fertig); Figuren mit Charakter in VR; Wort Buchstabe für Buchstabe legen; Sanduhr bei Verboten!; beide Hände beim Kartenblitz; Nicht ärgern!: Figur auf das Ziel ziehen.

## 6u. Stand Kenney-Modelle für Plättchen (#1851, 20.12.2026)

`TileObject.model?: TileModelPart[]` (`packages/engine/src/table/types.ts`) hängt einem Plättchen Teile eines Kenney-Modells an (`kit`, `model`, `rotY` in 60°-Schritten, `offset` in Plättchenbreiten; Liste für Grund plus Aufsatz). `tisch3d/src/tiles.tsx` zeichnet solche Sechsecke über `@brett-und-blatt/kenney3d` auf einer Grundplatte in Besitzerfarbe; ohne `model` bleibt alles wie bisher, 2D und VR ignorieren das Feld, und tisch3d kennt keine Spiel-ids. Erstes Spiel: Grafschaft (`docs/spiele/grafschaft.md`).

## 7. Entscheidungen (Cornelius, 28.11.2026)

| Frage | Entscheidung |
| --- | --- |
| Umbau | **Ganz umbauen:** Die handgebauten VR-Bretter werden durch den Tisch-Baukasten ersetzt, Spiel für Spiel; jedes Spiel bekommt so alle Formate. |
| 3D-Modus der Web-App | **Umschalter „2D \| 3D“ je Spiel, 2D bleibt Standard** (gemerkt je Spiel und Gerät). |
| Reihenfolge | **Baukasten zuerst:** S1 → S2 → S4 → S8 → S3 → S5/S6 → S9 → S7/S10; die Quiz-Hüllen als kleiner Schritt jederzeit. |
| Echtzeit-Spiele | **Wie heute: Der Server entscheidet nach Eingang**, kein Latenz-Ausgleich. |
