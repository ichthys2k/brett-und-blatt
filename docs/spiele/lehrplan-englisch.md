# Englisch-Lernpakete nach dem Bildungsplan Baden-Württemberg (Gymnasium und Sekundarstufe I, Klasse 5–10)

Stand: 21.12.2026. Gebaut und fachlich gegengelesen: ein Grundstock von 7 Paketen unter `content/englisch/` (22.12.2026), die übrigen Pakete dieses Plans stehen noch aus. Englisch als erste Fremdsprache. Aufbau wie [Geschichte](lehrplan-geschichte.md), Regeln wie bei [Physik](physik-lehrplan-bw.md).

## 1. Quelle und Stand (alles am 21.12.2026 abgerufen)

- **Gymnasium (G9), Englisch erste Fremdsprache, V3.0** („Überarbeitete Fassung vom 23. März 2026“): `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_E1(V3.0)`. Gliederung: 3.1 Klassen 5/6, 3.2 Klassen 7/8, 3.3 Klassen 9/10, 3.4 Klasse 11, 3.5/3.6 Kursstufe.
- **Sekundarstufe I, Englisch erste Fremdsprache, V2** (Fassung vom 10. März 2025): Übersicht `https://www.bildungsplaene-bw.de/,Lde/BP2016BW_ALLG_SEK1_E1.V2`, Kapitelseiten `…/,Lde/BP2016BW_ALLG_SEK1_E1_IK_<5-6|7-8-9|10>_<Nr>`. Eine V3.0 gibt es für dieses Fach in der Sek I nicht (Adresse liefert 404, die Seite „Inkrafttreten“ nennt nur V2). Die Kapitelseiten tragen selbst kein Fassungsdatum; dass sie den Stand V2 zeigen, ist aus der Verlinkung von der V2-Übersicht geschlossen.
- **Gültigkeit** (`https://www.bildungsplaene-bw.de/32504784`): Gym V3.0 ab 1.8.2026 für Eintritt in Klasse 5, 6 oder 7 im Schuljahr 2026/27; die höheren Jahrgänge bleiben bei V2. Sek I V2 ab 1.8.2025 für Eintritt in Klasse 5, 6 oder 7 im Schuljahr 2025/26. Die Pakete für Gym 8–10 passen damit erst in den Folgejahren zum Unterricht.
- **Gelesen:** Gym 3.1–3.3 vollständig. Sek I 3.1–3.3: Themen (3.x.1), interkulturelle Kompetenz (3.x.2), Wortschatz und Grammatik (3.x.3.7/8) in allen drei Spalten G/M/E; Fertigkeiten, Aussprache und Text-/Medienkompetenz (3.x.3.1–6, 3.x.3.9, 3.x.4) nur in der Spalte E gesichtet.
- **Nicht gelesen oder geprüft:** Klasse 11 und Kursstufe; Operatoren und Anhänge; Unterschiede Gym V3.0 gegen V2; Englisch als zweite Fremdsprache; Beispielcurricula und Lehrwerke.
- **Was der Plan nicht vorgibt:** Er nennt Themenfelder, Strukturen und Redemittel je Doppelklasse, aber **keine Wortlisten, keine Liste unregelmäßiger Verben und kaum konkrete Länderinhalte**. Die Verteilung auf einzelne Klassen, die Wortauswahl, die Verbstufen und die Wahl der Länder und Städte unten sind **eigene Festlegungen, nicht amtlich**.

## 2. Regeln für die Pakete

- **Eine Reihe für beide Schularten:** `content/englisch/kl<n>/<nn>-<thema>/`, je Notiztyp eine Datei (`fragen.txt`, `paare.txt`, `merkkaesten.txt`, `begriffe.txt`, `profile.txt`, `ereignisse.txt`).
- **Schlagwörter:** `fach::englisch`, `klasse::<n>`, `niveau::g`/`m`/`e` (mehrere möglich). `e` allein für: nur im Gymnasium bzw. in Sek I nur Spalte E Verlangtes. Grundwortschatz eines Themas: `g m e`; der „erweiterte/umfangreiche“ Teil: `m e` bzw. `e`.
- **Stapel:** `Brett & Blatt::Englisch::<Thema>`. **guid:** `bub:englisch:kl<n>-<nn>:<art>-<kennung>`. Bereits vergebene guids der Piloten (`bub:englisch:gym5-…`, `gym6-…`) bleiben.
- **Selbst schreiben:** Vokabeln, Sätze und Beispiele ohne Lehrwerk und ohne Verlagstexte. Britisches Englisch als Standard; amerikanische Formen als zweite gültige Lösung (getrennt mit „ / “, z. B. `learnt / learned`).
- **Getippte Grammatik streng prüfen:** Die Standard-Toleranz (`normal`) erlaubt ab fünf Buchstaben einen Fehler; bei Formen wie `studies`/`studied` würde die falsche Form gelten, sofern sie nicht als Falschantwort mitgegeben ist (`packages/engine/src/math/textAnswer.ts`). Siehe Werkzeugwunsch W3.
- Paradigmen (`I am, you are`) nicht als Paare ohne Kontext; Grammatik überwiegend im ganzen Satz (Lückensatz, Auswahlfrage mit typischen Fehlern wie `*Does she has`).
- Themen wie Geschlechterrollen, seelisches Wohlbefinden, Gruppendruck: nur Wortschatz und sachliche Sätze, keine Fragen nach dem eigenen Erleben (`docs/jugendschutz.md`).
- Richtwert 40–80 Notizen je Paket, 8–10 Pakete je Klasse (mehr als der allgemeine Richtwert, weil Wortschatz, Grammatik, Verben, Redemittel und Landeskunde getrennt sind).

## 3. Bestand im Repo

| Datei bzw. Ordner | Inhalt | Einordnung |
|---|---|---|
| `content/englisch/kl5/01-family-friends-school/` | Fragen, Paare, Lückensätze (to be, have got, simple present, Familie, Schule) | bis 21.12.2026 `gym5/01-family-friends-school`; guids unverändert |
| `content/englisch/kl5/02-irregular-verbs/` | Paare, Lückensätze (simple past) | bis 21.12.2026 `gym5/02-irregular-verbs`; guids unverändert |
| `content/englisch/kl6/01-present-perfect-irregular-verbs/` | Lückensätze (present perfect) | bis 21.12.2026 `gym6/01-present-perfect-irregular-verbs`; guids unverändert |
| `content/paare/englisch.txt` | 30 Paare Deutsch–Englisch, ohne Klasse | bleibt das Paare-Set; einzelne Wörter dürfen in kl5 wiederkehren |

Beim Umziehen der Piloten: Tags um `niveau::g`/`m` ergänzen, wo der Stoff auch in Sek I liegt; Verben mit den Listen in Abschnitt 4.7 abgleichen.

## 4. Themenplan (Aufteilung auf Einzelklassen: eigene, nicht amtlich)

Kapitel: Gym = V3.0, S = Sek I V2. „T“ = 3.x.1 Themen, „W“ = 3.x.3.7, „G“ = 3.x.3.8. Gym 3.1/3.2/3.3 = Klassen 5–6/7–8/9–10; S 3.1/3.2/3.3 = Klassen 5–6/7–9/10. Lernarten: `choice`, `pair`, `cloze`, `term`, `profile`, `event`, getippt.

### 4.1 Klasse 5

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl5/01-family-friends-school` | Family, friends, school (Pilot) | T 3.1.1, W 3.1.3.7 / S 3.1.1, 3.1.3.7 | Verwandte, Freunde, Schulfächer, Schulsachen, Räume, Tagesablauf in der Schule, `to be`, `have got` | g m e | pair, choice, cloze, getippt | – |
| `kl5/02-irregular-verbs` | Irregular verbs 1 (Pilot) | G 3.1.3.8 (4) / S 3.1.3.8 (4) | simple past: was/were, Bildung mit -ed, `did`, Verben der Stufe 1 (4.7), Signalwörter `yesterday, last, ago` | g m e | pair, cloze, getippt | Wortform-Tabelle |
| `kl5/03-home-and-rooms` | Home | T 3.1.1 (1) Wohnverhältnisse | house/flat, Zimmer, Möbel, Garten, Haushaltshilfe, Ortspräpositionen (`in, on, under, behind, next to, between`), `there is/are` | g m e | pair, choice, term, getippt | Bildzonen: Zimmer |
| `kl5/04-animals-and-hobbies` | Pets, animals, hobbies | T 3.1.1 (1) / S 3.1.1 (1) | Haus- und Wildtiere, Pflege, Sport, Instrumente, Freizeit; `play/go/do`; `I like + -ing, my favourite … is, I'm crazy about` | g m e | pair, term, choice | Bildzonen: Tierkörper (später) |
| `kl5/05-numbers-time-date` | Numbers, time, date | W 3.1.3.7 (2) / S ebd. | Grund- und Ordnungszahlen, Uhrzeit (`quarter past/to, half past, am/pm`), Wochentage, Monate, Datum, Alter, Preise bis 100, Präpositionen der Zeit (`at, on, in`) | g m e | choice, getippt | Figur `uhr(h; m)` (vorhanden) |
| `kl5/06-nouns-pronouns-articles` | Nouns and pronouns | G 3.1.3.8 (1), W (2) | Plural (auch `children, feet, knives`), `a/an/the`, Genitiv (`'s, s'`, of), prop word `one/ones`, Personalpronomen, Possessivbegleiter, `this/that/these/those` | g m e (`one`: Plan nennt es nur in Sek I) | cloze, choice, getippt | – |
| `kl5/07-present-tenses` | Present tenses | G 3.1.3.8 (4)(5) | simple present vs. present progressive, 3. Person -s, `do/does`, Häufigkeitsadverbien und Stellung, Orts- und Zeitadverbien, Signalwörter | g m e | cloze, choice, getippt | Wortform-Tabelle, Satzbau |
| `kl5/08-sentences-questions` | Sentences and questions | G 3.1.3.8 (3), W (2) Modalverben | Satzstellung SPO in Haupt- und Nebensatz, Fragen mit und ohne Fragewort, Kurzantworten, Verneinung, Aufforderungen; `can, must, mustn't, needn't` (`needn't`: Gym) | g m e | choice, cloze, Satzbau | Satzbau |
| `kl5/09-classroom-phrases` | Phrases 1: meet and ask | W 3.1.3.7 (3), 3.1.2 (3) / S 3.1.3.7 (3) | begrüßen, vorstellen, verabschieden, bitten, danken, entschuldigen, nachfragen (`Can you repeat that, please?`), Klassenraumsprache, `and, or, but, because, then`, Postkarte/E-Mail (`Dear …, yours`) | g m e (`may I`, `nice to meet you`: e) | pair, choice, cloze | – |
| `kl5/10-london-and-cities` | Britain: two cities | T 3.1.1 (2) / S 3.1.1 (2) | London (Sehenswürdigkeiten, Themse, U-Bahn), zweite Stadt Edinburgh; UK-Teile, Flagge, Lage; Höflichkeit und Alltag (Schuluniform, Schultag, Linksverkehr) | g m: eine Stadt; e: zwei, mit Geschichte | choice, term, profile, getippt | Karte Britische Inseln |

### 4.2 Klasse 6

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl6/01-present-perfect-irregular-verbs` | Present perfect (Pilot) | G 3.1.3.8 (4) / S ebd. | present perfect simple ohne Gegenüberstellung mit simple past; `ever, never, already, yet, just`; Partizipien Stufe 1 und 2 | m e (g: nur verstehen, `niveau::g` nur an Erkennungsfragen) | cloze, getippt, pair | Wortform-Tabelle |
| `kl6/02-food-and-drink` | Food and eating | T 3.1.1 (1) | Lebensmittel, Mahlzeiten, britische Gerichte, Restaurantbesuch (bestellen, zahlen), `a bottle/slice/piece of` | g m e | pair, choice, term | – |
| `kl6/03-shopping-and-money` | Shopping | T 3.1.1 (1) | Geschäfte, Kleidung, Größen, Pfund und Pence, Verkaufsgespräch (`Can I help you? I'd like …, How much is …?`) | g m e | pair, cloze, choice | – |
| `kl6/04-weather-and-festivals` | Weather and celebrations | T 3.1.1 (1) Wetter, Feste | Wetterwörter, Jahreszeiten, Christmas, Easter, Halloween, Bonfire Night, Pancake Day, Geburtstag, Einladung und Glückwunschkarte | g m e | pair, term, event, choice | Klimadiagramm (später) |
| `kl6/05-town-and-directions` | In town | T 3.1.1 (2), W (6) | Gebäude, Verkehrsmittel, Wegbeschreibung, Bildbeschreibung (`on the left, in the foreground` erst Kl. 7), Wortbildung `un-, -er, -ing` | g m e | pair, choice, getippt | Stadtplan-Schema |
| `kl6/06-quantities-and-comparison` | Countables and comparing | G 3.1.3.8 (1)(2)(6) | countable/uncountable, `much/many, a little/a few, some/any`, Steigerung `-er/-est, more/most, as … as`, unregelmäßig (`good, bad`) | g m e | cloze, choice, getippt | Wortform-Tabelle (Steigerung) |
| `kl6/07-future` | Talking about the future | G 3.1.3.8 (4) | `will` und `going to` je für sich, noch ohne Kontrast | m e; `going to` in g nur verstehen | cloze, choice, Satzbau | Satzbau |
| `kl6/08-modals-and-manner` | Modals and adverbs of manner | W 3.1.3.7 (2), G (5) | `may, have to` (mit Verneinung; `don't have to` ≠ `mustn't`), Adverbien der Art und Weise **rezeptiv** (`slowly, well, fast`) | g m e | choice, cloze | – |
| `kl6/09-everyday-phrases` | Phrases 2: plans and opinions | W 3.1.3.7 (3) / S ebd. | Vorschläge, Wünsche, zustimmen/ablehnen (`Let's …, Why don't we …?, I'd like to`), `before, until, after that`, Meinung (`I think that`), Bilder und Geschichten wiedergeben (`at the beginning`) | g m e (`that's a deal`, `crazy about`: e) | pair, cloze, choice | – |
| `kl6/10-british-regions` | Britain: regions | T 3.1.1 (2) | Scotland und Cornwall: Lage, Landschaft, Sprache, Bräuche; kurz Wales und Yorkshire; Kulturwörter übertragen (`6 pm`, Schuhgröße, Nikolaustag, Guy Fawkes Day) | g m: eine Region; e: zwei | choice, term, profile | Karte Britische Inseln |

### 4.3 Klasse 7

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl7/01-school-life-and-friends` | Me and my group | T 3.2.1 (1) | school life, clubs, friendship, peer group, Zusammenleben, Streit und Versöhnung, Gefühle; `to feel/seem/look + Adjektiv` | g m e | pair, term, choice | – |
| `kl7/02-free-time-sport-music` | Sport, music, role models | T 3.2.1 (1) | Sportarten und Verben, Musik, Vorbilder und ihr Bild in den Medien, Charakteradjektive (`honest, generous`), Sportbericht | g m e | pair, term, choice | – |
| `kl7/03-usa` | The USA | T 3.2.1 Zielkulturen | Geografie, Städte, Schule (high school, grades), Feiertage (Thanksgiving, 4th of July), BE/AE-Wortpaare | g m e | choice, profile, pair, event | Karte USA |
| `kl7/04-past-tenses` | Past tenses | G 3.2.3.8 (1)(4) | past progressive (`when/while`), present perfect ↔ simple past (`since/for, ago`), Nullartikel bei Gebäuden, Institutionen, Eigennamen (`go to school`) | m e; g: present perfect, Rest rezeptiv | cloze, choice, getippt | Zeitleiste der Zeitformen |
| `kl7/05-relative-clauses` | Relative clauses | G 3.2.3.8 (3) | `who, which, that, whose` (bestimmende), contact clauses, `whom` rezeptiv; question tags rezeptiv (nur Sek I genannt) | g m e | cloze, choice, Satzbau | Satzbau |
| `kl7/06-if-and-modals` | If-clauses 1 and modals | G 3.2.3.8 (3), W 3.2.3.7 (2) | conditional I; `could, should, to be able to, to be allowed to` mit Verneinung | g m e | cloze, choice, getippt | Satzbau |
| `kl7/07-adverbs-pronouns-reporting` | Adverbs, pronouns, simple reporting | G (5)(6)(8), W (2) | Adverbien der Art und des Grades, Steigerung der Adverbien, Satzadverbien, `mine/yours`, `myself`, `each other`, `one/you/they` für „man“, reported speech ohne backshift | g m e (Satzadverbien, `man`: in g nur verstehen) | cloze, choice, getippt | – |
| `kl7/08-irregular-verbs-3` | Irregular verbs 3 | G 3.2.3.8 (4) | Stufe 3 (4.7), drei Stammformen | g m e | pair, getippt, cloze | Wortform-Tabelle |
| `kl7/09-phrases-opinion` | Phrases 3: opinion and description | W 3.2.3.7 (3) | begründen (`in my opinion, therefore`), Komplimente, Einladungen und E-Mail-Regeln, `firstly, on the one hand`, Bild und Grafik beschreiben (`in the background, majority`), Inhalte zusammenfassen | g m e (`I'd much rather`, `for instance`: e) | pair, cloze, choice | – |

### 4.4 Klasse 8

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl8/01-town-country-nature` | Where we live | T 3.2.1 (2) / S 3.2.1 (2) | Stadt und Land, Wohn- und Lebensformen, Umwelt und Naturschutz, Konsum; historische Entwicklung (Siedeln, Auswandern) | g m e; historischer Aspekt m e | pair, term, choice | – |
| `kl8/02-identity-and-social-media` | Identity and networks | T 3.2.1 (1) | Identität, peer pressure, soziale Netzwerke, gender relations, Cybermobbing, mental well-being (Gym), Sicherheit im Netz | g m e | pair, term, choice | – |
| `kl8/03-english-around-the-world` | Ireland, India and more | T 3.2.1 Zielkulturen, (3) | Irland, Indien, Südafrika: Lage, Hauptstadt, Sprachen, je wenige gesicherte Fakten; keine Tagesaktualität | g m e | choice, profile, term | Weltkarte |
| `kl8/04-past-perfect-and-duration` | Past perfect, perfect progressive | G 3.2.3.8 (4) | present perfect progressive (`since/for`), past perfect, past perfect progressive **rezeptiv** (Sek I: nur Spalte E) | m e; past perfect in g nur verstehen; pp progressive e | cloze, choice, getippt | Zeitleiste der Zeitformen |
| `kl8/05-if-2-and-linking` | If-clauses 2, adverbial clauses | G 3.2.3.8 (3) | conditional II mit `would, might`; Nebensätze der Zeit, des Grundes, der Folge, des Zwecks, der Einräumung, des Gegensatzes (`as, since, so that, although, whereas`) | g m e (Nebensatzarten: m e) | cloze, choice, Satzbau | Satzbau |
| `kl8/06-passive` | Passive 1 | G 3.2.3.8 (7) | simple present, simple past, present perfect, mit und ohne by-agent | Gym rezeptiv; S: g rezeptiv, m e aktiv | choice, cloze | Satzbau |
| `kl8/07-reported-speech` | Reported speech | G 3.2.3.8 (8) | backshift, Zeit- und Ortsangaben, Fragen (`if/whether`), Aufforderungen (`told me to`), `want/would like sb to do` | m e (`want sb to do`: in g und m nur verstehen) | cloze, choice, getippt | – |
| `kl8/08-irregular-verbs-4` | Irregular verbs 4 | G 3.2.3.8 (4) | Stufe 4 (4.7) | m e | pair, getippt, cloze | Wortform-Tabelle |
| `kl8/09-phrases-discussion` | Phrases 4: discuss and agree | W 3.2.3.7 (2)(3) | Vorschläge, Kompromiss, Verständnis sichern (`Did I get that right?`), Gerundium nach Verben und Präpositionen, `enjoy/avoid + -ing`, formeller Brief (`Dear Sir or Madam, I look forward to`), `school assembly` erklären | g m e (`would it be ok for you if`: e) | pair, cloze, choice | – |
| `kl8/10-word-building-1` | Word families | W 3.2.3.7 (6)(8) | `under-, over-, dis-, -ist, -ship, -ful, -less, -able`; cognates und false friends; umschreiben (Synonym, Antonym, `it's a person who`) | g m e | choice, pair, getippt, term | – |

### 4.5 Klasse 9

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl9/01-world-of-work` | Jobs and applications | Gym 3.3.3.3 (5), 3.3.3.5 (1) / S 3.2.1 (3) | Berufe, Praktikum, Stärken, Bewerbung: `CV, cover letter`, Vorstellungsgespräch | g m e (Sek I E erst Kl. 10 bzw. Gym 9/10) | pair, term, choice, cloze | – |
| `kl9/02-community-and-volunteering` | Making a difference | T 3.3.1 (1) / S 3.3.1 (1) | volunteering, charities, gap year, Schule und Mitwirkung, Geschlechterrollen (`concept of gender`, sachlich) | g m e | pair, term, choice | – |
| `kl9/03-australia` | Australia | T 3.3.1 (4) / S 3.3.1 (3) | Geografie, Bundesstaaten, Sprache (AusE), Geschichte (First Nations, britische Kolonie, Föderation 1901), Schule auf Distanz | e; m g an Grundfakten | choice, profile, event, term | Karte Australien |
| `kl9/04-resources-and-technology` | Resources, tech, consuming | T 3.3.1 (2) | resources, renewable energy, recycling, technischer Wandel, consumer citizenship, fair trade; Grafikwörter (`sharp increase`) | e; Grundwörter m | pair, term, choice | – |
| `kl9/05-passive-advanced` | Passive 2 | Gym G 3.3.3.8 (7) / S 3.3.3.8 (7) | past perfect, future, progressive, Infinitiv, Verben mit zwei Objekten, Verben mit Präposition | m: zwei Objekte und Präposition; e: alles (g wie m laut Sek I 10) | cloze, choice, Satzbau | Satzbau |
| `kl9/06-relatives-and-verb-patterns` | Relative clauses 2, verb patterns | G 3.3.3.8 (1)(3), W 3.3.3.7 (2) | bestimmende ↔ nicht bestimmende Relativsätze (Komma), Nullartikel bei Abstrakta, `used to, be supposed to, make/let sb do sth` | m e; Nullartikel e | cloze, choice, getippt | – |
| `kl9/07-word-building-2` | Word families 2 | W 3.3.3.7 (6) | `-ion, -ment, -al, mis-, dis-, im-, il-, in-, de-`, compounding, conversion (Sek I) | g m e | choice, getippt, pair | – |
| `kl9/08-phrases-argument` | Phrases 5: argue politely | W 3.3.3.7 (3), 3.3.2 (3) | Argument und Gegenargument, höflich widersprechen (`I see your point, but`), `furthermore, however, despite, as a consequence`, Gespräch lenken | g m e (indirekte Formen, `a case in point`: e) | pair, cloze, choice | – |
| `kl9/09-tricky-verbs` | Verbs that get mixed up | eigene Ergänzung zu G (4) | `lie/lay, rise/raise, fall/fell, hang/hanged, find/found`, `overcome, undergo, withdraw, foresee`; Wiederholung Stufe 1–4 | m e | choice, getippt | Wortform-Tabelle |

### 4.6 Klasse 10

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl10/01-growing-up` | Rights, duties, generations | T 3.3.1 (3) / S 3.3.1 (2) | rights and responsibilities, Volljährigkeit in GB/USA, Generationen, Mobilität, initiation | g m e (initiation, Mobilität: e) | pair, term, choice | – |
| `kl10/02-media-and-privacy` | Media and me | T 3.3.1 (5) | privacy, data, digital detox, Nachrichten prüfen, Quellen und Urheberrecht, Werbung | e; Grundwörter g m | pair, term, choice | – |
| `kl10/03-canada-and-identity` | Canada, regional identity | T 3.3.1 (4) / S 3.3.1 (3) | Provinzen, Englisch und Französisch, First Nations, Inuit, Geschichte; Identität durch Geografie, Sprache, Geschichte, Religion (Vergleich Schottland/Nordirland) | g m e | choice, profile, event, term | Karte Kanada |
| `kl10/04-if-3-and-adverbials` | If-clauses 3 | G 3.3.3.8 (3) / S ebd. | conditional III, gemischt mit I und II zur Wiederholung; Reihenfolge mehrerer Adverbialbestimmungen (Sek I; g nur verstehen) | g m e | cloze, choice, Satzbau | Satzbau |
| `kl10/05-infinitive-and-participle` | Infinitive and participle constructions | G 3.3.3.8 (3) | Ersatz für Nebensätze, **rezeptiv** | g m e | choice (Bedeutung erkennen), pair | – |
| `kl10/06-later-and-having-done` | Future forms and causatives | S 3.3.3.8 (4), W 3.3.3.7 (2) | future progressive, future perfect (rezeptiv), `have sth done`, `be to` | S: g m e (`have sth done`: m e; `be to`: e); in Gym 9/10 nicht genannt | cloze, choice | Zeitleiste der Zeitformen |
| `kl10/07-formal-writing-and-mediation` | Formal letters and mediating | 3.3.3.5 (1), 3.3.3.6 | formelle E-Mail (`to whom it may concern, with reference to, yours sincerely`), Sprechabsichten (Zweifel, Kritik) höflich übertragen, Kulturwörter (`Vereinskultur, Wertstoffhof, homecoming`) | g m e | cloze, choice, pair, Satzbau | – |
| `kl10/08-texts-and-films` | Talking about texts and films | 3.3.4, W 3.3.3.7 (3) | Textsorten, `narrator, point of view, setting, protagonist`, `camera techniques, lighting, sound effects`, comment, cartoon, Statistik beschreiben | g m: Zusammenfassen; e: Analysebegriffe | term, pair, choice | Kamera-Einstellungsgrößen (eigene SVG) |

Paketzahl: Klasse 5: 10, 6: 10, 7: 9, 8: 10, 9: 9, 10: 8, zusammen 56.

### 4.7 Unregelmäßige Verben (eigene Stufen, der Plan nennt keine Liste)

Jedes Verb steht in genau einer Stufe; Stufe 1 enthält alle Verben aus dem Paare-Paket des Piloten kl5/02.

- **Stufe 1 (Kl. 5):** be, become, begin, break, bring, buy, catch, come, cut, do, draw, drink, drive, eat, fall, feel, find, fly, forget, get, give, go, have, hear, know, leave, lose, make, meet, put, read, run, say, see, sing, sit, sleep, speak, stand, swim, take, teach, tell, think, wear, write
- **Stufe 2 (Kl. 6):** blow, build, choose, feed, fight, grow, hide, hit, hold, hurt, keep, learn, mean, pay, ride, ring, sell, send, shut, spend, steal, throw, understand, wake, win, show
- **Stufe 3 (Kl. 7):** bend, bite, burn, cost, deal, dig, dream, freeze, hang, lay, lead, lend, let, lie, light, set, shake, shine, shoot, smell, spell, spill, stick, sting, swear, sweep, swing, tear
- **Stufe 4 (Kl. 8):** arise, bear, beat, bet, bind, bleed, breed, burst, cast, cling, creep, flee, fling, forbid, forecast, forgive, kneel, leap, lean, quit, rise, seek, sew, shrink, sink, slide, split, spread, stride, strike, strive, swell, upset, weave, weep, wring

### 4.8 Jede Struktur des Plans genau einmal (Kontrolle)

| Klasse | Grammatik (3.x.3.8) und grammatische Redemittel (3.x.3.7) |
|---|---|
| 5 | Plural, Artikel, Genitiv, prop word one, Personalpronomen, Possessivbegleiter, Demonstrativa, Präpositionen, Zahlen, Datum/Uhrzeit, Satzstellung, Fragen, Kurzantworten, Verneinung, Aufforderung, simple present, present progressive, simple past, Adverbien Ort/Zeit/Häufigkeit, can, must, need |
| 6 | countable/uncountable, Quantifizierer, some/any, Steigerung Adjektive, present perfect simple, will, going to, may, have to, Adverbien der Art (rezeptiv), Gerundium bei Vorlieben |
| 7 | Nullartikel (Gebäude, Institutionen, Namen), past progressive, present perfect/simple past, Adverbien Art/Grad, Steigerung Adverbien, Satzadverbien, bestimmende Relativsätze, contact clauses, question tags, conditional I, could, should, be able/allowed to, Possessiv-, Reflexiv-, Indefinitpronomen, „man“, Adjektive nach Verben des Empfindens, reported speech ohne backshift |
| 8 | present perfect progressive, past perfect, past perfect progressive, conditional II, conditional forms, might, would, Adverbialsätze, Passiv 1, reported speech mit backshift (Fragen, Aufforderungen), want/would like sb to do, Gerundium allgemein |
| 9 | Passiv 2, nicht bestimmende Relativsätze im Kontrast, Nullartikel bei Abstrakta, used to, be supposed to, make/let sb do |
| 10 | conditional III, Folge der Adverbialbestimmungen, Infinitiv- und Partizipialkonstruktionen, future progressive, future perfect, have sth done, be to |

Abweichungen: **reported speech ohne backshift** verlangt Sek I Spalte E schon in Klasse 5/6 (hier einmal in Kl. 7). `have got` und `to be` stehen nicht in den Strukturlisten (Grundschulstoff, im Piloten kl5/01). Mehrere Strukturen aus Sek I Klasse 10 liegen wegen der Gymnasialfolge in Kl. 9 (Passiv 2, used to, make/let).

## 5. Werkzeug- und Bildwünsche

| Nr. | Wunsch | Für | Parameter/Beschreibung |
|---|---|---|---|
| W1 | **Wortform-Tabelle** (Verbformen) | Verbpakete, kl5/07, kl6/01, kl6/06 | Zeilen (Grundform, past, participle bzw. Personen oder Steigerungsstufen), vorgegebene und leere Zellen, Bedeutung deutsch; je Zelle mehrere gültige Formen; Prüfung streng; Falschformen wie `goed` |
| W2 | **Satzbau** (Wörter ordnen) | kl5/07–08, kl6/07, kl7/05–06, kl8/05–06, kl9/05, kl10/04, /07 | Zielsatz als Bausteine (Wortgruppen), weitere gültige Reihenfolgen, ablenkende Bausteine (`does`/`do`), deutsche Vorgabe; per Antippen und mit Steuerkreuz |
| W3 | **Getippte Antwort mit Strenge je Paket** | alle Grammatik- und Verbpakete | Feld oder Schlagwort „streng“, das die Spieloption „Tippfehler“ übersteuert; Kurzformen gleichwertig (`isn't` = `is not`) |
| W4 | **Karten** (Natural Earth) | kl5/10, kl6/10, kl7/03, kl8/03, kl9/03, kl10/03 | Ausschnitt (Britische Inseln, USA, Australien, Kanada, Welt), Zonen für Städte, Regionen, Staaten |
| W5 | **Bildzonen-Tafeln** (`hotspot`, neue Tafeln) | kl5/03, kl5/04, kl6/02–03, kl6/05 | Zimmer, Stadtplan, Laden, Körper bzw. Kleidung, ohne Schrift im Grundkörper |
| W6 | Zeitleiste der Zeitformen | kl7/04, kl8/04, kl10/06 | Sprechzeitpunkt, Punkt/Strecke/Wiederholung; zur Wahl der passenden Form |
| W7 | Aussprache mit Ton (später) | alle Wortschatzpakete | Wort anhören bzw. Betonung wählen; Klänge nur nach Auswahl durch Cornelius. Ohne Ton: einzelne `choice`-Notizen zu Lautschrift und Wortbetonung (Plan 3.x.3.9) |

Vorhanden und nutzbar: `choice`, `pair`, `cloze`, `term`, `profile`, `event`, getippte Textantwort mit Alternativen, Figur `uhr(…)`.

## 6. Offene Fachfragen

1. Sollen Sek-I-Kinder in Klasse 9 die Pakete sehen, deren Stoff ihr Plan erst in Klasse 10 führt (kl9/05, /06), oder sollen solche Notizen zusätzlich `klasse::10` tragen?
2. Stimmt die Verteilung der Doppelklassen (simple past in 5, present perfect in 6, wie in den Piloten; Passiv und reported speech in 8)? Vor dem Bau mit einer Lehrkraft bzw. einem Stoffverteilungsplan abgleichen.
3. Britisches Englisch als Standard mit amerikanischen Nebenformen einverstanden? Welche zweite Stadt und welche Regionen (vorgeschlagen: Edinburgh; Scotland, Cornwall)?
4. Zwei Länder in Kl. 9/10: Australien und Kanada (Beispiele des Gymnasialplans) oder auch Indien/Südafrika ausführlicher?
5. Abfragerichtung der Vokabelpaare: beide Richtungen getippt, oder Deutsch→Englisch nur als Auswahl in Klasse 5?
6. „Aktuelle Themen und Ereignisse“ bekommen bewusst kein Paket (veraltet schnell) – einverstanden?
7. Hörverstehen, freies Sprechen und Schreiben sind nicht abfragbar; abgedeckt sind nur ihre sprachlichen Mittel.
