# Werkzeug „Satz“: im Satz markieren, Kommas setzen, Wörter ordnen

Für Deutsch, Latein, Englisch und Französisch (#2006). Eine Notiz ist ein Satz mit einer kurzen Auszeichnung. Daraus entstehen von selbst Fragen: in Auswahlrunden mit vier Antworten, beim Tippen (Spieloption „Antworten: Tippen“) zum Antippen im Satz. Man schreibt also nur den Satz, nie Falschantworten. Code: `packages/engine/src/sentence/`, Oberfläche `packages/ui/src/answerTools/satz/`.

## 1. Datei `saetze.txt`

Eine Datei je Thema, neben `fragen.txt` und den anderen: `content/<fach>/kl<n>/<nn>-<thema>/saetze.txt`. Der Kopf, genau so (Fach, Paket-id, Name und Datum anpassen); zwischen den Spalten steht ein **Tabulator**:

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Satz
#deck:Brett & Blatt::Deutsch
#columns:guid	Stapel	Satz	Aufgabe	Erklärung	Kennungen	Weitere	Vorgabe	Karte vorn	Karte hinten	Stufe	Thema	Tags
#guid column:1
#deck column:2
#tags column:13
#bub paket:{"id":"deutsch-kl5-03-saetze","name":"Deutsch Klasse 5 – Wortarten und Satzglieder (Sätze)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
```

| Spalte | Inhalt |
|---|---|
| guid | `bub:<fach>:kl<n>-<nn>:satz-<kennung>`, nie wieder ändern |
| Stapel | `Brett & Blatt::<Fach>::<Thema>` |
| Satz | der Satz mit Auszeichnung (Abschnitt 2), höchstens 180 Zeichen ohne Auszeichnung |
| Aufgabe | was gefragt wird (Abschnitt 3), klein geschrieben |
| Erklärung | ein bis zwei Sätze für die Rückmeldung; was welche Stelle ist, hängt das Programm selbst an |
| Kennungen | meist leer; eigene Kennungen `Kürzel=Name` oder eine Auswahl (Abschnitt 4), getrennt mit `;` oder `<br>` |
| Weitere | nur bei `ordnen` (Abschnitt 6), je Zeile eins, getrennt mit `<br>` |
| Vorgabe | meist leer; bei Fremdsprachen die deutsche Übersetzung |
| Karte vorn, Karte hinten | **leer lassen**; für Anki füllt sie `SAETZE_SCHREIBEN=1 SATZ_PFAD=<fach>/kl<n>/<nn> corepack pnpm exec vitest run tests/satz-inhalte.test.ts` |
| Stufe | 1 bis 5 |
| Thema | kurzes Thema |
| Tags | `fach::<fach> klasse::<n> niveau::g niveau::m niveau::e` |

Danach ohne `SAETZE_SCHREIBEN` noch einmal laufen lassen: Der Test meldet jeden Fehler der Auszeichnung mit guid und Grund. Enthält ein Feld gerade Anführungszeichen (`"`), steht das ganze Feld in `"…"` und jedes `"` darin doppelt; besser „…“ schreiben, dann ist nichts nötig.

## 2. Auszeichnung

| Schreibweise | Bedeutung |
|---|---|
| `[Der alte Hund]{S}` | Wörter mit Kennung, direkt hinter der Klammer |
| `[Der [alte]{Attr} Hund]{S}` | Klammern dürfen ineinander stehen (nicht überkreuz) |
| `[hat]{P} laut [gebellt]{P+}` | `+`: gehört zur vorigen Stelle mit derselben Kennung (geteiltes Prädikat) |
| `[mit dem Rad]` | ohne Kennung: ein Baustein bei `ordnen` |
| `weiß{,} dass` | hier gehört ein Komma hin |
| `Fenster{,?} und` | Komma freiwillig |
| `du{-} morgen` | hier steht keins; beliebter Fehler, wird als Falschantwort bevorzugt |
| `weiß{,:Nebensatz mit „dass“} dass` | Erklärung dieser Stelle, geht auch bei `{,?:…}` und `{-:…}` |
| `[l’]{Art}[amour]{N}`, `[Baum]{BW}[haus]{GW}` | Klammern mitten im Wort trennen es |

- Satzzeichen stehen, wo sie hingehören; sie gehören nie zur Antwort. `[Hund]{N}.` und `[Hund.]{N}` sind gleich.
- In allen Aufgaben außer `komma` schreibt man Kommas ganz normal (`,`); `{,}` geht dort auch.
- Nicht erlaubt sind die Zeichen `|`, `¦`, `【`, `】`, `⟨`, `⟩` und echte eckige oder geschweifte Klammern im Satz.

**Die wichtigste Regel: vollständig markieren.** Wer eine Kennung im Satz vergibt, vergibt sie an **allen** Stellen, auf die sie zutrifft. Alles nicht so Markierte gilt als falsche Antwort. Steht `{N}` nur an einem von zwei Nomen, wird das andere als falsch gewertet. Am sichersten ist, bei `wortart` jedes Wort zu markieren und bei `satzglied` jedes Satzglied. Zweifelsfälle (ein Wort, bei dem Fachleute streiten) lieber durch einen anderen Satz ersetzen. Bei `komma` müssen alle nötigen und alle freiwilligen Kommas markiert sein.

## 3. Aufgaben

| Aufgabe | Fragen, die entstehen |
|---|---|
| `wortart` | „Welche Wortart hat das markierte Wort?“, „Welches Wort ist ein Adjektiv?“ bzw. „Welche Wörter sind Adjektive?“ |
| `satzglied` | „Was ist der markierte Teil im Satz?“, „Welcher Teil des Satzes ist das Dativobjekt?“, bei geteilten Teilen „Welche Wörter gehören zum Prädikat?“ |
| `kasus`, `tempus`, `tense` | „In welchem Kasus/Tempus …?“, „Was steht im Dativ?“ (`tense`: englische Zeitformen) |
| `fonction` | französische Satzfunktionen (sujet, verbe, COD, COI …) |
| `konstruktion` | lateinische Konstruktionen und Nebensätze (AcI, PC, Ablativus absolutus …) |
| `satzart`, `feld` | Haupt- und Nebensatzarten; Feldermodell (Vorfeld, Satzklammer …) |
| `stilmittel` | „Welches Stilmittel ist markiert?“, „An welcher Stelle steht das Stilmittel …?“ |
| `frei` oder `frei: Eigene Frage?` | eigene Kennungen aus dem Feld „Kennungen“ (mindestens zwei, besser vier) |
| `komma` | „Wo gehören Kommas hin?“ (ganzer Satz) und je Komma „Wo fehlt ein Komma?“ |
| `ordnen` | „Bringe die Bausteine in die richtige Reihenfolge“ |

Je Satz entstehen höchstens sechs Fragen je Partie (zufällig ausgewählt). Eine Notiz hat genau eine Aufgabe. Für denselben Satz mit einer zweiten Aufgabe schreibt man eine zweite Notiz mit eigener guid.

## 4. Kennungen

Kennung und Name; die Kennung genau so schreiben (Groß- und Kleinschreibung zählt). Eine Kennung gilt nur bei ihrer Aufgabe.

| Aufgabe | Kennungen |
|---|---|
| `wortart` | `N` Nomen, `V` Verb, `Adj` Adjektiv, `Art` Artikel, `Pron` Pronomen, `Präp` Präposition, `Konj` Konjunktion, `Adv` Adverb, `Num` Numerale, `Interj` Interjektion, `Ptk` Partikel, `Subj` Subjunktion (unterordnende Konjunktion), `HV` Hilfsverb, `MV` Modalverb, `PersPron` Personalpronomen, `PossPron` Possessivpronomen, `DemPron` Demonstrativpronomen, `RelPron` Relativpronomen, `ReflPron` Reflexivpronomen, `IntPron` Interrogativpronomen, `IndefPron` Indefinitpronomen |
| `satzglied` | `S` Subjekt, `P` Prädikat, `O` Objekt, `AO` Akkusativobjekt, `DO` Dativobjekt, `GO` Genitivobjekt, `PO` Präpositionalobjekt, `Adverbiale` Adverbiale, `AdvZ` Adverbiale der Zeit, `AdvO` Adverbiale des Ortes, `AdvA` Adverbiale der Art und Weise, `AdvG` Adverbiale des Grundes, `Attr` Attribut, `PN` Prädikativ (Prädikatsnomen), `Präd` Prädikativum |
| `kasus` | `Nom` Nominativ, `Gen` Genitiv, `Dat` Dativ, `Akk` Akkusativ, `Abl` Ablativ, `Vok` Vokativ, `Lok` Lokativ |
| `tempus` | `Präs` Präsens, `Prät` Präteritum, `Perf` Perfekt, `Plusq` Plusquamperfekt, `Fut1` Futur I, `Fut2` Futur II, `Impf` Imperfekt |
| `tense` | `SPres` simple present, `PresProg` present progressive, `SPast` simple past, `PastProg` past progressive, `PresPerf` present perfect, `PastPerf` past perfect, `WillFut` will-future, `GoingTo` going to-future |
| `fonction` | `Suj` sujet (Subjekt), `Vb` verbe (Prädikat), `COD` complément d’objet direct (COD), `COI` complément d’objet indirect (COI), `CCT` complément circonstanciel de temps, `CCL` complément circonstanciel de lieu |
| `konstruktion` | `AcI` AcI, `NcI` NcI, `PC` Participium coniunctum, `AblAbs` Ablativus absolutus, `nd` nd-Konstruktion (Gerundium oder Gerundivum), `RelS` Relativsatz, `KonjS` Konjunktionalsatz (Subjunktionalsatz) |
| `satzart` | `HS` Hauptsatz, `NS` Nebensatz, `RS` Relativsatz (Attributsatz), `SS` Subjektsatz, `OS` Objektsatz, `AS` Adverbialsatz, `InfG` Infinitivgruppe |
| `feld` | `VF` Vorfeld, `LSK` linke Satzklammer, `MF` Mittelfeld, `RSK` rechte Satzklammer, `NF` Nachfeld |
| `stilmittel` | `Allit` Alliteration, `Anap` Anapher, `Metaph` Metapher, `Vergl` Vergleich, `Pers` Personifikation, `Hyp` Hyperbel, `Ellip` Ellipse, `Antith` Antithese, `Parall` Parallelismus, `Chias` Chiasmus, `Hyperb` Hyperbaton, `Trik` Trikolon, `Klimax` Klimax, `Asyn` Asyndeton, `Polys` Polysyndeton, `Oxym` Oxymoron, `RhetF` rhetorische Frage, `Euph` Euphemismus, `Neol` Neologismus, `Lit` Litotes, `Onom` Onomatopoesie (Lautmalerei), `Symb` Symbol |

- **Ober- und Unterbegriff** (`Konj`/`Subj`, `V`/`HV`/`MV`, `Pron`/`PersPron` …, `O`/`AO`/`DO` …, `Adverbiale`/`AdvZ` …, `NS`/`OS` …) stehen nie gegeneinander zur Wahl; im Satz die genauere Kennung nehmen, wenn sie Stoff der Klasse ist, sonst die allgemeine.
- **Überschneidungen** wie Adjektiv/Adverb, Metapher/Personifikation oder Präteritum/Imperfekt erscheinen ebenfalls nie zusammen.
- **Eigene Kennungen**: Feld „Kennungen“ `K=einfaches Nomen<br>GW=Grundwort`. Kürzel aus Buchstaben, Ziffern, Punkt und Bindestrich, höchstens 16 Zeichen. Geht bei `frei` und als Zusatz bei jeder anderen Aufgabe mit Kennungen. Auch Kennungen, die im Satz nicht vorkommen, sind nützlich: Sie werden zu Falschantworten.
- **Antworten begrenzen**: Feld „Kennungen“ `Nom; Gen; Dat; Akk; Abl` (ohne `=`) heißt: Nur diese kommen als Antwort vor. Sinnvoll in Latein bei `wortart` (`N; V; Adj; Pron; Präp; Konj; Adv`, also ohne Artikel) und bei `kasus` (mit Ablativ).

## 5. Beispiele zum Kopieren

Wortarten:

```text
bub:deutsch:kl5-03:satz-hund-tisch	Brett & Blatt::Deutsch::Wortarten und Satzglieder	[Der]{Art} [alte]{Adj} [Hund]{N} [schläft]{V} [heute]{Adv} [unter]{Präp} [dem]{Art} [Tisch]{N}.	wortart	Präpositionen wie „unter“ stehen vor einem Nomen oder Pronomen und bestimmen dessen Fall.						2	Wortarten	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:deutsch:kl5-03:satz-buch-lesen	Brett & Blatt::Deutsch::Wortarten und Satzglieder	[Mia]{N} [und]{Konj} [ich]{Pron} [lesen]{V} [ein]{Art} [spannendes]{Adj} [Buch]{N}.	wortart	„Und“ verbindet die beiden Teile des Subjekts.						2	Wortarten	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
```

Satzglieder, auch mit geteiltem Prädikat:

```text
bub:deutsch:kl5-03:satz-bellt-abends	Brett & Blatt::Deutsch::Wortarten und Satzglieder	[Der alte Hund]{S} [bellt]{P} [am Abend]{AdvZ} [laut]{AdvA}.	satzglied	Wer oder was bellt? Wann bellt er? Wie bellt er?						2	Satzglieder	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:deutsch:kl5-03:satz-vorgelesen	Brett & Blatt::Deutsch::Wortarten und Satzglieder	[Die Lehrerin]{S} [hat]{P} [den Kindern]{DO} [eine Geschichte]{AO} [vorgelesen]{P+}.	satzglied	Das Prädikat ist zweiteilig: Hilfsverb und Partizip umrahmen den Satz.						3	Satzglieder	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:deutsch:kl5-03:satz-regen-bus	Brett & Blatt::Deutsch::Wortarten und Satzglieder	[Wegen des Regens]{AdvG} [warten]{P} [wir]{S} [auf den Bus]{PO}.	satzglied	„Warten“ verlangt die Präposition „auf“: Auf wen oder was warten wir?						4	Satzglieder	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
```

Kasus und Tempus:

```text
bub:deutsch:kl5-03:satz-ball-kasus	Brett & Blatt::Deutsch::Wortarten und Satzglieder	[Der Bruder]{Nom} [meiner Freundin]{Gen} schenkt [ihrem Hund]{Dat} [einen Ball]{Akk}.	kasus	Fragen: wer oder was? wessen? wem? wen oder was?						3	Fälle	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:deutsch:kl5-03:satz-kino-tempus	Brett & Blatt::Deutsch::Wortarten und Satzglieder	Nachdem wir [gegessen hatten]{Plusq}{,} [gingen]{Prät} wir ins Kino.	tempus	Das Plusquamperfekt zeigt, was vorher geschah.						3	Zeitformen	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
```

Latein: Kasus und AcI mit Übersetzung:

```text
bub:latein:kl7-04:satz-kasus	Brett & Blatt::Latein::Satzbau	[Pater]{Nom} [filiae]{Dat} [librum]{Akk} dat.	kasus	Wem gibt der Vater etwas? Der Tochter: Dativ.	Nom; Gen; Dat; Akk; Abl		Der Vater gibt der Tochter das Buch.			2	Kasus	fach::latein klasse::7 niveau::e
bub:latein:kl7-04:satz-aci	Brett & Blatt::Latein::Satzbau	Marcus videt [puellam in horto ludere]{AcI}.	konstruktion	Der AcI hängt vom Verb des Wahrnehmens „videt“ ab.			Marcus sieht, dass das Mädchen im Garten spielt.			3	AcI	fach::latein klasse::7 niveau::e
```

Englische Zeitformen und französische Satzfunktionen:

```text
bub:englisch:kl7-04:satz-tense	Brett & Blatt::Englisch::Satzbau	While we [were eating]{PastProg}{,} the phone [rang]{SPast}.	tense	Der längere Vorgang steht im past progressive, das neue Ereignis im simple past.						3	Zeitformen	fach::englisch klasse::7 niveau::e
bub:franzoesisch:kl7-04:satz-cod	Brett & Blatt::Französisch::Satzbau	[Marie]{Suj} [donne]{Vb} [une pomme]{COD} [à son frère]{COI}.	fonction	Das COI wird mit „à“ angeschlossen.						3	Objekte	fach::franzoesisch klasse::7 niveau::e
```

Satzarten, Feldermodell, Stilmittel, eigene Kennungen:

```text
bub:deutsch:kl5-03:satz-satzart	Brett & Blatt::Deutsch::Wortarten und Satzglieder	[Ich hoffe]{HS}{,} [dass du morgen kommst]{OS}.	satzart	Wen oder was hoffe ich? Der dass-Satz steht für das Objekt.						4	Satzarten	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:deutsch:kl5-03:satz-felder	Brett & Blatt::Deutsch::Wortarten und Satzglieder	[Gestern]{VF} [hat]{LSK} [der Nachbar den Zaun]{MF} [gestrichen]{RSK}.	feld	Die beiden Teile des Prädikats bilden die Satzklammer.						4	Feldermodell	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:deutsch:kl5-03:satz-wind-stil	Brett & Blatt::Deutsch::Wortarten und Satzglieder	Der Wind [flüstert]{Pers} in den Blättern{,} und der See liegt da [wie ein Spiegel]{Vergl}.	stilmittel	Der Wind bekommt eine menschliche Fähigkeit; „wie“ zeigt den Vergleich an.						3	Sprachliche Bilder	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:deutsch:kl5-03:satz-frei	Brett & Blatt::Deutsch::Wortarten und Satzglieder	[Kinder]{K} spielen im [Baum]{BW}[haus]{GW}.	frei: Was ist hier markiert?	Das Grundwort steht hinten und bestimmt den Artikel: das Haus, also das Baumhaus.	K=einfaches Nomen<br>BW=Bestimmungswort<br>GW=Grundwort<br>FE=Fugenelement					3	Wortbildung	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
```

Kommas: nötig, freiwillig, keins:

```text
bub:deutsch:kl5-03:satz-dass-satz	Brett & Blatt::Deutsch::Wortarten und Satzglieder	Ich weiß{,:Nebensatz mit „dass“} dass du{-} morgen{-} kommst.	komma	Ein Nebensatz wird durch Komma vom Hauptsatz getrennt.						2	Kommas	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:deutsch:kl5-03:satz-und-hauptsaetze	Brett & Blatt::Deutsch::Wortarten und Satzglieder	Sie öffnete{-} das Fenster{,?:zwei Hauptsätze, mit „und“ verbunden} und{-} der Wind wehte herein.	komma	Vor „und“ zwischen Hauptsätzen darf ein Komma stehen, es muss aber nicht.						4	Kommas	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:deutsch:kl5-03:satz-kein-komma	Brett & Blatt::Deutsch::Wortarten und Satzglieder	Am nächsten Morgen{-} fuhren wir{-} mit dem Zug{-} nach Stuttgart.	komma	Angaben am Satzanfang trennt kein Komma ab: Es ist ein einziger Hauptsatz.						3	Kommas	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
```

Ordnen in Deutsch, Englisch und Französisch:

```text
bub:deutsch:kl5-03:satz-rad-see	Brett & Blatt::Deutsch::Wortarten und Satzglieder	Gestern sind wir [mit dem Rad] [zum See] gefahren.	ordnen	Im Aussagesatz steht das gebeugte Verb an zweiter Stelle.		Wir sind gestern mit dem Rad zum See gefahren.<br>Mit dem Rad sind wir gestern zum See gefahren.<br>Zum See sind wir gestern mit dem Rad gefahren.<br>Gestern sind wir zum See mit dem Rad gefahren.<br>! Gestern wir sind mit dem Rad zum See gefahren.<br>! Gestern sind wir gefahren mit dem Rad zum See.<br>! Gestern mit dem Rad wir sind zum See gefahren.				2	Satzbau	fach::deutsch klasse::5 niveau::g niveau::m niveau::e
bub:englisch:kl7-04:satz-tea	Brett & Blatt::Englisch::Satzbau	[She] [does not] [like] [tea].	ordnen	Bei he, she, it steht „does not“ mit der Grundform.		- do not<br>- likes<br>! She do not like tea.<br>! She does not likes tea.<br>! She like does not tea.	Sie mag keinen Tee.			2	Satzbau	fach::englisch klasse::7 niveau::e
bub:franzoesisch:kl7-04:satz-ordre	Brett & Blatt::Französisch::Satzbau	[Où] [est-ce que] [tu] [vas] ?	ordnen	Nach „est-ce que“ bleibt die Wortstellung Subjekt – Verb.		! Où tu est-ce que vas ?<br>! Où est-ce que vas tu ?<br>! Est-ce que où tu vas ?	Wohin gehst du?			2	Fragen	fach::franzoesisch klasse::7 niveau::e
```

## 6. Ordnen: Feld „Weitere“

Ohne Klammern ist jedes Wort ein Baustein; `[mit dem Rad]` hält Wörter zusammen. Mindestens drei Bausteine, gut sind vier bis sieben. Das Schlusszeichen setzt das Programm selbst.

| Zeile | Bedeutung |
|---|---|
| `Wir sind gestern … gefahren.` | weitere richtige Reihenfolge derselben Bausteine (ganzer Satz) |
| `! Gestern wir sind … gefahren.` | falscher Satz als Falschantwort |
| `- do not` | Baustein, der nicht passt (Ablenker) |

- **Alle richtigen Reihenfolgen angeben.** Fehlende Falschantworten entstehen durch Vertauschen von Nachbarn; ist so ein Satz auch richtig und nicht angegeben, gilt er als falsch.
- Darum im Deutschen immer drei Sätze mit `!` schreiben, dann wird nichts vertauscht. Im Englischen und Französischen ist es ebenfalls besser.
- Der erste Baustein ist groß geschrieben und verrät so den Anfang. Soll er nichts verraten, ihn im Satz klein schreiben (`[gestern] sind wir …`); der fertige Satz beginnt trotzdem groß.

## 7. Was die Spiele zeigen

- **Auswahlrunden:** alle Lernspiele mit Auswahlfragen. Die markierte Stelle ist gelb hinterlegt und unterstrichen; wo nur Klartext geht, steht »Hund«, und der Vorleser nennt sie am Ende („Markiert ist: Hund“).
- **Tippen:** Quiz-Hülle, Wissensrad, Schatzleiter und der Lernmodus des Drachenspiels zeigen den Satz zum Antippen: ein Wort, mehrere Wörter, Anfang und Ende eines Teils, Lücken für Kommas, Bausteine der Reihe nach. Bedienung mit Maus, Finger, Tab und Pfeiltasten oder Steuerkreuz und A. Fragen nach dem Namen („Welche Wortart …?“) beantwortet man dort getippt.
- **Rückmeldung:** richtige Antwort, Erklärung und je Stelle, was sie ist (`„bellt“ = Prädikat`, `Nach „weiß“: Komma (Nebensatz mit „dass“)`). In der Quiz-Hülle steht beim Tippen zusätzlich der Satz mit ✓ (richtig), ✗ (falsch) und ○ (übersehen).
- Kommt ein Wort mehrfach vor, heißt die Antwort `2. „die“`.
- Tippfehler-Toleranz gilt beim Antippen nicht: Kommas und Endungen zählen genau. Dafür gibt das Werkzeug eine Prüfsumme des Antwortsatzes ab, die Lösung selbst steht nie im Aufruf.

## 8. Grenzen

- Nur Kommas, keine anderen Satzzeichen (Doppelpunkt, Gedankenstrich, Anführungszeichen).
- Keine sich überkreuzenden Spannen; eine Stelle mit zwei Kennungen derselben Aufgabe nur ineinander (`[[…]{A}]{B}`).
- Ein Satz je Notiz, höchstens 180 Zeichen. Gedichte und Metrum gehen damit nicht.
- Mit weniger als vier passenden Kennungen bzw. Wörtern gibt es weniger als drei Falschantworten; Wissensrad und Schatzleiter lassen solche Fragen weg. Deshalb Sätze ab fünf Wörtern und bei `frei` mindestens vier Kennungen.
- Paare, Begriffe und Schätzfragen entstehen aus Sätzen nicht (Memo-Spiele bekommen also nichts).
