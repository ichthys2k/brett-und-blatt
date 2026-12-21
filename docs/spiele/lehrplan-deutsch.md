# Deutsch-Lernpakete nach dem Bildungsplan Baden-Württemberg (Gymnasium und Sekundarstufe I, Klasse 5–10)

Stand: 21.12.2026. Gebaut und fachlich gegengelesen: ein Grundstock von 5 Paketen unter `content/deutsch/` (22.12.2026), die übrigen Pakete dieses Plans stehen noch aus. Aufbau wie [Geschichte](lehrplan-geschichte.md), Lernarten siehe [Weitere Fächer](lernen-weitere-faecher-recherche.md).

## 1. Quelle und Stand

Alles am 21.12.2026 abgerufen.

- **Gymnasium Deutsch V3.0** („Überarbeitete Fassung vom 21. Mai 2026“): `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_D(V3.0)`. Gliederung: 3.1 Klassen 5/6, 3.2 Klassen 7/8, 3.3 Klassen 9/10, ab 3.4 Klasse 11 und Kursstufe (nicht Teil dieses Plans).
- **Sek I Deutsch V2** (Fassung vom 29. Februar 2024): `https://www.bildungsplaene-bw.de/,Lde/BP2016BW_ALLG_SEK1_D.V2`, Unterseiten `…_IK_5-6_…`, `…_IK_7-8-9_…`, `…_IK_10_…` (15 Seiten, je Spalten G/M/E). Kapitel: 3.1 Klassen 5/6, 3.2 Klassen 7/8/9, 3.3 Klasse 10. Eine V3.0 gibt es für Sek I Deutsch nicht (die Adresse `…SEK1_D(V3.0)` liefert 404, die Seite „Inkrafttreten“ führt nur V2).
- **Gültigkeit** (`https://www.bildungsplaene-bw.de/32504784`): Gymnasium V3.0 gilt ab 1.8.2026 für alle, die 2026/27 in Klasse 5, 6 oder 7 eintreten; wer früher in Klasse 7 eingetreten ist, bleibt bei V2. Im Schuljahr 2026/27 arbeiten die Klassen 8–10 am Gymnasium also noch nach V2. Sek I V2 gilt ab 2024/25 aufsteigend ab Klasse 5/6.
- **Gelesen:** Gymnasium 3.1–3.3 (Texte und Medien, Sprachgebrauch) ganz, ohne die Verweislisten; Sek I alle 15 Unterseiten als G/M/E-Tabellen.
- **Nicht gelesen bzw. nicht geprüft:** der „Grammatikrahmen“, auf den der Gymnasialplan mit Seitenzahlen verweist (eigenes Dokument, dort dürfte die verbindliche Terminologie stehen); Anhänge und Operatoren; die prozessbezogenen Kompetenzen (nur überflogen, sie sind nicht als Paket abfragbar); Gymnasium V2 (kein Vergleich); Klasse 11 und Kursstufe.

## 2. Regeln für die Pakete

- **Eine gemeinsame Reihe** für Gymnasium und Sek I: `content/deutsch/kl<n>/<nn>-<thema>/`, je Notiztyp eine Datei (`fragen.txt`, `begriffe.txt`, `paare.txt`, `lueckentexte.txt`, später Werkzeugaufgaben). Richtwert 40–80 Notizen je Paket.
- **Schlagwörter** je Notiz: `fach::deutsch`, `klasse::<n>`, dazu `niveau::g`, `niveau::m`, `niveau::e` (mehrere möglich). Das Niveau sagt, auf welchen Niveaus der Stoff **irgendwo** im Plan verlangt wird; die Klasse ist unsere Zuordnung.
- **Stapel** `Brett & Blatt::Deutsch::<Thema>`, **guid** `bub:deutsch:kl<n>-<nn>:<art>-<kennung>`.
- **Aufteilung der Doppelklassen ist eigene Aufteilung, nicht amtlich** (5/6, 7/8, 9/10 am Gymnasium; 5/6, 7/8/9, 10 in Sek I). Klasse ist in der Regel die erste Stelle, an der der Gymnasialplan die Erscheinung verlangt; G/M-Stoff aus Sek I 7/8/9, den das Gymnasium schon in 5/6 hat, liegt deshalb in kl5/kl6 (siehe Offene Fachfragen).
- **Jede Erscheinung hat genau ein Heimatpaket** (Abschnitt 4.7). Spätere Klassen wiederholen sie nicht in Kopien, höchstens in neuen, schwereren Aufgaben mit anderem Schwerpunkt.
- Eigene Beispielsätze; Textauszüge nur aus gemeinfreien Werken. Keine Verlagstexte. Terminologie einheitlich: Präsensperfekt und Präteritumperfekt mit den Zweitnamen Perfekt und Plusquamperfekt, Adverbiale mit „adverbiale Bestimmung“, Adjunktion („als“, „wie“).
- Regeln zu Rechtschreibung und Zeichensetzung vor Freigabe gegen das Amtliche Regelwerk (rechtschreibrat.com) prüfen; Zweifelsfälle mit zwei zulässigen Schreibungen nicht als Falschantwort verwenden.

## 3. Bestand im Repo

| Datei | Inhalt | Nutzen |
|---|---|---|
| `content/kompendium/kunst.txt` | 157 Notizen mit `fach::deutsch` (Märchen, Fabeln, Autoren, Bücher, Redewendungen, wenige Sprach- und Gattungsbegriffe; Klassenschlagwörter u. a. 3–7) | einzelne Fragen zu Märchen, Fabel, Ballade, Gattungen, Antonym, Palindrom passen zu kl5–kl7; meist Allgemeinwissen, kein Planstoff. Nicht verschieben, höchstens Schlagwörter prüfen |
| `content/wortspiele/*.txt`, `content/klassenspiele/mehrheit.txt` | Spielwortlisten | kein Lernstoff für diesen Plan |

Ein Ordner `content/deutsch/` existiert nicht.

## 4. Themenplan

Abkürzungen: Spalte „Plan“: Gym-Kapitel / Sek-I-Kapitel (LT = literarische Texte .1.1, SG = Sach- und Gebrauchstexte .1.2, Med = Medien .1.3, Str = Struktur .2.1, Fkt = Funktion .2.2; davor die Kapitelnummer, z. B. 3.1 = Klassen 5/6 am Gymnasium). „Niveaus“ nennt nur Einschränkungen; ohne Angabe g, m, e. Werkzeuge: **W-Wort** (Wörter antippen), **W-Glied** (Satzglieder/Felder markieren), **W-Komma** (Komma setzen), **W-Tipp** (getippte Antwort), **W-Tabelle** (Wortform-Tabelle).

### 4.1 Klasse 5 (8 Pakete)

| Paket | Thema | Plan (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl5/01-wortarten-grundlagen` | Nomen und Begleiter | 3.1 Str / 3.1 Str | Nomen, Artikel, Adjektiv, Personal- und Possessivpronomen, Präposition; flektierbar oder nicht, deklinierbar; Genus, Numerus, vier Kasus; Steigerung, Vergleichswörter „als/wie“ | alle | choice, pair, task | W-Wort, W-Tabelle (Deklination) |
| `kl5/02-verb-grundzeiten` | Verb und Zeitformen | 3.1 Str / 3.1 Str | Person, Numerus, Infinitiv, Personalform; Präsens, Präteritum, Perfekt, Futur I; starke und schwache Verben | alle | choice, cloze, task | W-Tabelle, W-Tipp |
| `kl5/03-satzglieder-satzschluss` | Prädikat, Subjekt, Objekt | 3.1 Str / 3.1 Str | Prädikat als Satzkern (auch zweiteilig), Subjekt, Akkusativ- und Dativobjekt (Genitivobjekt), Umstell-, Ersatz-, Frageprobe; Aussage-, Frage-, Aufforderungs-, Ausrufesatz mit Schlusszeichen | alle | choice, task | W-Glied, W-Wort |
| `kl5/04-laute-laenge-s` | Schärfung, Dehnung, s-Laute | 3.1 Str / 3.1 Str | Silbierung, Verlängern, Ableiten; Doppelkonsonant, ck, tz; Dehnungs-h, ie, Doppelvokal; s, ss, ß | alle | cloze, choice, task | W-Tipp (genau) |
| `kl5/05-grossschreibung-zeichen` | Großschreibung und erste Zeichen | 3.1 Str / 3.1 Str | Satzanfang, Namen, Nomen und Nomenproben, Kern der Nominalgruppe, Höflichkeitsanrede; Komma bei Aufzählung und Anrede; wörtliche Rede | Höflichkeitsform m, e | choice, cloze | W-Komma, W-Wort (Nomen antippen) |
| `kl5/06-wortbausteine-wortfelder` | Wortbau und Bedeutung | 3.1 Str / 3.1 Str | Wortstamm, Präfix, Suffix; Komposita (Grund- und Bestimmungswort); Wortfamilie, Wortfeld; Synonym, Antonym, Oberbegriff; Nachschlagen im Wörterbuch | alle | pair, choice, task | W-Wort |
| `kl5/07-erzaehlen-maerchen-fabel` | Erzähltexte Grundbegriffe | 3.1 LT / 3.1 LT | Autor, Erzähler, Figur (äußere und innere Merkmale), Ort, Zeit, Handlung, Aufbau, Spannungskurve; Märchen, Sage, Fabel mit Merkmalen; Nacherzählung; Sachtext oder literarischer Text | Sage m, e; Spannungskurve e | term, choice, pair | – |
| `kl5/08-gedicht-grundbegriffe` | Gedichte Grundbegriffe | 3.1 LT / 3.1 LT | Vers, Strophe, Reim, Paar-, Kreuz-, umarmender Reim, Reimschema mit Buchstaben | alle | term, choice, task | Werkzeugwunsch Reimschema |

### 4.2 Klasse 6 (7 Pakete)

| Paket | Thema | Plan (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl6/01-wortarten-alle` | Übrige Wortarten | 3.1 Str / 3.1 Str | Adverb, Konjunktion, Subjunktion, Adjunktion, Partikel; Demonstrativ-, Relativ-, Reflexiv-, Frage-, Indefinitpronomen; Bestimmung nach Form und Funktion | alle | choice, task, pair | W-Wort |
| `kl6/02-tempora-passiv-modalverben` | Alle Zeitformen, Passiv | 3.1 Str / 3.1 Str | Plusquamperfekt, Futur II, alle Indikativformen; Aktiv und Vorgangspassiv bilden, erkennen; Modalverben | Modalverben, Futur II e; Passiv und Plusquamperfekt alle | cloze, task, choice | W-Tabelle |
| `kl6/03-wortgruppen-adverbiale` | Adverbiale, Attribut, Wortgruppen | 3.1 Str / 3.1 Str | adverbiale Bestimmung (lokal, temporal, kausal); Präpositionalobjekt, Prädikativ; Adjektiv- und Präpositionalattribut; Nominal-, Präpositional-, Adjektiv-, Adjunktorgruppe | Prädikativ, Präpositionalobjekt e | task, choice | W-Glied |
| `kl6/04-satzbau-nebensatz-komma` | Satzbau und Nebensatz | 3.1 Str / 3.1 Str | Satzklammer, Vor-, Mittel-, Nachfeld; Verbzweit-, Verberst-, Verbletztsatz; Haupt- und Nebensatz, Satzreihe, Satzgefüge; Gleich- und Unterordnung; das/dass; Komma bei Nebensatz, Apposition, Ausruf; Textverknüpfung (deshalb, danach) | Gleich-/Unterordnung, das/dass in Gliedsätzen m, e; Apposition e | task, cloze, choice | W-Komma, W-Glied (Felder) |
| `kl6/05-lyrik-erzaehlweise-dialog` | Klang, Bild, Erzählweise | 3.1 LT / 3.1 LT | lyrisches Ich, Rhythmus, Metrum (Jambus, Trochäus, Daktylus, Anapäst), Hebung und Senkung; Vergleich, Metapher, Lautmalerei; Erzählperspektive, Ich- und Er-/Sie-Form; Dialog, Regieanweisung; Komik; Entstehungszeit und Autorbezug | Metrum, Regie, Komik m, e; Versfüße mit Namen e | term, choice, task | Silben mit Betonung (Werkzeugwunsch) |
| `kl6/06-sprechen-sprachvarietaeten` | Kommunikation und Varietäten | 3.1 Fkt / 3.1 Fkt | gelingende und misslingende Gespräche; Sprechabsichten (expressiv, argumentativ, persuasiv, appellativ); Gestik, Mimik, Stimme; gesprochen oder geschrieben; Standardsprache, Umgangssprache, Dialekt; öffentlich oder privat, Sprachregister; Feedbackregeln | Sprechabsichten mit Fachwörtern m, e; Sprachregister als Begriff e | choice, pair | – |
| `kl6/07-sachtexte-medien` | Sachtexte und Medien | 3.1 SG, Med / 3.1 SG, Med | Information, Instruktion, Werbung; Anzeige, Bericht, Grafik, Lexikonartikel; Tabelle und Schaubild lesen; Behauptung und Begründung; Gegenstands-, Personen-, Vorgangsbeschreibung, Unfallbericht; Print-, Hör-, audiovisuelle Medien, Suchmaschine, soziales Netzwerk; Nahaufnahme, Totale, Frosch-, Vogelperspektive, Ton; Urheberrecht, Datenschutz, Zuverlässigkeit; Text und Bild | Tabellen m, e; Wirkungsabsicht aus Gestaltung e | choice, term, pair, hotspot | Bildbeispiele Einstellungen (eigene Figuren) |

### 4.3 Klasse 7 (8 Pakete)

| Paket | Thema | Plan (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl7/01-verbformen-passiv-funktion` | Zeitfunktionen und Passivarten | 3.2 Str / 3.2 Str | Gebrauch der Tempora (Vorzeitigkeit, Nachzeitigkeit, historisches Präsens), starke Konjugation; Vorgangs- und Zustandspassiv, Wirkung von Aktiv und Passiv; Kasus nach Verben und Präpositionen | Zustandspassiv e | choice, cloze, task | W-Tabelle |
| `kl7/02-adverbiale-attribute-gliedsaetze` | Gliedsätze und Attribute | 3.2 Str / 3.2 Str | Form des Adverbials (Adverb, Präpositionalgruppe, Adverbialsatz), modal; Genitiv-, Pronominalattribut, Relativsatz; Subjekt- und Objektsatz; Feldermodell im Satzgefüge; markierte und unmarkierte Wortstellung | Subjekt-/Objektsatz, Wortstellung e | task, choice | W-Glied |
| `kl7/03-grossschreibung-komma` | Nominalisierung und Komma im Gefüge | 3.2 Str / 3.2 Str | nominalisierte Verben und Adjektive, feste Fügungen, Zeitangaben; Komma bei Satzreihe, verschachtelten Nebensätzen, Relativsatz, Redewiedergabe; Fehlerschwerpunkte, Grenzen der Rechtschreibprüfung | feste Fügungen e | cloze, choice | W-Komma, W-Tipp (genau) |
| `kl7/04-ballade-bildsprache` | Ballade und Stilmittel 1 | 3.2 LT / 3.2 LT | Ballade (episch, lyrisch, dramatisch), Personifikation, Alliteration, Anapher, Wiederholung, Enjambement, Atmosphäre; Parodie und Komik | Enjambement m, e; Parodie e; Stilmittelauswahl eigen (der Plan nennt davon nur Personifikation und Enjambement) | term, choice, pair | – |
| `kl7/05-kurzprosa-figuren` | Kurzgeschichte, Anekdote, Aufbau | 3.2 LT / 3.2 LT | Gattungen Lyrik, Epik, Dramatik; Erzählung, Kurzgeschichte, Kalendergeschichte, Anekdote; Thema, Titel, Konflikt, Figurenkonstellation, Charakterisierung, Raum, Zeit; innere und äußere Handlung, offener Schluss, Rückblende, Vorausdeutung, Erzähltempus, Erzählstruktur; Inhaltsangabe, Deutungshypothese, Textbeleg | Kalendergeschichte, Anekdote, Erzählstruktur, innere/äußere Handlung e | term, choice, profile | – |
| `kl7/06-mittelalter-literatur` | Literatur des Mittelalters | 3.2 LT, Med / 3.2 LT, Med | Epos, Nibelungenlied, Artusroman, Minnesang; mittelhochdeutsche Wörter; Handschrift, mündliche Überlieferung, Buchherstellung, Buchdruck | e (Sek nennt Mittelalter nur E) | choice, profile, pair, event | Zeitleiste; gemeinfreie Buchmalerei (Lizenz je Datei) |
| `kl7/07-sachtexte-argument` | Textfunktionen und Argument | 3.2 SG / 3.2 SG | informierend, instruierend, appellativ, argumentativ, regulierend; Nachricht, Interview, Kommentar, Gesetzestext, Gebrauchsanweisung, Werbetext; Thema, Aufbau, Sprache, Adressat, Intention; Behauptung, Begründung, Beleg; Exzerpt, Zitat mit Quelle; lineare Erörterung, Stellungnahme; Diagrammarten; textintern und textextern | argumentativ, textextern e; Schlussregel erst kl8 | choice, pair, term | Diagramme |
| `kl7/08-sprachwandel-wortherkunft` | Herkunft und Wandel | 3.2 Str, Fkt / 3.2 Str, Fkt | Erb-, Lehn-, Fremdwort; Herkunft (Latein, Griechisch, Französisch, Englisch), Etymologie; Sprachwandel: Entlehnung, digitale Kommunikation, Regionalsprachliches, Bedeutungswandel als Begriff | Erb/Lehn/Fremd unterscheiden, Etymologie e | pair, choice, term, profile | – |

### 4.4 Klasse 8 (7 Pakete)

| Paket | Thema | Plan (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl8/01-modus-konjunktiv` | Konjunktiv und indirekte Rede | 3.2 Str / 3.2 Str | Indikativ, Konjunktiv I und II, Imperativ; indirekte Rede und Ersatzformen (würde-Form), irreale Wünsche und Bedingungen; Modalwörter und andere Mittel der Modalität | m, e | cloze, task, choice | W-Tabelle, W-Tipp |
| `kl8/02-infinitiv-partizip-zitat` | Infinitiv- und Partizipgruppen | 3.2 Str / 3.2 Str | Infinitiv- und Partizipialgruppe erkennen; Komma dabei; Parenthese mit Komma oder Gedankenstrich; Zeichen beim Zitieren | Gruppen m, e; Parenthese e | task, choice | W-Komma, W-Glied |
| `kl8/03-getrennt-zusammen-fremdwoerter` | Getrennt, zusammen, fremd | 3.2 Str / 3.2 Str | häufige Fälle der Getrennt- und Zusammenschreibung (Verb + Verb, Nomen + Verb, Adjektiv + Verb); Schreibung und Bedeutung häufiger Fremdwörter (ph, th, rh, y, -tion) | alle; Regeln benennen e | cloze, choice, task | W-Tipp (genau) |
| `kl8/04-wortbildung-bedeutung` | Wortbildung und Bedeutung | 3.2 Str / 3.2 Str | Komposition und Derivation, Zusammenhang mit Wortart; Denotation und Konnotation; Definitionen; idiomatische Wendungen und Redensarten | Denotation m, e | choice, pair, task | W-Wort |
| `kl8/05-drama-grundbegriffe` | Bau des Dramas | 3.2 LT / 3.2 LT | Figurenverzeichnis, Akt, Szene, Exposition, Höhepunkt, Wendepunkt, Lösung, Katastrophe, Monolog; Kadenz (männlich, weiblich) als Ergänzung zur Lyrik; Mehrdeutigkeit | Dialog, Monolog alle; Aufbaubegriffe m, e; Kadenz, Mehrdeutigkeit e | term, choice, pair | Schema Dramenaufbau (hotspot) |
| `kl8/06-film-theater` | Filmsprache und Bühne | 3.2 Med / 3.2 Med | Halbtotale, Halbnah, Detail, Kamerabewegung, Establishing Shot, Frame, Licht; Rahmen- und Binnenhandlung; Storyboard, Hörspiel; Literaturverfilmung; Bühnenbild, Kostüm, Licht als szenische Mittel; Cybermobbing, Persönlichkeitsrechte | Frame, Establishing Shot, Mediengeschichte e; Verfilmung m, e | term, hotspot, choice | eigene Bildfolgen der Einstellungen |
| `kl8/07-gruppensprachen-werbung` | Jugendsprache, Fachsprache, Werbung | 3.2 Fkt / 3.2 Fkt | Funktionen von Dialekt, Umgangs-, Standardsprache; Jugendsprache und Medien; Fachsprache; formelle, abwertende, ironische, gehobene Sprechweise; Überreden und Überzeugen; Zuschreibung von Geschlechterrollen; Mehrsprachigkeit, Sprachvergleich; sachlicher Brief, Bewerbung, Lebenslauf, Antrag; Vereinfachtes Toulmin-Schema (Behauptung, Begründung, Schlussregel) | Überreden, Toulmin e | choice, pair, term | – |

### 4.5 Klasse 9 (8 Pakete)

| Paket | Thema | Plan (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl9/01-adverbialsaetze-satzgefuege` | Komplexe Sätze | 3.3 Str / 3.3 Str (10) | Adverbialsätze konditional, konzessiv, final (dazu Wiederholung lokal, temporal, kausal, modal als Unterscheidungsaufgaben); Parataxe, Hypotaxe; alle Attributformen; komplexe Nominalgruppen und ihre Kasus | konditional, konzessiv, final, Parataxe/Hypotaxe e; Rest m | task, choice, cloze | W-Glied, W-Komma |
| `kl9/02-rechtschreibung-zweifelsfaelle` | Schwierige Schreibungen | 3.3 Str / 3.3 Str (10) | schwierige Groß- und Kleinschreibung (Paarformeln, Tageszeiten, Superlative mit „am“, Eigennamen und Herkunftsadjektive); Regeln der Getrennt- und Zusammenschreibung; Fachbegriffe und Fremdwörter; Zitat mit Auslassung, Ergänzung, Zitat im Zitat | m, e; Fremdwortregeln e | cloze, choice | W-Tipp (genau), W-Komma |
| `kl9/03-erzaehltechnik-roman-novelle` | Erzählen genau beschreiben | 3.3 LT / 3.3 LT (10) | Roman, Novelle; auktorial, personal, neutral als Erzählverhalten (Terminologie mit Grammatikrahmen/Unterricht abgleichen); Erzählhaltung; Erzählzeit und erzählte Zeit; Erzählerbericht, direkte, indirekte, erlebte Rede, innerer Monolog; Leitmotiv, Motiv, Symbol, Leerstelle; direkte und indirekte Charakterisierung | Erzählhaltung, erlebte Rede, Leerstelle e | term, choice, task | – |
| `kl9/04-stilmittel-bildsprache` | Stilmittel 2 | 3.3 LT, Str / 3.3 Str (10) | Symbol, Allegorie, Ironie, Antithese, Parallelismus, Chiasmus, Klimax, Ellipse, Hyperbel, Euphemismus, rhetorische Frage (Auswahl eigen; Plan nennt Metapher, Vergleich, Allegorie, Symbol, Ironie, Parodie) | Allegorie e | term, pair, choice | – |
| `kl9/05-tragoedie-komoedie` | Dramenformen | 3.3 LT / 3.3 LT (10) | Tragödie, Komödie; Haupt-, Neben- und Untertext; Sprechakt; zentraler Konflikt, Handlungsmotiv; Theaterinszenierung als Deutung | Untertext, Sprechakt e | term, choice, pair, profile | – |
| `kl9/06-journalismus-argumentation` | Zeitung und Argument | 3.3 SG, Med / 3.3 SG, Med (10) | Nachricht mit Lead, Reportage, Feature, Interview, Kommentar, Leserbrief, Rezension, Rede, Essay; Ressorts, Layout; These, Argument, Stützung der Schlussregel; dialektische Erörterung; Information und Wertung, Standpunkt, Widerspruch; Publikationsmedium | Essay, Stützung e | term, choice, pair, hotspot | Zeitungsseite als eigene Figur (Layoutzonen) |
| `kl9/07-kommunikationsmodelle` | Modelle der Kommunikation | 3.3 Fkt / 3.3 Fkt (10) | Organonmodell (Ausdruck, Appell, Darstellung), Axiome nach Watzlawick, Vier-Seiten-Modell; Sach- und Beziehungsebene; Textfunktionen (Information, Regulierung, Appell, Selbstdarstellung, Kontakt, Unterhaltung, ästhetisch) | Modelle mit Namen e; Inhalts-, Appell-, Beziehungsebene g, m | choice, pair, term, hotspot | Schemata Sender/Empfänger, vier Seiten |
| `kl9/08-medienwirkung-film` | Medien kritisch | 3.3 Med / 3.3 Med (10) | Funktionen und Wirkungsabsichten (Meinungsbildung, Manipulation, Kontrolle der Politik); Schnitt, Montage, Sequenz, Filmprotokoll; Mediengeschichte Flugblatt, Zeitung, Digitalisierung; Mediendarstellung als Konstrukt, Virtualität; personalisierte Werbung, Datensicherheit | Konstrukt, Filmprotokoll, Mediengeschichte e | term, choice, event | Zeitleiste |

### 4.6 Klasse 10 (6 Pakete)

| Paket | Thema | Plan (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl10/01-modalitaet-tempusgebrauch` | Grammatik für Könner | 3.3 Str / 3.3 Str | Ersatzformen der Modalität und Stil; narratives Präsens, modales Futur; kontextabhängige Passivwirkung; Funktion von Infinitiv- und Partizipgruppen | e | choice, cloze, task | W-Glied |
| `kl10/02-barock-aufklaerung` | Epochen | 3.3 LT / 3.3 LT | Barock (Vanitas, memento mori, carpe diem, Sonett, Alexandriner als Ergänzung), Aufklärung (Vernunft, Toleranz), bürgerliches Trauerspiel, Epochenmerkmale | e; Aufklärung nur Gym | term, choice, profile, event | Zeitleiste; Sonettschema |
| `kl10/03-parabel-interpretation` | Parabel und Textdeutung | 3.3 LT / 3.3 LT | Parabel (Bild- und Sachebene), Kurzprosa; Textanalyse oder Interpretation, Fiktionalität, textintern und textextern, Deutungshypothese, Mehrdeutigkeit, ästhetisches Urteil, Textvergleich | Parabel m, e | term, choice, cloze | – |
| `kl10/04-rhetorik-manipulation` | Rede und Persuasion | 3.3 Fkt, SG / 3.3 Fkt, SG | politische Rede, rhetorische Strategien, Manipulation und Persuasion, Aufruf, Werbung in Bildern, Karikatur; Machtausübung durch Sprache; Präsentationstechnik | Manipulation m (Wirkung), e | choice, term, pair | Karikaturen nur eigene |
| `kl10/05-bedeutungswandel-wortschatz` | Bedeutung im Wandel | 3.3 Str / 3.3 Str | Bedeutungsverengung, -erweiterung, -verschiebung, -verbesserung, -verschlechterung; Metapher als Erweiterung; Homonymie, Polysemie; Anglizismen und ihre Einbindung; Wortfeldanalyse | Arten, Homonymie/Polysemie e | term, pair, choice | – |
| `kl10/06-sprache-identitaet` | Sprache und Identität | 3.3 Fkt / 3.3 Fkt | Sprachvarietäten und Identität, Gruppen- und Fachsprachen als Zugehörigkeit und Abgrenzung, Mehrsprachigkeit und Sprachwandel, generisches Maskulinum, Sprache als Welterschließung; Stereotype | Welterschließung e; generisches Maskulinum alle | choice, term | – |

Summe: 8 + 7 + 8 + 7 + 8 + 6 = **44 Pakete**.

### 4.7 Zuordnung der Spracherscheinungen (je genau ein Heimatpaket)

| Bereich | Erscheinung → Paket |
|---|---|
| Wortarten | Nomen, Artikel, Adjektiv, Personal-/Possessivpronomen, Präposition → kl5/01; Verb → kl5/02; Adverb, Konjunktion, Subjunktion, Adjunktion, Partikel, übrige Pronomen → kl6/01 |
| Nominalflexion | Genus, Numerus, Kasus, Komparation → kl5/01; Kasus nach Verb/Präposition → kl7/01; komplexe Nominalgruppe → kl9/01 |
| Tempora | Präsens, Präteritum, Perfekt, Futur I, stark/schwach → kl5/02; Plusquamperfekt, Futur II → kl6/02; Tempusfunktionen → kl7/01; narratives Präsens, modales Futur → kl10/01 |
| Genus Verbi, Modus | Vorgangspassiv, Modalverben → kl6/02; Zustandspassiv, Aussagefunktion → kl7/01; Konjunktiv I/II, Imperativ, indirekte Rede → kl8/01; Ersatzformen, Passivwirkung im Kontext → kl10/01 |
| Satzglieder | Prädikat, Subjekt, Objekte → kl5/03; Präpositionalobjekt, Prädikativ, Adverbiale (lokal, temporal, kausal), Wortgruppen → kl6/03; Adverbialformen, modal → kl7/02; konditional, konzessiv, final → kl9/01 |
| Attribute | Adjektiv-, Präpositionalattribut → kl6/03; Genitiv-, Pronominalattribut, Relativsatz → kl7/02 |
| Satzbau | Satzarten nach Absicht → kl5/03; Feldermodell, V1/V2/VL, Haupt-/Nebensatz, Reihe/Gefüge → kl6/04; Subjekt-/Objektsatz, markierte Stellung → kl7/02; Infinitiv-/Partizipgruppe → kl8/02; Parataxe/Hypotaxe → kl9/01 |
| Rechtschreibung | Schärfung, Dehnung, s/ss/ß, Strategien → kl5/04; Großschreibung Grundfälle → kl5/05; das/dass → kl6/04; Nominalisierung, feste Fügungen → kl7/03; Getrennt/zusammen häufig, Fremdwörter häufig → kl8/03; Zweifelsfälle, Regeln → kl9/02 |
| Zeichensetzung | Satzschluss → kl5/03; Aufzählung, Anrede, wörtliche Rede → kl5/05; Nebensatz, Apposition, Ausruf → kl6/04; Satzreihe, Relativsatz, Redewiedergabe → kl7/03; Infinitiv/Partizip, Parenthese, einfaches Zitat → kl8/02; Auslassung, Ergänzung, Zitat im Zitat → kl9/02 |
| Wortbildung | Stamm, Präfix, Suffix, Komposita → kl5/06; Komposition und Derivation → kl8/04 |
| Bedeutung | Wortfeld, Wortfamilie, Synonym, Antonym, Oberbegriff → kl5/06; Vergleich, Metapher → kl6/05; Personifikation → kl7/04; Denotation/Konnotation, Definition, Redensarten → kl8/04; Symbol, Allegorie → kl9/04; Homonymie, Polysemie → kl10/05 |
| Sprache und Wandel | Kommunikation, Sprechabsicht, Körpersprache, gesprochen/geschrieben, Standard/Umgang/Dialekt, Register → kl6/06; Erb-/Lehn-/Fremdwort, Etymologie, Sprachwandel → kl7/08; Jugend- und Fachsprache, Sprechweisen, Geschlechterrollen, Mehrsprachigkeit → kl8/07; Modelle, Textfunktionen → kl9/07; Bedeutungswandelarten, Anglizismen → kl10/05; Identität, generisches Maskulinum → kl10/06 |

Nicht als Paket: Sprechen, Vortragen, Schreiben ganzer Aufsätze, Gestalten eigener Medien, Werturteile über Texte, Lesetechniken als Tätigkeit. Abfragbar sind davon nur Begriffe und Regeln.

## 5. Werkzeug- und Bildwünsche

Nach Dringlichkeit. Keines davon ist auf Vorhandensein im Code geprüft, außer beim ersten Punkt.

1. **Getippte Antwort „genau“** (kl5/04, 05, 06/04, 07/03, 08/03, 09/02): `packages/engine/src/math/textAnswer.ts` (`foldText`) ignoriert Groß-/Kleinschreibung und setzt ß = ss und ä = ae gleich; in Stufe „normal“ geht ab fünf Zeichen ein Fehler durch, also auch ein fehlendes oder überflüssiges Leerzeichen. Für Rechtschreibfragen braucht es je Notiz eine Stufe ohne jede Faltung (nur Randleerzeichen), die die Spieleinstellung nicht aufweicht. Ebenso prüfen, dass Auswahlfragen mit Antworten, die sich nur in Großschreibung oder ß/ss unterscheiden, nicht als Dubletten verschwinden (`key()` in `anki/learnItems.ts` schreibt klein).
2. **Komma setzen** (kl5/05, 6/04, 7/03, 8/02, 9/01, 9/02): Satz in Wörtern, Lücken antippbar. Parameter: Satz, Sollpositionen, freiwillige Positionen (Kann-Komma), Zeichenart (Komma, Gedankenstrich, Doppelpunkt, Anführungszeichen), Erklärung je Position. Auch „kein Komma“ als richtige Lösung.
3. **Wörter antippen** (kl5/01, 03, 05, 06, 6/01, 8/04): Satz, Auftrag („alle Präpositionen“), Menge der richtigen Wortindizes, optional Kategorienwahl je Wort (Wortart).
4. **Satzglieder und Felder markieren** (kl5/03, 6/03, 6/04, 7/02, 8/02, 9/01, 10/01): zusammenhängende Wortspannen antippen oder in Felder ziehen; Parameter: Spannen mit Rolle (Glied, Attribut, Feld), Attribut innerhalb eines Glieds geschachtelt.
5. **Wortform-Tabelle** (kl5/01, 02, 6/02, 7/01, 8/01): Grundwort, Dimensionen (Kasus × Numerus oder Person × Tempus × Modus × Genus Verbi), vorgegebene und zu füllende Zellen, mehrere gültige Formen (du „sähest/sähst“).
6. **Reimschema und Metrum** (kl5/08, 6/05, 10/02): Verse mit Buchstaben belegen; Silben als Hebung/Senkung antippen. Nur eigene oder gemeinfreie Verse, Silbentrennung und Betonung je Notiz festgelegt, nicht automatisch.
7. **Schemata zum Antippen** (hotspot): Dramenaufbau (kl8/05), Einstellungsgrößen und Kameraperspektiven (kl6/07, 8/06), Zeitungsseite (kl9/06), Kommunikationsmodelle (kl9/07).
8. **Zeitleiste** (kl7/06, 9/08, 10/02): Epochen und Mediengeschichte.

## 6. Offene Fachfragen

- Sek I Deutsch hat keine V3.0 (Stand V2, 2024). Passt die gemeinsame Reihe, wenn Gymnasium nach V3.0 und Sek I nach V2 ausgerichtet ist?
- Stoff, den das Gymnasium in 5/6, Sek I G/M erst in 7/8/9 verlangt (z. B. Aktiv/Passiv, Plusquamperfekt, Attribute), liegt in kl5 oder kl6. Sek-Schüler der Klassen 7–9 finden es dann nicht unter ihrer Klasse. Reicht das, oder soll die Klassenwahl im Hub auch Nachbarklassen anbieten?
- Grammatikrahmen BW besorgen: verbindliche Terminologie (z. B. Präsensperfekt, Adjunktion, Erzählbegriffe, Prädikativ).
- Stilmittel und Metren zählt der Plan nicht vollständig auf; die Listen in kl7/04 und kl9/04 sind eine eigene Auswahl. Einverstanden?
- Erzähltheorie: auktorial/personal/neutral stammt nicht aus dem Plan; so verwenden?
- Konkrete Lektüren nennt der Plan nicht; Autoren- und Werkfragen bleiben beim Kompendium?
- Dialekt: eigene Fragen zum Schwäbischen als Beispiel für Varietäten?
- Die Jahrgänge 8–10 am Gymnasium laufen 2026/27 noch nach V2; Unterschiede wurden nicht verglichen.
