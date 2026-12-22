# Fachpakete bauen: Anleitung für Autoren (Geschichte, Erdkunde, Biologie, Chemie, Englisch, Französisch, Latein, Deutsch, Musik)

Stand: 21.12.2026 (#2007). Diese Anleitung genügt, um ein Lernpaket zu schreiben, ohne in den Code zu sehen. Was in ein Paket gehört (Stoff, Niveaus, Lernarten), steht im Themenplan `docs/spiele/lehrplan-<fach>.md`. Fertiges Vorbild: `content/geschichte/kl5/03-aegypten/`. Für Mathe und Physik gelten eigene Regeln (`mathe-lehrplan-bw.md`, `physik-lehrplan-bw.md`).

Weicht ein Themenplan von dieser Anleitung ab, gilt die Anleitung. Zwei Fälle kommen vor: Die Pläne nennen teils `lueckentexte.txt` und `profile.txt` – richtig sind `merkkaesten.txt` und `steckbriefe.txt`. Und sie nennen teils zwei Klassen je Notiz – richtig ist genau eine, die des Ordners.

## 1. Ablauf

1. Zeile des Pakets im Themenplan lesen: Stoff, Niveaus, Lernarten.
2. Ordner `content/<fach>/kl<n>/<nn>-<thema>/` anlegen, je Notiztyp eine Datei schreiben (Abschnitt 4).
3. Test laufen lassen (Abschnitt 7), Fehler beheben.
4. Dossier erzeugen und von vorn bis hinten lesen, Auffälligkeiten prüfen.
5. Zurückmelden: Dateien mit Zahl der Notizen, neue Fehlerkennungen mit Text, unsichere Fakten.

Keine anderen Dateien ändern. Ein neuer Ordner erscheint ohne Code-Änderung im Lernen-Hub.

## 2. Ordner, Namen, Schlagwörter

| Was | Regel | Beispiel |
|---|---|---|
| Fachordner | `geschichte`, `erdkunde`, `biologie`, `chemie`, `englisch`, `franzoesisch`, `latein`, `deutsch`, `musik` | `geschichte` |
| Klasse | `kl5` bis `kl10` | `kl5` |
| Thema | zweistellige Nummer und Kurzname aus dem Themenplan, nur `a–z`, `0–9`, `-` | `03-aegypten` |
| Datei | nur die Namen aus Abschnitt 4 | `fragen.txt` |
| Paket-id | `<fach>-kl<n>-<nn>-<datei>` | `geschichte-kl5-03-fragen` |
| Paketname | `<Fachname> Klasse <n> – <Thema> (<Art>)` mit Halbgeviertstrich | `Geschichte Klasse 5 – Ägypten als Hochkultur (Quizfragen)` |
| `#deck` | `Brett & Blatt::<Fachname>` | `Brett & Blatt::Geschichte` |
| Stapel je Notiz | `Brett & Blatt::<Fachname>::<Thema>`, in allen Dateien des Pakets gleich | `Brett & Blatt::Geschichte::Ägypten als Hochkultur` |
| guid je Notiz | `bub:<fach>:kl<n>-<nn>:<art>-<kennung>`, Kennung nur `a–z`, `0–9`, `-`, nie doppelt | `bub:geschichte:kl5-03:f-pharao` |

Fachnamen: Geschichte, Erdkunde, Biologie, Chemie, Englisch, Französisch, Latein, Deutsch, Musik. Übliche Kürzel für `<art>`: `f` Frage, `b` Begriff, `p` Paar, `mk` Merkkasten, `s` Schätzfrage, `e` Ereignis, `st` Steckbrief, `v` Vorlage, `bz` Bildzonen.

**Schlagwörter** stehen in der letzten Spalte, getrennt durch Leerzeichen:

- `fach::<fach>` – genau einmal, wie der Ordner geschrieben (`fach::franzoesisch`).
- `klasse::<n>` – genau einmal, wie der Ordner.
- `niveau::g`, `niveau::m`, `niveau::e` – mindestens eins, je Notiz nach dem Themenplan. Grundlegendes trägt alle drei. Nennt der Plan etwas „ab M“, trägt es `m` und `e`; „nur E“ trägt nur `e`. Latein hat immer nur `niveau::e`.
- `tippen::genau` oder `tippen::akzente` – nur, wo die Schreibweise zählt (Abschnitt 5.4).

Eine guid bleibt für immer. Wird eine Notiz verbessert, behält sie ihre guid; eine inhaltlich neue Notiz bekommt eine neue.

## 3. Regeln der Textdatei

- UTF-8, Zeilenende `\n`, am Ende der Datei genau ein Zeilenumbruch, keine Leerzeilen.
- **Eine Zeile je Notiz.** Die Spalten trennt ein **Tabulator** (keine Leerzeichen). Leere Spalten bleiben als leere Stelle stehen: zwei Tabulatoren hintereinander. Jede Zeile hat gleich viele Spalten wie `#columns:`.
- Die Kopfzeilen beginnen mit `#` und stehen in der gezeigten Reihenfolge. `#tags column:` nennt die Nummer der letzten Spalte; sie hängt vom Notiztyp ab, also immer den passenden Kopf kopieren.
- Zeilenumbruch und Listen in einem Feld: `<br>`. Sonst kein HTML außer `<b>` und `<i>`.
- `<`, `>` und `&` im Text als `&lt;`, `&gt;`, `&amp;` schreiben. Im Stapelnamen und in `#deck` bleibt `&` stehen.
- Enthält ein Feld ein gerades Anführungszeichen `"`, wird das ganze Feld in `"` gesetzt und jedes innere `"` verdoppelt: `"<img src=""figur-uhr-3-0.svg"">"`. Im Fließtext deutsche Anführungszeichen „…“ verwenden, dann entfällt das.
- Ein Feld darf nicht mit `#` beginnen.
- Formeln stehen in `\(…\)`: `\(\frac{1}{2}\)`, `\(\mathrm{H_2O}\)`. Kurze Formeln besser als Text mit tiefgestellten Ziffern: H₂O, CO₂, Ca²⁺.
- **Bildfeld:** leer oder genau ein Bild aus dem Katalog, `"<img src=""figur-<name>-<werte>.svg"">"`. Kein eigenes SVG, keine Emojis, keine Dateien von außen. Welche Bilder es gibt und wie sie heißen, steht in den Werkzeug-Dokus `docs/spiele/werkzeuge-*.md`. In `vorlagen.txt` steht im Feld „Bild“ dagegen der Aufruf selbst, z. B. `uhr(h; m)`.
- **Quelle:** meist leer. Bei Zahlen, die sich ändern (Einwohner, Rekorde), Stand und Herkunft nennen. Nie einen Verlagstext.

Am sichersten entsteht eine Datei mit einem kleinen Skript (Listen in Python, `'\t'.join(…)`), das die Zahl der Felder prüft. Das Skript gehört nach `/tmp`, nicht ins Repo.

## 4. Die erlaubten Dateien

Nur diese Namen, jeweils mit genau diesem Notiztyp. Mindestens 5 Notizen je Datei (`bildzonen.txt`: 1). Richtwert je Paket: 25–30 Quizfragen, 12–15 Begriffe, 12–16 Paare, 6–8 Merkkästen, dazu die Dateien, die der Themenplan nennt. Eine Datei, die zum Thema nicht passt, weglassen.

| Datei | Notiztyp | Art im Paketnamen | wird zu |
|---|---|---|---|
| `fragen.txt` | Brett & Blatt: Quizfrage | Quizfragen | Auswahlfrage, getippte Antwort |
| `begriffe.txt` | Brett & Blatt: Begriff | Fachbegriffe | Umschreiben, „Welcher Begriff ist gemeint?“ |
| `paare.txt` | Einfach | Paare | Paare suchen, Auswahlfrage |
| `merkkaesten.txt` | Brett & Blatt: Merkkasten | Merkkästen | Lückentext |
| `schaetzen.txt` | Brett & Blatt: Schätzfrage | Schätzfragen | Zahl schätzen |
| `ereignisse.txt` | Brett & Blatt: Ereignis | Ereignisse | Zeitstrahl, Zeitband, Jahreszahl |
| `steckbriefe.txt` | Brett & Blatt: Quartettkarte | Steckbriefe | „Wer hat am meisten …?“, Werte schätzen |
| `vorlagen.txt` | Brett & Blatt: Aufgabenvorlage | Aufgabenvorlagen | Rechenaufgaben mit immer neuen Zahlen |
| `bildzonen.txt` | Brett & Blatt: Bildzonen | Bildzonen | „Was ist markiert?“, „Wo ist …?“ |
| `saetze.txt` | Brett & Blatt: Satz | Sätze | Satzglieder markieren, Kommas, Wörter ordnen; nur Sprachen, Anleitung `werkzeuge-satz.md` |
| `wortformen.txt` | Brett & Blatt: Wortformen | Wortformen | Konjugation, Deklination; nur Sprachen, Anleitung `werkzeuge-wortformen.md` |

Die Beispiele zeigen ein erdachtes Paket `content/erdkunde/kl6/02-…`. Kopf und Zeilen lassen sich kopieren; die Lücken zwischen den Spalten sind echte Tabulatoren.

### 4.1 `fragen.txt`

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Quizfrage
#deck:Brett & Blatt::Erdkunde
#columns:guid	Stapel	Frage	Richtig	Falsch 1	Falsch 2	Falsch 3	Erklärung	Quelle	Bild	Stufe	Schwierigkeit	Kategorie	Tags
#guid column:1
#deck column:2
#tags column:14
#bub paket:{"id":"erdkunde-kl6-02-fragen","name":"Erdkunde Klasse 6 – Flüsse in Europa (Quizfragen)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
bub:erdkunde:kl6-02:f-rhein-muendung	Brett & Blatt::Erdkunde::Flüsse in Europa	In welches Meer mündet der Rhein?	In die Nordsee	In die Ostsee	In das Mittelmeer	In das Schwarze Meer	Der Rhein fließt von den Alpen nach Norden und erreicht in den Niederlanden die Nordsee.			1		Flussläufe	fach::erdkunde klasse::6 niveau::g niveau::m niveau::e
bub:erdkunde:kl6-02:f-delta	Brett & Blatt::Erdkunde::Flüsse in Europa	Wie entsteht ein Flussdelta?	Der Fluss lagert an der Mündung Sand und Schlamm ab	Das Meer spült an der Mündung den Boden vollständig weg	Der Fluss friert an der Mündung in jedem Winter zu	Menschen schütten an der Mündung künstliche Inseln auf	An der Mündung fließt das Wasser langsamer. Es kann seine Fracht nicht mehr tragen, und Sand und Schlamm setzen sich ab.			2		Formen	fach::erdkunde klasse::6 niveau::m niveau::e
```

| Spalte | Inhalt |
|---|---|
| Frage | eine klare Frage, ohne Bild oder Text verständlich |
| Richtig | die eine richtige Antwort |
| Falsch 1–3 | drei verschiedene falsche Antworten, alle Pflicht |
| Erklärung | 1–2 Sätze, die die richtige Antwort begründen; Pflicht |
| Quelle, Bild | meist leer |
| Stufe | 1 leicht, 2 mittel, 3 schwer (bis 5 möglich) |
| Schwierigkeit | leer lassen |
| Kategorie | Teilthema, zwei bis fünf je Paket |

### 4.2 `begriffe.txt`

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Begriff
#deck:Brett & Blatt::Erdkunde
#columns:guid	Stapel	Begriff	Erklärung	Tabuwörter	Hinweise	Bild	Auch richtig	Tags
#guid column:1
#deck column:2
#tags column:9
#bub paket:{"id":"erdkunde-kl6-02-begriffe","name":"Erdkunde Klasse 6 – Flüsse in Europa (Fachbegriffe)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
bub:erdkunde:kl6-02:b-muendung	Brett & Blatt::Erdkunde::Flüsse in Europa	Mündung	Stelle, an der ein Fluss in ein Meer, einen See oder einen anderen Fluss fließt.	Fluss<br>Meer<br>Ende<br>fließen<br>Quelle	Das Gegenstück ist die Quelle		Flussmündung	fach::erdkunde klasse::6 niveau::g niveau::m niveau::e
bub:erdkunde:kl6-02:b-delta	Brett & Blatt::Erdkunde::Flüsse in Europa	Delta	Fächerförmige Mündung mit vielen Armen, zwischen denen Sand und Schlamm liegen.	Fluss<br>Mündung<br>Arme<br>Dreieck<br>Nil	Der Name kommt von einem griechischen Buchstaben			fach::erdkunde klasse::6 niveau::m niveau::e
```

| Spalte | Inhalt |
|---|---|
| Begriff | der Fachbegriff, kurz |
| Erklärung | ein Satz, in dem der Begriff und sein Wortstamm **nicht** vorkommen (die Erklärung wird zur Frage) |
| Tabuwörter | drei bis fünf naheliegende Wörter, getrennt durch `<br>` |
| Hinweise | ein zusätzlicher Tipp, ohne den Begriff |
| Bild | meist leer |
| Auch richtig | andere Schreibweisen oder Wörter, getrennt durch `<br>` |

### 4.3 `paare.txt`

```text
#separator:tab
#html:true
#notetype:Einfach
#deck:Brett & Blatt::Erdkunde
#columns:guid	Stapel	Vorderseite	Rückseite	Tags
#guid column:1
#deck column:2
#tags column:5
#bub paket:{"id":"erdkunde-kl6-02-paare","name":"Erdkunde Klasse 6 – Flüsse in Europa (Paare)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
bub:erdkunde:kl6-02:p-themse	Brett & Blatt::Erdkunde::Flüsse in Europa	Themse	London	fach::erdkunde klasse::6 niveau::g niveau::m niveau::e
bub:erdkunde:kl6-02:p-seine	Brett & Blatt::Erdkunde::Flüsse in Europa	Seine	Paris	fach::erdkunde klasse::6 niveau::g niveau::m niveau::e
```

| Spalte | Inhalt |
|---|---|
| Vorderseite | kurz, eindeutig (die Vorderseite wird zur Frage) |
| Rückseite | kurz; **jede Rückseite passt zu genau einer Vorderseite** und kommt nur einmal vor |

Für Vokabeln steht die deutsche Seite vorn, wenn die Fremdsprache getippt werden soll: Gefragt wird mit der Vorderseite, geantwortet mit der Rückseite.

### 4.4 `merkkaesten.txt`

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Merkkasten
#deck:Brett & Blatt::Erdkunde
#columns:guid	Stapel	Merksatz	Titel	Beispiel	Bild	Quelle	Tags
#guid column:1
#deck column:2
#tags column:8
#bub paket:{"id":"erdkunde-kl6-02-merkkaesten","name":"Erdkunde Klasse 6 – Flüsse in Europa (Merkkästen)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
bub:erdkunde:kl6-02:mk-quelle-muendung	Brett & Blatt::Erdkunde::Flüsse in Europa	Ein Fluss beginnt an der {{c1::Quelle}} und endet an der {{c2::Mündung}}.	Vom Anfang bis zum Ende	Die Donau entsteht im Schwarzwald und mündet in das Schwarze Meer.			fach::erdkunde klasse::6 niveau::g niveau::m niveau::e
bub:erdkunde:kl6-02:mk-gefaelle	Brett & Blatt::Erdkunde::Flüsse in Europa	Je größer das {{c1::Gefälle}}, desto {{c2::schneller::schneller oder langsamer?}} fließt das Wasser.	Gefälle	Im Gebirge schießt ein Bach zu Tal, im Flachland fließt der Strom träge.			fach::erdkunde klasse::6 niveau::m niveau::e
```

| Spalte | Inhalt |
|---|---|
| Merksatz | ein oder zwei Sätze mit ein bis drei Lücken `{{c1::Lösung}}`, `{{c2::Lösung}}`; mit Tipp `{{c1::Lösung::Tipp}}` |
| Titel | Überschrift, verrät keine Lücke |
| Beispiel | ein Beispiel oder eine Erklärung, 1 Satz |
| Bild, Quelle | meist leer |

Jede Lücke muss aus dem Satz heraus eindeutig sein. Die Lösung darf nicht an anderer Stelle offen im Satz stehen. **Falle:** Endet die Lösung mit `}` (Formel), gehört ein Leerzeichen vor die schließenden Klammern: `{{c1::\(\frac{1}{2} \) }}`. Drei schließende Klammern `}}}` lehnt der Test ab.

### 4.5 `schaetzen.txt`

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Schätzfrage
#deck:Brett & Blatt::Erdkunde
#columns:guid	Stapel	Frage	Zahl	Einheit	Min	Max	Erklärung	Quelle	Tags
#guid column:1
#deck column:2
#tags column:10
#bub paket:{"id":"erdkunde-kl6-02-schaetzen","name":"Erdkunde Klasse 6 – Flüsse in Europa (Schätzfragen)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
bub:erdkunde:kl6-02:s-rhein-laenge	Brett & Blatt::Erdkunde::Flüsse in Europa	Wie lang ist der Rhein ungefähr?	1230	km	300	3000	Der Rhein ist von den Alpen bis zur Nordsee rund 1230 km lang.		fach::erdkunde klasse::6 niveau::g niveau::m niveau::e
bub:erdkunde:kl6-02:s-donau-staaten	Brett & Blatt::Erdkunde::Flüsse in Europa	Durch wie viele Staaten fließt die Donau oder an wie vielen fließt sie entlang?	10	Staaten	2	20	Die Donau berührt zehn Staaten, so viele wie kaum ein anderer Fluss der Erde.		fach::erdkunde klasse::6 niveau::m niveau::e
```

| Spalte | Inhalt |
|---|---|
| Frage | fragt nach einer Zahl, sagt „ungefähr“, wo es nur ungefähr stimmt |
| Zahl | nur die Zahl, Dezimalkomma erlaubt, ohne Einheit und ohne Tausenderpunkt |
| Einheit | z. B. `km`, `Einwohner`; darf leer sein |
| Min, Max | Grenzen des Schiebereglers; Min ≤ Zahl ≤ Max, die Zahl nicht genau in der Mitte |
| Erklärung | nennt die Zahl im Zusammenhang |
| Quelle | bei veränderlichen Zahlen Stand und Herkunft |

### 4.6 `ereignisse.txt`

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Ereignis
#deck:Brett & Blatt::Erdkunde
#columns:guid	Stapel	Ereignis	Jahr	Rang	Reihe	Erklärung	Quelle	Tags
#guid column:1
#deck column:2
#tags column:9
#bub paket:{"id":"erdkunde-kl6-02-ereignisse","name":"Erdkunde Klasse 6 – Flüsse in Europa (Ereignisse)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
bub:erdkunde:kl6-02:e-rheinbegradigung	Brett & Blatt::Erdkunde::Flüsse in Europa	Johann Gottfried Tulla beginnt mit der Begradigung des Oberrheins	1817		Flüsse und Menschen	Ab 1817 wurden Flussschlingen durchstochen. Der Rhein wurde kürzer und floss schneller.		fach::erdkunde klasse::6 niveau::g niveau::m niveau::e
bub:erdkunde:kl6-02:e-aquaedukt	Brett & Blatt::Erdkunde::Flüsse in Europa	Um diese Zeit entsteht in Rom die erste große Wasserleitung	-312		Flüsse und Menschen	Die Aqua Appia wurde 312 v. Chr. begonnen und brachte Quellwasser in die Stadt.		fach::erdkunde klasse::6 niveau::e
```

| Spalte | Inhalt |
|---|---|
| Ereignis | ein Satz im Präsens, **ohne Jahreszahl**; ungefähre Daten mit „Um diese Zeit …“ einleiten |
| Jahr | ganze Zahl; **vor Christus negativ**: `-753`. Ein Jahr 0 gibt es nicht |
| Rang | leer lassen |
| Reihe | Name der Zeitreihe; mindestens 5 Ereignisse mit derselben Reihe und verschiedenen Jahren, sonst kann das Zeitstrahl-Spiel sie nicht nutzen |
| Erklärung | nennt das Jahr und sagt, warum es wichtig ist |
| Quelle | meist leer |

Gezeigt und vorgelesen wird `-753` als „753 v. Chr.“ bzw. „753 vor Christus“. Zeiträume als Beginn formulieren („… beginnt“).

### 4.7 `steckbriefe.txt`

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Quartettkarte
#deck:Brett & Blatt::Erdkunde
#columns:guid	Stapel	Kennung	SetName	GruppeCode	GruppeName	Name	Bild	Wert1_Name	Wert1_Zahl	Wert1_Einheit	Wert1_HoeherGewinnt	Wert2_Name	Wert2_Zahl	Wert2_Einheit	Wert2_HoeherGewinnt	Wert3_Name	Wert3_Zahl	Wert3_Einheit	Wert3_HoeherGewinnt	Wert4_Name	Wert4_Zahl	Wert4_Einheit	Wert4_HoeherGewinnt	Wert5_Name	Wert5_Zahl	Wert5_Einheit	Wert5_HoeherGewinnt	Wert6_Name	Wert6_Zahl	Wert6_Einheit	Wert6_HoeherGewinnt	InfoText	Rahmen	EffektDatenJSON	Tags
#guid column:1
#deck column:2
#tags column:36
#bub paket:{"id":"erdkunde-kl6-02-steckbriefe","name":"Erdkunde Klasse 6 – Flüsse in Europa (Steckbriefe)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
bub:erdkunde:kl6-02:st-rhein	Brett & Blatt::Erdkunde::Flüsse in Europa	fluesse:rhein	Flüsse in Europa			Rhein		Länge	1230	km	true	Anliegerstaaten	6		true																	Entspringt in den Alpen und mündet in die Nordsee.			fach::erdkunde klasse::6 niveau::g niveau::m niveau::e
bub:erdkunde:kl6-02:st-donau	Brett & Blatt::Erdkunde::Flüsse in Europa	fluesse:donau	Flüsse in Europa			Donau		Länge	2850	km	true	Anliegerstaaten	10		true																	Entsteht im Schwarzwald und mündet in das Schwarze Meer.			fach::erdkunde klasse::6 niveau::g niveau::m niveau::e
```

| Spalte | Inhalt |
|---|---|
| Kennung | `<reihe>:<name>`, eindeutig |
| SetName | Name der Reihe, in allen Zeilen gleich |
| GruppeCode, GruppeName | dürfen leer sein |
| Name | die Person, das Land, das Tier … |
| Bild | leer lassen |
| Wert1_Name … Wert6_HoeherGewinnt | bis zu sechs Werte mit je vier Spalten: Name, Zahl, Einheit, `true` (höher gewinnt) oder `false`; nicht genutzte leer |
| InfoText | ein Satz zur Person oder Sache |
| Rahmen, EffektDatenJSON | leer lassen |

Alle Karten einer Reihe haben dieselben Werte in derselben Reihenfolge, und die Zahlen sind möglichst verschieden (sonst ist „Wer hat am meisten?“ nicht eindeutig). Reine Text-Steckbriefe (Beruf, Werk, Land) gehören nach `paare.txt` oder `begriffe.txt`.

### 4.8 `vorlagen.txt`

Nur, wo gerechnet wird (Chemie, Erdkunde, selten Biologie und Musik).

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Aufgabenvorlage
#deck:Brett & Blatt::Erdkunde
#columns:guid	Stapel	Vorlage	Variablen	Lösung	Format	Bedingungen	Fehler	Erklärung	Stufe	Thema	Beispiel	Beispiel-Lösung	Bild	Beispiel-Bild	Tags
#guid column:1
#deck column:2
#tags column:16
#bub paket:{"id":"erdkunde-kl6-02-vorlagen","name":"Erdkunde Klasse 6 – Flüsse in Europa (Aufgabenvorlagen)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
bub:erdkunde:kl6-02:v-massstab-strecke	Brett & Blatt::Erdkunde::Flüsse in Europa	Auf einer Karte im Maßstab 1 : {n:gegliedert} ist ein Flussabschnitt {k:groesse:cm} lang. Wie lang ist er in Wirklichkeit?	n: 100000|200000|500000<br>k: 2..9	k * n / 100000	groesse:km		komma-falsch = k * n / 10000<br>additiv-statt-proportional = k + n / 100000	Erst die Kartenlänge mit der Maßstabszahl malnehmen, das ergibt Zentimeter. 100 000 cm sind 1 km.	2	Maßstab	Auf einer Karte im Maßstab 1 : 500 000 ist ein Flussabschnitt 9 cm lang. Wie lang ist er in Wirklichkeit?	45 km			fach::erdkunde klasse::6 niveau::m niveau::e
bub:erdkunde:kl6-02:v-fliessdauer	Brett & Blatt::Erdkunde::Flüsse in Europa	Ein Fluss fließt mit {v:groesse:km/h}. Wie lange braucht ein Stück Holz für {s:groesse:km}?	v: 3..6<br>t: 2..8<br>s = v * t	s / v	groesse:h	v != t	umstellen-mal-statt-geteilt = s * v<br>additiv-statt-proportional = s - v	Zeit = Strecke : Geschwindigkeit. Man teilt die Kilometer durch die Kilometer je Stunde.	2	Geschwindigkeit	Ein Fluss fließt mit 6 km/h. Wie lange braucht ein Stück Holz für 12 km?	2 h			fach::erdkunde klasse::6 niveau::e
```

| Spalte | Inhalt |
|---|---|
| Vorlage | Aufgabentext mit Platzhaltern `{Ausdruck}` oder `{Ausdruck:Format}` |
| Variablen | durch `<br>` getrennt: `a: 1..9` (Bereich), `d: 0,5..5 schritt 0,5`, eine Auswahl mit senkrechten Strichen wie bei `n` im Beispiel, `s = a * b` (berechnet) |
| Lösung | Ausdruck, z. B. `s / v`; erlaubt sind + - * / ^, Klammern, `ggT`, `kgV`, `min`, `max`, `abs`, `rund` (Werte mit `;` trennen) |
| Format | leer (ganze Zahl oder gekürzter Bruch), `dezimal`, `bruch`, `gemischt`, `prozent`, `geld`, `gegliedert`, `groesse:<Einheit>`; mit `~2%` oder `~0,5` hinter der Einheit wird eine Abweichung erlaubt |
| Bedingungen | je `<br>` ein Vergleich, der gelten muss: `v != t`, `a &lt; b` |
| Fehler | je `<br>` eine Zeile `kennung = Ausdruck` für einen typischen Fehler; zwei bis vier Regeln |
| Erklärung | allgemeiner Rechenweg in Worten |
| Stufe | 1 bis 5 |
| Thema | Teilthema |
| Beispiel, Beispiel-Lösung, Beispiel-Bild | **leer lassen**, der Befehl unten trägt sie ein |
| Bild | leer oder Aufruf aus dem Bildkatalog mit Variablen, z. B. `uhr(h; m)` |

Nach dem Schreiben die Beispiele eintragen lassen:

```sh
MATHE_SCHREIBEN=1 MATHE_PFAD=erdkunde/kl6/02 corepack pnpm exec vitest run --no-fsModuleCache tests/mathe-inhalte.test.ts
```

Regeln und Fallen:

- `{…}` in der Vorlage ist **immer** ein Platzhalter. Formeln mit geschweiften Klammern gehören nicht in den Aufgabentext.
- In der **Erklärung** werden keine Platzhalter eingesetzt. Dort allgemein schreiben, nicht `{a}`.
- `<` in Bedingungen als `&lt;`, `>` als `&gt;` schreiben.
- Jede Fehlerregel muss in mindestens 75 % der gezogenen Aufgaben eine **eigene** falsche Antwort ergeben: nicht die richtige Lösung und nicht dasselbe wie eine andere Regel. Trifft eine Regel zu oft die Lösung, die Variablen einschränken (`v != t`) oder die Regel streichen.
- Fehlerkennungen stehen im Katalog `packages/engine/src/math/errors.ts`; zuerst dort mit `grep` nach einer passenden suchen. Eine neue Kennung **nicht selbst eintragen**, sondern melden: Kennung (`a–z`, `0–9`, `-`), Beschreibung in einem Satz, Thema. Bis der Haupt-Thread sie einträgt, meldet der Test sie als fehlend.
- Gerechnet wird mit exakten Brüchen; Zähler und Nenner dürfen 2^53 (rund 9 · 10¹⁵) nicht überschreiten. Sehr große und sehr kleine Zahlen in kleineren Einheiten rechnen.
- Zahlen so wählen, dass das Ergebnis zur Klasse passt (keine Lösung wie 47/13).

### 4.9 `bildzonen.txt`

Nur, wenn es im Code schon eine passende Tafel gibt (Liste der Tafeln in den Werkzeug-Dokus). Kopf:

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Bildzonen
#deck:Brett & Blatt::Biologie
#columns:guid	Stapel	Occlusion	Bild	Titel	Erklärung	Beschriftungen	Stufe	Thema	Tags
#guid column:1
#deck column:2
#tags column:10
#bub paket:{"id":"biologie-kl6-02-bildzonen","name":"Biologie Klasse 6 – Zellen (Bildzonen)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
```

Beispielzeile: `content/biologie/bildzonen/zellen.txt` (dort die Zeile `bz-tierzelle` kopieren und guid, Stapel und Schlagwörter anpassen).

| Spalte | Inhalt |
|---|---|
| Occlusion | die Zonen der Tafel, **zeichengenau** aus dem Code übernommen (`ZONE_BOARDS.<tafel>.occlusion`); der Test vergleicht |
| Bild | `"<img src=""figur-<tafel>.svg"">"` |
| Titel | was das Bild zeigt |
| Erklärung | 1–2 Sätze |
| Beschriftungen | je Zone eine, in der Reihenfolge c1, c2, …, getrennt durch `<br>`, alle verschieden |
| Stufe, Thema | wie oben |

### 4.10 `saetze.txt`

Nur für Deutsch, Englisch, Französisch und Latein. Ein Satz mit Auszeichnung ergibt mehrere Fragen, z. B. `[Der alte Hund]{S} [bellt]{P} laut.` Schreibweise, Kennungen, Aufgaben und Beispiele: `docs/spiele/werkzeuge-satz.md`. Kopf:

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

„Karte vorn“ und „Karte hinten“ leer lassen und danach füllen, dann ohne `SAETZE_SCHREIBEN` prüfen:

```sh
SAETZE_SCHREIBEN=1 SATZ_PFAD=deutsch/kl5/03 corepack pnpm exec vitest run --no-fsModuleCache tests/satz-inhalte.test.ts
SATZ_PFAD=deutsch/kl5/03 corepack pnpm exec vitest run --no-fsModuleCache tests/satz-inhalte.test.ts
```

### 4.11 `wortformen.txt`

Nur für Latein, Französisch, Englisch und Deutsch. Ein Wort mit Beugungsklasse und Stammformen, z. B. `amica`, `la`, `nomen-a`, `amica, amicae, f`; alle Formen, Fragen und Falschantworten bildet das Programm. Kennungen, Auswahl der Formen, Ausnahmen und Beispielzeilen: `docs/spiele/werkzeuge-wortformen.md`. Kopf:

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Wortformen
#deck:Brett & Blatt::Latein
#columns:guid	Stapel	Wort	Sprache	Paradigma	Stammformen	Bedeutung	Reihen	Feste Formen	Fragen	Erklärung	Stufe	Thema	Tabelle	Tags
#guid column:1
#deck column:2
#tags column:15
#bub paket:{"id":"latein-kl6-04-wortformen","name":"Latein Klasse 6 – a- und o-Deklination (Wortformen)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
```

„Tabelle“ leer lassen und danach füllen, dann ohne `WORTFORMEN_SCHREIBEN` prüfen und die Tabelle durchlesen:

```sh
WORTFORMEN_SCHREIBEN=1 WORTFORMEN_PFAD=latein/kl6/04 corepack pnpm exec vitest run --no-fsModuleCache tests/wortformen-inhalte.test.ts
WORTFORMEN_PFAD=latein/kl6/04 corepack pnpm exec vitest run --no-fsModuleCache tests/wortformen-inhalte.test.ts
```

## 5. Qualität

### 5.1 Sprache

- Eigene Worte. Keine Sätze aus Schulbüchern, Lexika oder dem Bildungsplan.
- Sprache der Klasse: in Klasse 5 und 6 kurze Sätze, bekannte Wörter, Fachwörter nur erklärt. Ab Klasse 9 dürfen Sätze länger sein.
- Du-Form oder neutral, nie „Sie“. Keine Emojis.
- Fragen nicht nach persönlichem Erleben. Bei Krieg, Verfolgung, Religion, Körper: sachlich, keine Scherzantworten, Leid nie als Pointe oder Schätzzahl.

### 5.2 Quizfragen

- **Genau eine** Antwort ist richtig, auch für jemanden, der viel weiß. Im Zweifel die Frage einschränken („laut Bildungsplan“ ist keine Einschränkung, „im alten Ägypten“ schon).
- Die drei falschen Antworten sind plausibel, gleichartig (alles Orte, alles Gründe) und **etwa gleich lang wie die richtige**. Die richtige darf nicht regelmäßig die längste sein; das ist der häufigste Mangel. Lieber die richtige kürzen als die falschen aufblähen.
- Typische Irrtümer sind die besten falschen Antworten.
- Nicht: „alle genannten“, „keine der genannten“, doppelte Verneinung, die Lösung wörtlich in der Frage.
- Die Erklärung sagt, **warum** die Antwort stimmt, und wiederholt sie nicht nur.
- Nicht zweimal dasselbe fragen. Begriffe, Paare und Merkkästen dürfen denselben Stoff aufgreifen, aber anders.

### 5.3 Fakten

Nur schreiben, was sicher ist. Jahreszahlen, Zahlenwerte, Namen und Formen einzeln prüfen. Ist etwas in der Forschung umstritten, so formulieren („vermutlich“, „um“) oder weglassen. Unsicheres in der Rückmeldung nennen.

### 5.4 Getippte Antworten

Antworten werden nicht nur ausgewählt, sondern auch getippt. Ohne Schlagwort ist die Prüfung nachsichtig: Groß-/Kleinschreibung, Akzente und ß/ss zählen nicht, ab fünf Buchstaben ist ein Tippfehler erlaubt.

| Schlagwort | Prüfung | Wofür |
|---|---|---|
| `tippen::genau` | zeichengenau bis auf Leerzeichen am Rand; gerade und typografische Apostrophe sind gleich, ebenso H2O und H₂O | Rechtschreibung, chemische Formeln, Verbformen |
| `tippen::akzente` | Akzente und Groß-/Kleinschreibung zählen, kein Tippfehler; Satzzeichen am Rand sind frei | Französisch |
| `tippen::nachsichtig` | wie ohne Schlagwort | nur zur Verdeutlichung |

- Das Schlagwort gilt für die ganze Notiz, in `fragen`, `paare`, `merkkaesten` und `begriffe`. In den übrigen Dateien wirkt es nicht.
- Mehrere richtige Lösungen trennt ` / ` mit Leerzeichen: `le vélo / la bicyclette`. Ganze Wörter in Klammern sind frei: `(the) house`.
- Nur setzen, wo die Schreibweise der Lernstoff ist. Bei Sachfragen („Pharao“) stört es nur.
- Antworten, die sich nur in der Großschreibung unterscheiden (`essen`, `Essen`), sind erlaubt und bleiben verschieden.

## 6. Häufige Fehler

| Meldung oder Bild | Ursache |
|---|---|
| Spalten verrutscht, „Bild ist kein Katalogbild“ | ein Tabulator zu viel oder zu wenig |
| „die Lernschicht liest jede Notiz“ schlägt fehl | ein Pflichtfeld ist leer oder keine Zahl, oder die Lücke `{{c1::…}}` fehlt |
| „das Ereignis verrät seine Jahreszahl“ | Jahreszahl steht im Ereignistext |
| „Lücke nicht sauber geschlossen“ | `}}}` am Ende der Lücke |
| „Fehlerregel … liefert nur in 40 % …“ | siehe 4.8 |
| `inhalte-anki` meldet eine Abweichung beim Zurückschreiben | Anführungszeichen, leere Zeile oder Zeilenende falsch (Abschnitt 3) |
| Der Test findet das neue Paket nicht | Zwischenspeicher löschen (Abschnitt 7) |

## 7. Prüfen

Im Hauptordner des Repos. Neue Ordner unter `content/` sieht vitest erst, wenn der Zwischenspeicher gelöscht ist:

```sh
rm -rf node_modules/.vite/vitest node_modules/.vitest-cache
FACH_PFAD=geschichte/kl5/03 corepack pnpm exec vitest run --no-fsModuleCache tests/fach-pakete.test.ts tests/inhalte-anki.test.ts
```

`FACH_PFAD` beschränkt die Regelprüfung auf Dateien, deren Pfad den Text enthält; ohne die Variable werden alle Fachpakete geprüft. Mit `vorlagen.txt` zusätzlich `tests/mathe-inhalte.test.ts`.

Dossier zum Lesen und für die Gegenprüfung durch ein zweites Modell (mehrere Pakete mit Komma, auch `chemie/kl8` oder `latein`):

```sh
FACH_DOSSIER=/tmp/dossier FACH_DOSSIER_PAKETE=geschichte/kl5/03-aegypten corepack pnpm exec vitest run --no-fsModuleCache tests/fach-dossier.test.ts
```

Die Datei heißt `/tmp/dossier/geschichte__kl5__03-aegypten.md`. Oben stehen die maschinellen Auffälligkeiten (richtige Antwort viel länger als die falschen, doppelte Fragen, Lösung in der Frage, sehr kurze Erklärung, fehlende Niveaus). Jede ansehen und beheben, wenn sie berechtigt ist. Danach alle Notizen lesen und je Frage prüfen: Ist die richtige Antwort sicher richtig? Ist keine falsche auch richtig? Passt das Niveau?

## Ernste Themen

Stoff, der nicht in ein Wettspiel um Punkte gehört (bisher NS-Zeit, Shoah, Nahostkonflikt), bekommt an jeder Notiz das Schlagwort `spielform::ruhig`. Solche Notizen erscheinen in keinem Spiel, nur im Karteikasten; ein neues Paket dieser Art in `tests/ruhige-themen.test.ts` eintragen.
