# Musik-Lernpakete nach dem Bildungsplan Baden-Württemberg (Gymnasium und Sekundarstufe I, Klasse 5–10)

Stand: 21.12.2026. Gebaut und fachlich gegengelesen: ein Grundstock von 5 Paketen unter `content/musik/` (22.12.2026), die übrigen Pakete dieses Plans stehen noch aus. Schwerpunkt ist der Bereich „Musik verstehen“ (Musiklehre, Hören, Instrumente, Formen, Stile). Die Lernarten stehen in [Weitere Fächer, Abschnitt 3.7](lernen-weitere-faecher-recherche.md).

## 1. Quelle und Stand

Alles am 21.12.2026 abgerufen.

- **Gymnasium, Musik, V3.0** („Überarbeitete Fassung vom 21. Mai 2026“): `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_MUS(V3.0)`. Gliederung: 3.1 Klassen 5/6, 3.2 Klassen 7/8, 3.3 Klassen 9/10, 3.4 Klasse 11, 3.5 Klassen 12/13. Gelesen: Kapitel 3.1–3.3 vollständig mit Hinweisen, dazu die Leitgedanken in Auszügen (1.2, 1.4.1).
- **Sek I, Musik, Fassung Bildungsplan 2016** (eine V3.0 gibt es nicht: `…SEK1_MUS(V3.0)` liefert 404): `https://www.bildungsplaene-bw.de/,Lde/BP2016BW_ALLG_SEK1_MUS_IK_<5-6|7-8-9|10>_<01|02|03>`. Jede Teilkompetenz in den Spalten G, M, E. Gelesen: alle neun Unterseiten (die Kompetenztexte vollständig). Ein genaues Datum der Fassung nennen die gelesenen Seiten nicht. Die Adressen mit `.V2` zeigen bei den Unterseiten nur die Navigation.
- **Gültigkeit** (Seite „Inkrafttreten“, `https://www.bildungsplaene-bw.de/32504784`): Gymnasium V3.0 Musik gilt ab 1.8.2026 für alle, die 2026/27 in Klasse 5, 6 oder 7 eintreten; für vorher in Klasse 7 Eingetretene gilt die Fassung von 2016 weiter. Die alte Gymnasialfassung wurde für diesen Plan **nicht** verglichen. Für Sek I führt die Seite keinen neuen Eintrag zu Musik.
- **Nicht gelesen:** prozessbezogene Kompetenzen im Einzelnen, Operatoren, Anhänge, Klasse 11 und Kursstufe (nur überflogen bzw. per Wortsuche), Profilfach Musik, Beispielcurricula.
- **Wichtig:** **Quintenzirkel** kommt in den Klassen 5–10 beider Pläne nicht vor. **Fuge** steht beim Gymnasium nur als Hinweis in der Kursstufe (3.5, Klassen 12/13), **Sonatenhauptsatz** wird nirgends genannt (Klasse 11 nennt Sonaten und Sinfonien der Klassik), ebenso wenig Intervallumkehrung, Kirchentonarten und eine Epochenfolge. Sie stehen unten nur als gekennzeichneter **Zusatz**.
- Der Plan nennt keine Werkliste und keine Komponistennamen. Alle Namen und Werke in den Paketen sind eigene Auswahl.

## 2. Regeln für die Pakete

- **Eine gemeinsame Reihe** für Gymnasium und Sek I: `content/musik/kl<n>/<nn>-<thema>/`. Je Notiztyp eine Datei (`fragen.txt`, `begriffe.txt`, `paare.txt`, `merkkaesten.txt`, `vorlagen.txt`, `ereignisse.txt`, `profile.txt`).
- **Schlagwörter je Notiz:** `fach::musik`, `klasse::<n>`, `niveau::g|m|e` (mehrere möglich). Zusätze außerhalb des Plans bekommen `zusatz::ausblick`.
- **Stapel:** `Brett & Blatt::Musik::<Thema>`. **guid:** `bub:musik:kl<n>-<nn>:<art>-<kennung>`.
- **Klassenaufteilung** (eigene Aufteilung, nicht amtlich): Gym 5/6, 7/8, 9/10 und Sek I 5/6, 7/8/9, 10 werden auf Klasse 5–10 verteilt. Jeder Begriff steht in **genau einer** Klasse, und zwar in der, in der ihn der früheste der beiden Pläne nennen darf. Das Niveau-Schlagwort sagt, für wen der Plan ihn verlangt. Beispiel: Die Synkope nennt das Gymnasium schon in 5/6, Sek M erst in 7–9; sie liegt in Klasse 6 mit `niveau::m` und `niveau::e`.
- **Ohne Niveauangabe in den Tabellen** heißt: `g`, `m`, `e`.
- **Deutsche Tonnamen:** C D E F G A H, B für das erniedrigte H, Cis/Des usw.; Oktavlagen g, c', c'', c'''. Getippte Antworten brauchen Aliasse (z. B. „fis“, „Fis“).
- **Urheberrecht:** keine Liedtexte, keine geschützten Melodien, keine Verlagsnotenbilder, keine Tonaufnahmen ohne klare Lizenz. Melodiebeispiele nur selbst erfunden oder gemeinfrei (Komposition), erzeugt im Code.
- **Alt-Texte** beschreiben die Lage („Viertelnote auf der zweiten Linie“), nie die Lösung.

## 3. Bestand im Repo

| Datei | Inhalt zu Musik | Nutzen |
|---|---|---|
| `content/kompendium/kunst.txt` | etwa 30 Quizfragen zu Musik zwischen Kunst- und Deutschfragen, u. a. `bub:kompendium:kunst-026…031, 063…067, 097…105, 134…138, 179…184`, `bub:wissensrad:64, 68, 78`, einzelne `otdb`-Fragen | Fundgrube für Instrumente, Komponisten, Tempo, Dynamik; Schlagwörter ergänzen oder als neue Fragen mit eigener guid in Pakete übernehmen |
| `content/wortspiele/wer-bin-ich.txt`, `kategorien.txt` | einzelne Treffer zu Musik (nicht durchgesehen) | höchstens Nebennutzen |

Ein Ordner `content/musik/` fehlt. Es gibt weder Notenbild noch Ton für Lernstoff. `packages/engine/src/math/figures.ts` erzeugt SVG-Bilder aus **rein numerischen** Argumenten; das ist die Grundlage für Abschnitt 5.

## 4. Themenplan

Plan-Kapitel: „G 3.1.2(1)“ = Gymnasium, Kapitel 3.1.2, Teilkompetenz 1; „S“ = Sek I. „fig:“ verweist auf die Figuren in Abschnitt 5.

### Klasse 5

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl5/01-notenwerte-takt` | Noten, Pausen, Takt | G 3.1.2(1)(2) / S 3.1.2(1)(2) | Ganze, Halbe, Viertel, Achtel und ihre Pausen; Wertverhältnisse; 4/4- und 3/4-Takt, Taktstrich, Taktangabe, Zählzeit; Puls, Metrum, Takt unterscheiden | alle | choice, pair, task, term | fig: `wert`, `takt` mit Ton |
| `kl5/02-toene-violinschluessel` | Tonnamen im Violinschlüssel | G 3.1.2(3) / S 3.1.2(3) | Notensystem, Linien und Zwischenräume, Violinschlüssel, Stammtöne über zwei Oktaven, Hilfslinien, Kreuz, Be, Auflösungszeichen, Tonnamen mit -is/-es, Klaviatur | g–h unter c' und hohe Lage bis c''' nur e | task, choice, pair | fig: `noten`, `klaviatur` |
| `kl5/03-instrumente` | Instrumentenfamilien | G 3.1.2(8) / S 3.1.2(8) | Saiteninstrumente (Streich-, Zupf-, Schlagsaiten), Holz- und Blechblasinstrumente, Schlaginstrumente, Tasteninstrumente als eigene Einordnung; Tonerzeugung (streichen, zupfen, anblasen, schlagen); Spielweise, Klangfarbe | alle | choice, pair, term, profile, hotspot | Instrumentenzeichnungen, Tafeln |
| `kl5/04-liedaufbau` | Aufbau von Liedern | G 3.1.2(7) / S 3.1.2(7) | Wiederholung, Veränderung, Kontrast, A-B-A-Form, Strophe, Refrain, Intro, Bridge, Outro, Phrase, Buchstabenkürzel; Kanon (gemeinsames Singen 3.1.1(1)) | Phrase nur e | choice, term, pair, cloze | fig: `form` |
| `kl5/05-laut-schnell` | Dynamik, Tempo, Klangfarbe | G 3.1.2(5)(6) / S 3.1.2(5)(6) | pp, p, mp, mf, f, ff, crescendo, decrescendo; Largo/Adagio, Andante, Allegro, ritardando, accelerando; Klangfarbe; Wirkung in einfachen Worten | pp/ff, mp, accelerando sind eigene Ergänzungen | pair, choice, term | fig: `zeichen`, Ton: laut/leise, langsam/schnell |
| `kl5/06-komponisten` | Komponisten und ihre Lebenswelt | G 3.1.2(9) / S 3.1.2(9) | 8–10 Persönlichkeiten aus Geschichte und Gegenwart (eigene Auswahl, z. B. Bach, Händel, Mozart, Beethoven, Clara Schumann, Fanny Hensel, Florence Price, Filmkomponisten von heute): Zeit, Ort, Beruf, Arbeitsbedingungen, bekannte Werke | Vergleichen m, e; Einordnen e | profile, event, choice, pair | gemeinfreie Porträts optional |

### Klasse 6

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl6/01-rhythmus-mehr` | Sechzehntel, Punktierung, Triole, neue Takte | G 3.1.2(1)(2) / S 3.1.2(1)(2) | Sechzehntel, punktierte Noten, Triole, Synkope; 6/8- und 2/4-Takt; Takte ergänzen, Taktart erkennen, Rhythmen hören | Sechzehntel, Punktierung, 6/8: m, e; Triole, 2/4: e; Synkope: m, e | task, choice, term | fig: `takt`, `wert` mit Ton |
| `kl6/02-tonleitern` | Tonleitern und Tongeschlecht | G 3.1.2(4)(5) / S 3.1.2(4) | Ganz- und Halbtonschritt, Grundton, Dur- und Molltonleiter (natürlich), Bauplan der Halbtonschritte, Pentatonik, Tongeschlecht hören; harmonisches und melodisches Moll als Zusatz | Pentatonik m, e; Tongeschlecht hören e | task, choice, term | fig: `tonleiter`, `klaviatur`, Hören Dur/Moll |
| `kl6/03-intervalle-dreiklaenge` | Intervalle und Dreiklänge | G 3.1.2(4) / S 3.1.2(4) | Prime bis Oktave, grobe Bestimmung (Stufenzahl) und feine (rein, groß, klein), Konsonanz und Dissonanz, Dur- und Molldreiklang, Grundton, Terz, Quinte | Gym/Sek E in 5/6; Sek M laut 7–9 (`m`, `e`) | task, choice, pair | fig: `intervall`, `akkord`, Hörfragen |
| `kl6/04-rondo-und-vortrag` | Rondo, Motiv, Artikulation, Ensembles erkennen | G 3.1.2(5)(7)(8) / S 3.1.2(5)(7)(8) | Rondo (A-B-A-C-A, Ritornell-Gedanke in Alltagsworten), Motiv; legato, staccato, Artikulation; einfache Ensembles (Orchester, Band, Chor) | Rondo m, e; Motiv, Artikulation, Ensembles e | choice, term, pair | fig: `form`, `zeichen` |
| `kl6/05-musik-um-uns` | Musik im Alltag und in Medien | G 3.1.3(3)–(5) / S 3.1.3(3)–(5) | Lieder und Tänze verschiedener Kulturen und Zeiten vergleichen; Orte und Berufe der Musik; Medien zur Musiknutzung, Chancen und Gefahren (Lautstärke, Kosten, Daten) | alle | choice, pair, term | keine |

### Klasse 7

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl7/01-stimme-klang` | Stimme und Klangerzeugung | G 3.2.2(1) / S 3.2.2(1) | Atmung, Zwerchfell, Kehlkopf, Stimmlippen, Resonanzräume; Sopran, Mezzosopran, Alt, Tenor, Bariton, Bass (Stimmlagen: eigene Ergänzung); Klangerzeuger und Resonanzkörper; Naturtonreihe; Beatboxing | Naturtonreihe e | choice, term, pair, hotspot, cloze | Tafeln Stimmapparat, Geige; Naturtonreihe mit Ton |
| `kl7/02-besetzungen` | Vokale und instrumentale Ensembles | G 3.2.2(2) / S 3.2.2(2) | Sologesang, Vokalensemble, Chor, Streichquartett, Sinfonieorchester (Sitzordnung, Dirigent), Jazzcombo, Big Band, Rockband; typische Besetzung je Ensemble | Streichquartett m, e; Vokalensemble, Jazzcombo e | choice, pair, profile, hotspot | Tafel Orchesteraufstellung |
| `kl7/03-beat-metrum` | Beat, Offbeat, gerade und ungerade Takte | G 3.2.2(3), 3.2.1(3) / S 3.2.2(3), 3.2.1(3) | Beat, Offbeat, gerade und ungerade Taktarten, Riff, Call & Response, Improvisation, Begleitung (Bassstimme, Bordun, Rhythmus-Pattern) | alle | task, choice, term | fig: `takt`, Hörfragen Offbeat |
| `kl7/04-partitur` | Mehrstimmigkeit lesen | G 3.2.2(5) / S 3.2.2(5) | Melodie, Begleitung, Partitur, Rhythmuspartitur, Klavierauszug, Besetzungswechsel, Homofonie, Polyfonie | Partitur m, e; Homofonie, Polyfonie e | choice, term, pair | fig: `satz`, Hören homofon/polyfon |
| `kl7/05-musik-im-leben` | Gebrauch und Wirkung | G 3.2.3(3) / S 3.2.3(3) | Hörgewohnheiten, Musik und Gesundheit (Lärm, Gehörschutz, Stimme schonen), Tanzmusik, Werbemusik, Musik und Politik, Funktionen (Kult, Arbeit, Unterhaltung) | alle | choice, term, pair, estimate | keine |

### Klasse 8

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl8/01-bassschluessel` | Töne im Bassschlüssel | G 3.2.2(3) / S 3.2.2(3) | F-Schlüssel, Stammtöne und Versetzungszeichen im Bassschlüssel, Anschluss an das c' | e | task, choice | fig: `noten`, `klaviatur` |
| `kl8/02-tonarten-blues` | Paralleltonarten und Blues-Pentatonik | G 3.2.2(3) / S 3.2.2(3) | Dur, Moll, parallele Molltonart (kleine Terz tiefer), Vorzeichen am Zeilenanfang, Blues-Pentatonik. **Zusatz:** Quintenzirkel | e; Zusatz mit `zusatz::ausblick` | task, choice, pair, term | fig: `tonleiter`, `vorzeichen`, `quintenzirkel` |
| `kl8/03-harmonik` | Akkorde und Kadenz | G 3.2.2(3) / S 3.2.2(3) | Dur- und Mollakkord über Akkordsymbole (C, Am), Stufen I, IV, V, Tonika, Subdominante, Dominante, Kadenz, Dominantseptakkord. **Zusatz:** Umkehrungen | Akkorde m, e; Funktionen, Kadenz, D7 e | task, choice, term | fig: `akkord`, `kadenz` mit Ton |
| `kl8/04-musiktheater-ballade` | Oper, Musical, Ballade | G 3.2.2(7) / S 3.2.2(7) | Oper, Musical, Ouvertüre, Arie, Rezitativ, Finale, Libretto (eigene Ergänzung), Ballade, Wort-Ton-Verhältnis | G: nur Oper/Musical; Ouvertüre, Finale m; Arie, Rezitativ m, e; Ballade e | choice, term, pair, profile | keine |
| `kl8/05-programmmusik` | Musik erzählt | G 3.2.2(4)(8), 3.2.1(6) / S 3.2.2(4)(8) | Programmmusik, außermusikalische Inhalte, Tier- und Naturnachahmung, Parameter als Gestaltungsmittel (Rhythmus, Melodie, Dynamik, Artikulation, Instrumentierung, Form); gemeinfreie Werkbeispiele (eigene Auswahl: Vivaldi, Smetana, Saint-Saëns, Mussorgski) | Artikulation e | choice, profile, pair | eigene Kurzmotive mit Ton |

### Klasse 9

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl9/01-rock-pop` | Geschichte der Rock- und Popmusik | G 3.2.2(6) / S 3.2.2(6) | Rhythm & Blues, Rock ’n’ Roll, Beat, Soul, Punk, Hip-Hop, Techno, heutige Stile (Auswahl über R&B und Rock ’n’ Roll hinaus ist eigene Ergänzung), Bandinstrumente, Studio | Entwicklung e; Stile m, e | event, choice, term, pair, profile | Zeitleiste |
| `kl9/02-identitaet-recht` | Identität, Gesellschaft, Markt, Recht | G 3.2.3(4)(5) / S 3.2.3(4)(5) | Fangesang, Hymnen, Jugendkulturen, Abgrenzung und Solidarität; Vermarktung, Streaming, Urheberrecht, Kopieren, Veröffentlichen, Datenschutz, Jugendmedienschutz | alle; Tiefe nach Niveau | choice, term, cloze | keine |
| `kl9/03-zeiten-der-musik` | Entstehungszeit von Musik | G 3.2.3(6) / S 3.2.3(6) | Barock, Klassik, Romantik, 20./21. Jahrhundert mit Merkmalen, Personen und Umfeld (die Epochenfolge selbst ist eigene Ergänzung, der Plan spricht nur von Entstehungszeit) | alle | event, choice, pair, estimate | Zeitleiste |
| `kl9/04-concerto` | Barockes Concerto | G 3.3.1(6), 3.3.2(2), 3.3.3(6) / – | Concerto grosso und Solokonzert, Solo/Tutti, Ritornell, Sequenz, Variation, Besetzung, Tongebung, Notation und Verzierung beim Spielen | e (nur Gymnasium) | choice, term, pair, profile | fig: `form`, Hören Sequenz |

### Klasse 10

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl10/01-kunstlied-popsong` | Lied der Romantik und heutiger Song | G 3.3.2(3), 3.3.3(7) / S 3.3.2(1), 3.3.3(3) | Kunstlied, Klavierbegleitung, Strophen- und durchkomponiertes Lied (eigene Ergänzung), Songform, Klang/Sound, Wort-Ton-Verhältnis (bestätigend, kontrastierend, vorwegnehmend, kommentierend); Schubert, Schumann | Form m, e; Wirkung und Sound e | choice, term, pair, profile | fig: `form` |
| `kl10/02-filmmusik-funktional` | Filmmusik und funktionale Musik | G 3.3.2(4), 3.3.3(8) / S 3.3.2(2), 3.3.3(4) | Leitmotiv-Technik, Mood-Technik, Mickey-Mousing, Underscoring (eigene Ergänzung), On-/Off-Screen, Musik in der Werbung | Techniknamen e; g, m: Wirkung | term, choice, pair | eigene Motive mit Ton |
| `kl10/03-blues-jazz` | Vom Blues zum Jazz | G 3.3.2(2)(4) / S 3.3.2(4) | Worksong, Blues, 12-taktiges Schema, Blue Notes (Skala aus kl8), Swing als binär/ternär, Hot Intonation, Scat, Chorus, Stile New Orleans, Swing, Bebop (eigene Ergänzung) | alle; ternär e | choice, term, event, pair, task | fig: `takt`, `tonleiter`, Hören gerade/swing |
| `kl10/04-neue-musik` | Neue Musik | (G erst 3.4.2(2)) / S 3.3.2(5) | Collage, Cluster, grafische Notation, serielle Musik, Aleatorik, Klangflächen, Minimal Music, ungewöhnliche Instrumente, Alltagsklänge, Konzeptmusik, instrumentales und vokales Theater | alle (Sek I) | term, choice, pair | grafische Notation als Tafel, Hören Cluster |
| `kl10/05-glaube-politik-kulturen` | Religiöse und politische Musik der Kulturen | (G 3.3.1(1) nur gestaltend) / S 3.3.2(3), 3.3.3(5) | Musik in Judentum, Christentum, Islam, Hinduismus, Buddhismus; Protestlied, Hymne; afrikanische, orientalische, südamerikanische Musik: Klang, Rhythmus, Melodie, Harmonie | Melodie m, e; Harmonie e | choice, term, pair, profile | Instrumentenzeichnungen |
| `kl10/06-ausblick-formen` (optional) | **Zusatz:** Fuge und Sonatenhauptsatz | außerhalb (G: Sonaten Klasse 11, Fuge Kursstufe) | Fuge (Thema, Comes, Engführung), Sonatenhauptsatz (Exposition, Durchführung, Reprise, Coda), Sinfonie | `zusatz::ausblick`, e | term, choice, pair | fig: `form` |

**Summe:** Klasse 5: 6, Klasse 6: 5, Klasse 7: 5, Klasse 8: 5, Klasse 9: 4, Klasse 10: 5 (+1 Zusatz), zusammen 30 (+1).

## 5. Werkzeug- und Bildwünsche

### 5.1 Grundlage

Ein Modul `packages/engine/src/music/` mit Figuren nach dem Muster von `math/figures.ts` (Aufruf mit Zahlen, Code `figur:<name>(…)`, `check`/`draw`/`alt`) und zusätzlich `sound(args)`: eine Liste `{ midi, beginn, dauer, stärke }`, abgespielt über Web Audio (ein weicher synthetischer Klang, Klick für Rhythmus; keine Klangdateien). Bild und Ton kommen so aus demselben Code und widersprechen sich nie. Notenzeichen (Schlüssel, Köpfe, Fähnchen, Pausen, Vorzeichen) als eigene SVG-Pfade, keine Notenschrift-Fonts ohne Lizenzprüfung.

Gemeinsame Kodierung:

- **`stufe`**: diatonische Stufe relativ zu c' (c' = 0, d' = 1, h = −1, g = −3, c'' = 7, c''' = 14; Bass bis etwa −14).
- **`vz`**: −1 Be, 0 ohne, 1 Kreuz, 2 Auflösungszeichen.
- **`schl`**: 1 Violin-, 2 Bassschlüssel.
- **`dauer`**: 1, 2, 4, 8, 16; punktiert +0,5 (4,5); Pause negativ (−4); Triolenachtel 12.
- **`modus`** (letztes oder erstes Argument, fest je Figur): 0 Bild und Ton, 1 nur Bild, 2 nur Ton (nur Abspielknopf, für Hörfragen).

### 5.2 Figuren

| Figur | Parameter | Zeigt und spielt | Pakete |
|---|---|---|---|
| `noten` | `modus; schl; stufe1; vz1; …` (1–8 Töne) | System mit Schlüssel und Viertelnoten, Hilfslinien | kl5/02, kl8/01 |
| `wert` | `dauer` | einzelnes Noten- oder Pausenzeichen | kl5/01, kl6/01 |
| `takt` | `modus; zähler; nenner; tempo; dauer1; …` (bis 24); `zähler = 0` blendet die Taktangabe aus | einlinige Rhythmuszeile mit Taktstrichen, Balken, Triolenklammer; Klick mit Betonung | kl5/01, kl6/01, kl7/03, kl10/03 |
| `tonleiter` | `modus; schl; grundstufe; grundvz; art; richtung; marke` mit art 1 Dur, 2 Moll natürlich, 3 harmonisch, 4 melodisch, 5 Dur-Pentatonik, 6 Moll-Pentatonik, 7 Blues, 8 chromatisch; marke 1 zeigt Halbtonbögen | Skala als Noten | kl6/02, kl8/02, kl10/03 |
| `intervall` | `modus; schl; stufe; vz; zahl (1–8); art (0 rein, 1 groß, −1 klein, 2 übermäßig, −2 vermindert); lage (0 nacheinander, 1 zusammen, 2 abwärts)` | zwei Noten | kl6/03 |
| `akkord` | `modus; schl; stufe; vz; art (1 Dur, 2 Moll, 3 vermindert, 4 übermäßig, 5 Dominantsept); umkehrung (0–3)` | Akkord, erst gebrochen, dann zusammen | kl6/03, kl8/03 |
| `kadenz` | `modus; grundstufe; grundvz; geschlecht; beschriftung (0/1/2: ohne, Stufen, T S D)` | T–S–D–T, vierstimmig oder als Dreiklänge | kl8/03 |
| `vorzeichen` | `schl; anzahl (−7 bis 7)` | Schlüssel mit Generalvorzeichen | kl8/02 |
| `klaviatur` | `modus; vonMidi; bisMidi; namen (0/1); mark1; …` | Tasten mit Markierung, markierte Töne klingen | kl5/02, kl6/02, kl6/03, kl8/01 |
| `zeichen` | `nr` (fester Katalog: Schlüssel, Vorzeichen, pp–ff, Gabeln, Fermate, Wiederholung, Staccato, Bindebogen) | einzelnes Zeichen | kl5/05, kl6/04 |
| `form` | `art (1 Buchstaben, 2 Strophe/Refrain); teil1; teil2; …` | farbige Formblöcke; mit Ton optional je Teil ein eigenes Kurzmotiv | kl5/04, kl6/04, kl9/04, kl10 |
| `satz` | `modus; art (1 homofon, 2 polyfon, 3 Melodie mit Begleitung); seed` | zwei Zeilen, erzeugte Stimmen | kl7/04 |
| `naturton` | `modus; anzahl` | Naturtonreihe über C | kl7/01 |
| `quintenzirkel` | `markiert (−6 bis 6); verdeckt (0 nichts, 1 Dur, 2 Moll, 3 Vorzeichenzahl)` | Kreis (Zusatz) | kl8/02 |

### 5.3 Weitere Wünsche

- **Aufgabenvorlagen mit diesen Figuren** (`task`): Zufallswerte für Stufe, Intervall, Takt; typische Fehler (Violin-/Bassschlüssel verwechselt, um eine Linie verschoben, H/B, Vorzeichen übersehen, groß/klein). Die Vorlagensprache rechnet nur mit Zahlen; Tonnamen als Lösung brauchen eine Funktion wie `tonname(stufe; vz)`, Intervallnamen `intervallname(zahl; art)`.
- **Antwort-Werkzeuge** wie in `math/tools.ts`: `taste(von; bis)` (Ton auf der Klaviatur antippen), `notensetzen(schl; …)` (Note aufs System setzen), `taktfuellen(zähler; nenner; …)` (fehlenden Wert wählen).
- **Spiele ohne Ton:** Filter wie `LearnPicker images`, damit Hörfragen nur in Spielen mit Abspielknopf landen; online hört jedes Gerät selbst, Stummschaltung beachten.
- **Anki:** Das SVG geht wie bisher als Medium mit; Töne bräuchten beim Export erzeugte WAV-Dateien oder entfallen (Hörfragen dann nicht exportieren).
- **Hotspot-Tafeln** (im Code gezeichnet): Geige, Gitarre, Trompete, Flügel, Schlagzeug, Atem- und Stimmapparat, Orchesteraufstellung.
- **Instrumentenzeichnungen** (etwa 25 Motive) nach Stilbibel oder gemeinfrei von Commons, je Datei geprüft.

## 6. Offene Fachfragen

1. **Zusatzstoff:** Quintenzirkel, Fuge, Sonatenhauptsatz, Akkordumkehrungen, harmonisches/melodisches Moll stehen nicht im Plan für 5–10. Aufnehmen (gekennzeichnet) oder weglassen?
2. **Instrumente und Ensembles „hörend erkennen“:** Synthetische Klänge taugen dafür nicht. Echte Aufnahmen bräuchten eine freie Lizenz oder das private Klang-Repo mit Cornelius' Auswahl. Vorerst ohne Hörfragen zu Instrumenten?
3. **Klassenaufteilung:** Passt sie zum Unterricht? Sie ist nicht gegen ein Schulcurriculum geprüft. Gymnasiasten der Klassen 9/10 (und bis 2028/29 auch höhere) lernen 2026/27 noch nach der Fassung von 2016, die nicht verglichen wurde.
4. **Werk- und Komponistenauswahl** ist frei; wer legt sie fest? Vorschlag: mindestens ein Drittel Frauen und außereuropäische bzw. heutige Persönlichkeiten.
5. **Deutsche Schreibweise der Oktavlagen** (c', c'') auch beim Tippen verlangen, oder reicht der Tonname?
6. **Religiöse und politische Musik:** nur sachliche Fragen, keine umkämpften Lieder als Ratespiel; vor Freigabe gegen [`docs/jugendschutz.md`](../jugendschutz.md) ansehen.
