# Französisch-Lernpakete nach dem Bildungsplan Baden-Württemberg (2. Fremdsprache: Gymnasium und Sekundarstufe I, Klasse 6–10)

Stand: 21.12.2026, Themenplan. Gebaut und fachlich gegengelesen: ein Grundstock von 5 Paketen unter `content/franzoesisch/` (22.12.2026), die übrigen Pakete dieses Plans stehen noch aus. Baut auf dem Lernen-Hub und den Regeln aus [Mathe-Lernpakete](mathe-lehrplan-bw.md) auf; Lernarten siehe [Weitere Fächer](lernen-weitere-faecher-recherche.md).

## 1. Quelle und Stand

Alle Seiten am 21.12.2026 abgerufen.

- **Gymnasium, Französisch als zweite Fremdsprache (F2), V3.0** („Überarbeitete Fassung vom 23. März 2026“): `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_F2(V3.0)`. Gliederung: 3.1 Klassen 6/7/8, 3.2 Klassen 9/10, 3.3 Klasse 11, 3.4/3.5 Kursstufe.
- **Sekundarstufe I, Französisch als zweite Fremdsprache – Wahlpflichtfach (F2), V2** (vom 10.3.2025 laut Seite „Inkrafttreten“): `https://www.bildungsplaene-bw.de/,Lde/LS/BP2016BW_ALLG_SEK1_F2` mit den Unterseiten `…/BP2016BW_ALLG_SEK1_F2_IK_<6-7-8-9|10>_<kapitel>`. Gliederung: 3.1 Klassen 6/7/8/9, 3.2 Klasse 10, je Spalten G, M, E. Für F2 Sek I führt die Seite „Inkrafttreten“ **keine V3.0**. Die Seiten selbst tragen keine Fassungsangabe; die Adressen mit und ohne Endung `.V2` lieferten in den verglichenen Kapiteln denselben Text.
- **Gültigkeit** (Seite `https://www.bildungsplaene-bw.de/32504784`): Gym V3.0 gilt ab 1.8.2026 für Eintritte in Klasse 6 oder 7 im Schuljahr 2026/27, wächst also auf; höhere Klassen laufen 2026/27 noch nach V2. Sek I V2 gilt ab 1.8.2025 für Eintritte in Klasse 6 oder 7.
- **Nicht gelesen bzw. nicht geprüft:** Gymnasium Kapitel 3.3 nur Grammatik und Aussprache (Klasse 11, außerhalb des Auftrags), 3.4/3.5 gar nicht; Beispielcurricula, Synopsen, Operatorenliste; die alte Fassung (Gym V2, Sek I V1) wurde nicht verglichen; keine Prüfung durch eine Fachlehrkraft. Französisch als **erste** Fremdsprache (F1, ab Klasse 5) ist nicht Teil dieses Plans.
- **Der Plan nennt keine Wortliste und keine Wortzahl.** Alle Wörter, Wortfelder je Klasse, Beispielsätze und Mengen unten sind eigene Festlegungen; Vokabeln werden selbst geschrieben (kein Lehrwerk).
- **Aufteilung auf Klassen: eigene, nicht amtlich.** Gym 6/7/8 und 9/10, Sek I 6–9 sind Blöcke. Gedacht ist in Lernjahren: Klasse 6 = 1. Lernjahr … Klasse 10 = 5. Lernjahr. Ein Lehrwerk kann eine Struktur früher oder später bringen.

## 2. Regeln für die Pakete

- **Ablage:** `content/franzoesisch/kl<n>/<nn>-<thema>/` (eine gemeinsame Reihe für Gymnasium und Sek I), je Notiztyp eine Datei.
- **Schlagwörter** je Notiz: `fach::franzoesisch`, `klasse::<n>`, `niveau::g`, `niveau::m`, `niveau::e` (mehrere möglich). Gymnasium ist `e`; eine Notiz mit `e` kann also aus dem Gym-Plan oder aus der E-Spalte Sek I stammen.
- **Stapel:** `Brett & Blatt::Französisch::<Thema>`. **guid:** `bub:franzoesisch:kl<n>-<nn>:<art>-<kennung>`.
- **Umfang:** etwa 40–80 Notizen je Paket. Wortschatz und Grammatik getrennt, Verbformen in eigenen Konjugationspaketen.
- **Wortschatz:** `pair` (Französisch – Deutsch), Nomen immer mit Artikel bzw. Genus, Adjektive mit beiden Formen; dazu `cloze`-Sätze (Wendungen, Kollokationen) und `choice`. Rechtschreibreform 1990 berücksichtigen (beide Schreibungen als Lösung zulassen, z. B. „le week-end / le weekend“).
- **Grammatik:** `cloze` und `choice` mit typischen Fehlern als Falschantworten; getippte Antwort für Formen.
- **Aussprache:** nur, was ohne Mikrofon abfragbar ist (stumme Endungen, liaison, Gleichklang, Zuordnung Schreibung–Laut); Hörfragen erst mit französischer Sprachausgabe.
- **Vor dem Bau nötig (Code):** `franzoesisch/` in `OFFICIAL_SUBJECTS` (`packages/ui/src/packs/learnTopics.ts`); Akzent-Prüfung beim Tippen (Abschnitt 5, Nr. 1).

## 3. Bestand im Repo

Unter `content/` gibt es **kein** Französisch-Paket (`content/franzoesisch/` fehlt). Verwandt sind nur einzelne Sachfragen mit Frankreich-Bezug in `content/kompendium/` (vor allem `orte.txt`, `geschichte.txt`, `kunst.txt`, `sport.txt`, deutsch gestellt) und ein Eintrag zur Französischen Revolution in `content/klassenspiele/zeitstrahl.txt`. Sie taugen als Ideenquelle für die Landeskundepakete, nicht als Sprachlernstoff.

## 4. Themenplan

Kürzel in der Spalte Plan-Kapitel: „Gym 3.1.3.8 (4)“ = Gymnasium, Grammatik Klasse 6/7/8, Teilkompetenz 4; „Sek 3.2.…“ = Sek I Klasse 10. Kapitelendungen: .1 Themen, .2 interkulturell, .3.7 Wortschatz, .3.8 Grammatik, .3.9 Aussprache.

### Klasse 6 (1. Lernjahr)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl6/01-wortschatz-ich-klasse` | Begrüßen, sich vorstellen, Französisch im Unterricht | 3.1.3.7 (1), 3.1.2 (1) / 3.1.3.7 (1), 3.1.2 (1) | salut, bonjour, Name, Alter, Wohnort, Herkunft, Befinden; Bitte, Dank, Anrede tu/vous; le français en classe (Arbeitsanweisungen, Nachfragen), Schulsachen, Zahlen 0–20, Farben | g m e | pair, cloze, choice | französische Sprachausgabe |
| `kl6/02-wortschatz-familie-zuhause` | Familie, Wohnen, Haustiere | 3.1.1 (1) / 3.1.1 (1) | Verwandte, Wohnung, Zimmer, Möbel, Haustiere, erste Adjektive zum Beschreiben | g m e | pair, cloze, hotspot | Bildtafel Zimmer |
| `kl6/03-wortschatz-schule-zeit` | Schule, Schulsystem, Tagesablauf | 3.1.1 (1) / 3.1.1 (1) | Fächer, Personen und Orte der Schule, collège/6e, Stundenplan, Wochentage, Monate, Datum, Uhrzeit, Zahlen bis 100 (70–99), la rentrée | g m e | pair, choice, cloze | Uhr-Figur `uhr(h; m)` aus `figures.ts` |
| `kl6/04-wortschatz-freizeit` | Hobbys, Sport, Musik | 3.1.1 (1) / 3.1.1 (1) | faire du/de la, jouer à/de, Sportarten, Instrumente, Wochenende, mögen und nicht mögen (j'aime, je déteste) | g m e | pair, cloze, choice | – |
| `kl6/05-grammatik-nomen-artikel` | Nomen und Begleiter | 3.1.3.8 (1), (9), (10) / 3.1.3.8 (1), (9), (10) | Genus, Singular/Plural (-s, -x, -aux), bestimmter und unbestimmter Artikel (le, la, l', les, un, une, des), zusammengezogener Artikel (au, aux, du, des), Possessivbegleiter (mon … leurs, auch mon amie) | g m e | cloze, choice | – |
| `kl6/06-grammatik-satz` | Erste Sätze | 3.1.3.8 (1), (3), (6), (7), (8) / ebenso | Subjektpronomen, unverbundene Pronomen (moi, toi …), Adjektivangleichung und -stellung, Ortspräpositionen (dans, sur, sous, devant, derrière, chez), il y a, Intonationsfrage, est-ce que, Fragewörter (qui, que, où, quand, pourquoi, combien, comment), ne … pas, Imperativ | g m e | cloze, choice, hotspot | Bildtafel Zimmer; Satzbau-Kacheln |
| `kl6/07-konjugation-praesens-grundverben` | Präsens: -er, être, avoir, aller, faire | 3.1.3.8 (4) / 3.1.3.8 (4) | regelmäßige -er-Verben (mit manger, commencer, s'appeler nur als Formel), être, avoir (Alter), aller (à + Ort), faire (de + Sport) | g m e | Wortform-Tabelle, cloze, choice | Wortform-Tabelle |
| `kl6/08-landeskunde-alltag-aussprache` | Alltag in Frankreich, Lautung | 3.1.1 (1), 3.1.2 (1), 3.1.3.9 / 3.1.1 (1), 3.1.3.9 | bise, Höflichkeit, Essenszeiten, Schultag, Feste im Jahr; stumme Endungen, Nasale, liaison obligatoire (les amis, ils ont), Sonderzeichen é è ê ç | g m e | choice, pair, term | Sprachausgabe |

### Klasse 7 (2. Lernjahr)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl7/01-wortschatz-stadt-einkaufen` | Stadt, Wege, Einkaufen | 3.1.3.7 (1) / 3.1.3.7 (1) | Gebäude, Verkehrsmittel, Wegbeschreibung, Läden, Preise, Euro, Kleidung (eigene Ergänzung), Zahlen bis 1000 | g m e | pair, cloze, hotspot | Bildtafel Stadtplan |
| `kl7/02-wortschatz-essen` | Essen und Trinken | 3.1.1 (1) / 3.1.1 (1) | Mahlzeiten, Lebensmittel, Rezept, Restaurant, Tischsitten, Vorlieben | g m e (Tischsitten auch Sek 3.1.2 (1)) | pair, cloze, choice | Bildtafel gedeckter Tisch |
| `kl7/03-wortschatz-feste-ferien` | Feste, Ferien, Wetter | 3.1.1 (1) / 3.1.1 (1) | Noël, la galette des Rois, la Chandeleur, Pâques, 14 juillet, Geburtstag, Einladung, Verabredung, Jahreszeiten, Wetter, Unterkunft und Reise | g m e | pair, choice, event | – |
| `kl7/04-grammatik-mengen-begleiter` | Mengen und Begleiter | 3.1.3.8 (1), (6), (10) / ebenso | Teilungsartikel (du, de la, de l'), de nach Menge und Verneinung, beaucoup/peu/assez/trop/plus/moins/autant de, Demonstrativbegleiter (ce, cet, cette, ces), quel/quelle, Ordnungszahlen | g m e; Ordnungszahlen m e (Sek G erst 10) | cloze, choice | – |
| `kl7/05-grammatik-pronomen-verneinung` | Ersetzen, verneinen, anschließen | 3.1.3.8 (1), (7), (13) / 3.1.3.8 (1), (7), (13) | direkte Objekte und Objektpronomen (me, te, le, la, les …) mit Stellung; Relativpronomen qui, que, où; ne … plus, rien, jamais, pas encore; il faut + Infinitiv | Objektpronomen m e; qui/que g nur rezeptiv; Verneinungen g m e; il faut e (g ab 10) | cloze, choice | Satzbau-Kacheln |
| `kl7/06-konjugation-praesens-ir-re` | Präsens: -ir, -re, unregelmäßige, reflexive, futur composé | 3.1.3.8 (1), (3), (4), (13) / ebenso | finir, partir, dormir, attendre, prendre, mettre, venir, dire, voir, pouvoir, vouloir, devoir, se lever u. a.; futur composé (aller + Infinitiv) | g m e; reflexive Verben m e | Wortform-Tabelle, cloze, choice | Wortform-Tabelle |
| `kl7/07-konjugation-passe-compose` | Passé composé | 3.1.3.8 (4) / 3.1.3.8 (4) | mit avoir und être, Partizipien (-é, -i, -u, unregelmäßige), Angleichung bei être, reflexive Verben, Stellung von ne … pas | g m e; reflexive m e | Wortform-Tabelle, cloze, choice | Wortform-Tabelle |
| `kl7/08-landeskunde-paris-staedte` | Paris und weitere Städte | 3.1.1 (2) / 3.1.1 (2) | Paris, Lyon, Marseille, Strasbourg: Lage und Sehenswürdigkeiten (Gym und Sek E mindestens drei Städte, Sek G/M eine) | g m e | choice, profile, pair, hotspot | Karte Frankreich |

### Klasse 8 (3. Lernjahr)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl8/01-wortschatz-medien-jugendkultur` | Medien, Musik, Comics | 3.1.1 (1) / 3.1.1 (1) | Handy, Internet, soziale Medien, Film, Musik, bande dessinée, einige Ausdrücke des français familier | g m e; familier m e | pair, cloze, choice | – |
| `kl8/02-wortschatz-gefuehle-meinung` | Gefühle, Freundschaft, Meinung | 3.1.3.8 (2), (12), 3.1.3.3 (4) / 3.1.3.8 (2), 3.1.3.3 (4) | Gefühlsadjektive, Charakter, Streit und Versöhnung, Zustimmung/Ablehnung, je pense que, je trouve que, je préfère, je voudrais, j'aimerais, je suis content de + Infinitiv | g m e | pair, cloze, choice | – |
| `kl8/03-wortschatz-reisen-regionen` | Landschaft, Unterwegs, Körper und Gesundheit | 3.1.1 (3) / 3.1.1 (3) | Landschaften, Himmelsrichtungen, Reiseprobleme, Körperteile, beim Arzt (Körper als eigene Ergänzung) | g m e | pair, cloze, hotspot | Karte; Schema Körper |
| `kl8/04-grammatik-pronomen` | Indirekte Objektpronomen, y, en, Indefinita | 3.1.3.8 (1), (8) / 3.1.3.8 (1), (8) | lui, leur, me, te, nous, vous; Verben mit à; y und en in festen Wendungen (j'y vais, j'en ai marre); quelqu'un, quelque chose, tout, chaque, certain | lui/leur m e; y/en, Indefinita e (Sek G/M: y/en ab 10) | cloze, choice | Satzbau-Kacheln |
| `kl8/05-grammatik-vergleich-verbinden` | Vergleichen, Adverbien, Begründen | 3.1.3.8 (8), (11), (14), 3.1.3.7 (5) / ebenso | plus/moins/aussi … que, le plus, meilleur; toujours, encore, déjà, là-bas, ici, bien, mal, vraiment; Adverbien auf -ment erkennen; parce que, comme, c'est pourquoi, alors, donc, par contre, pour + Infinitiv; quand, où, depuis que, pendant que | g m e; Sek G bei Vergleichen nur verstehen | cloze, choice | – |
| `kl8/06-grammatik-weitergeben` | Indirekte Rede, höfliche Vorschläge, Register | 3.1.3.8 (6), (7), (13), (15) / 3.1.3.8 (6), (7), (17) | il dit que, il demande si, il veut savoir si (Präsens); on pourrait, il faudrait als feste Wendungen; ne … personne, ne … non plus; code oral (j'aime pas, t'as) | indirekte Rede m e (g ab 10); code oral e; Verneinung e (g ab 10) | cloze, choice | – |
| `kl8/07-konjugation-imparfait` | Imparfait | 3.1.3.8 (4) / 3.1.3.8 (4) | Bildung aus der nous-Form, être, Besonderheiten (mangeais, commençais), Signalwörter | g m e; Sek G vor allem rezeptiv | Wortform-Tabelle, cloze, choice | Wortform-Tabelle |
| `kl8/08-landeskunde-region-frankophonie` | Eine Region und ein frankophones Land | 3.1.1 (3), (4) / 3.1.1 (3), (4) | Beispiele Bretagne, Alsace, Provence; Belgien, Schweiz, Luxemburg, Québec; bekannte Figuren und Personen (Comicfiguren, Sport, Musik) | g m e; Personen verbindlich nur e | choice, profile, pair, term | Karte Frankreich und Welt |

### Klasse 9 (4. Lernjahr)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl9/01-wortschatz-beruf-bewerbung` | Berufswelt | 3.2.3.7 (1), 3.2.3.5 (1) / 3.1.3.7 (1), 3.1.3.5 (1) | Berufe, Praktikum, Lebenslauf, Vorstellungsgespräch, formeller Brief (Anrede, Schlussformel), Pläne | g m e | pair, cloze, choice | – |
| `kl9/02-wortschatz-umwelt-austausch` | Umwelt, Austausch, Alltagskultur | 3.2.1 (1), 3.2.2 (2), (3) / 3.1.2 (2), (3) | Müll, Verkehr, Energie, Konsum; Gastfamilie, Schüleraustausch, Missverständnisse; Schule im Vergleich | g m e | pair, cloze, choice | – |
| `kl9/03-konjugation-futur-conditionnel` | Futur simple und conditionnel présent | 3.2.3.8 (3), (4), (13) / 3.1.3.8 (4), 3.2.3.8 (3), (13) | Stämme (ser-, aur-, ir-, fer-, pourr-, voudr-, verr-, viendr-), Höflichkeit, Wunsch, Vorschlag | futur simple m e; conditionnel m e, häufige Formen g | Wortform-Tabelle, cloze, choice | Wortform-Tabelle |
| `kl9/04-konjugation-subjonctif` | Subjonctif présent | 3.2.3.8 (2), (3), (12), (13) / 3.1.3.8 (2), (3), (12), (13); 3.2.3.8 (2), (3) | Bildung, être, avoir, faire, aller, dire, mettre, prendre, venir; Auslöser: je trouve bien que, je n'aime pas que, c'est formidable que, je veux que, j'aimerais que, il (ne) faut (pas) que, il est important/nécessaire que, je suis heureux/content que, il est triste que, il est possible que | e (Sek E ab 6–9); g m ab Sek 10 | Wortform-Tabelle, cloze, choice | Wortform-Tabelle |
| `kl9/05-grammatik-zeiten-bedingung` | Vergangenheit erzählen, Bedingungen | 3.2.3.8 (4), (5), (13), (1) / 3.2.3.8 (15) | passé composé gegen imparfait (Handlungskette, Hintergrund); si + présent/futur, si + imparfait/conditionnel; gérondif (Art und Weise; Bedingung nur verstehen); Passiv im Präsens verstehen | si-Sätze: g verstehen, m häufige, e; Kontrast, gérondif, Passiv: e | cloze, choice, pair | Zeitleiste |
| `kl9/06-grammatik-relativ-fragen` | Relativsätze, Hervorhebung, Fragen | 3.2.3.8 (1), (2), (6) / 3.1.3.8 (1), (6), 3.2.3.8 (1) | ce qui, ce que (auch vorangestellt: Ce qui m'étonne …), à qui, de qui; dont und lequel/laquelle verstehen (lequel Sek E auch anwenden); c'est … qui/que; pour qui, à quoi; Inversionsfrage verstehen; il me dit de / il m'a demandé de | ce qui/ce que m e (g ab 10); Inversion g m e; c'est … qui, lequel e | cloze, choice | Satzbau-Kacheln |
| `kl9/07-grammatik-en-verneinung-adverbien` | en, Einschränken, Adverbien | 3.2.3.8 (1), (7), (8), (10), (11), (14) / 3.1.3.8 (7), 3.2.3.8 (7), (8), (10), (14) | en bei Mengen (j'en achète trois, il n'y en a pas, j'en ai besoin); quelques; personne ne, rien ne, ne … que; Adverbien auf -ment, -amment, -emment; Steigerung der Adverbien; par conséquent, pourtant, enfin; à la fin de, il y a + Zeit | en: m e (g verstehen); ne … que m e; personne ne/rien ne e | cloze, choice | – |
| `kl9/08-landeskunde-geographie-partnerschaft` | Geografie Frankreichs, deutsch-französische Zusammenarbeit | 3.2.1 (1), (3), (5) / 3.1.1, 3.2.1 (3) | Flüsse, Gebirge, Meere, Nachbarländer, Regionen, outre-mer; Élysée-Vertrag 1963, Vertrag von Aachen 2019, OFAJ, Städtepartnerschaften | g m e; Zusammenarbeit e | choice, event, hotspot, estimate | Karte Frankreich |

### Klasse 10 (5. Lernjahr)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl10/01-wortschatz-gesellschaft-medien` | Gesellschaft, Zukunft, Medien | 3.2.3.7 (1), (3) / 3.2.3.7 (1), (3) | Zusammenleben, Vielfalt, Engagement, Europa, Medienkritik, Werbung; français familier und langage des jeunes mit Entsprechung im Standard | g m e | pair, cloze, choice | – |
| `kl10/02-wortschatz-texte-diskussion` | Über Texte sprechen und schreiben | 3.2.3.7 (5), (7), 3.2.4 / 3.2.3.7 (5), (7), 3.2.4 | Konnektoren (voilà pourquoi, par conséquent), Bildbeschreibung, Inhaltsangabe, Kommentar, Synonyme, Antonyme, Wortfamilien, Umschreibungen | g m e; Antonyme/Synonyme e | pair, cloze, choice | Bild zum Beschreiben |
| `kl10/03-konjugation-plusqueparfait-conditionnel-passe` | Plus-que-parfait, conditionnel passé, weitere Verben | Gym erst Kl. 11 (3.3.3.8 (4), (13)) / 3.2.3.8 (4), (13), (15) | beide Zeiten mit avoir/être; weitere unregelmäßige Verben, auch im imparfait | plus-que-parfait m e; conditionnel passé e; Imparfait-Ausbau g | Wortform-Tabelle, cloze, choice | Wortform-Tabelle |
| `kl10/04-grammatik-zeitenfolge` | Zeitenfolge, Bedingung in der Vergangenheit | 3.2.3.8 (8) / 3.2.3.8 (6), (8), (15) | indirekte Rede mit Zeitenfolge; si + plus-que-parfait + conditionnel passé; avant de, après avoir/être | Zeitenfolge m e; si Vergangenheit e; avant de/après: Sek e, Gym rezeptiv | cloze, choice | Zeitleiste; Satzbau-Kacheln |
| `kl10/05-grammatik-pronomen-verknuepfung` | Demonstrativpronomen, subjonctif erweitert, Verknüpfungen | 3.2.3.8 (14), (15) / 3.2.3.8 (1), (2), (7), (10), (14), (17) | celui, celle, ceux, celles; je crois que + Indikativ, je ne crois pas que + subjonctif; subjonctif nach Konjunktionen (pour que, bien que); ne … ni … ni, ni … ni … ne; la plupart des, bien des; sans + Infinitiv; Herausstellung (Marie, elle est sympa) | celui g m e; übrige e; code oral g m e | cloze, choice | – |
| `kl10/06-landeskunde-frankophonie-persoenlichkeiten` | Frankophonie, weitere Städte und Personen | 3.2.1 (2), (4) / 3.2.1 (2), (3), (4) | eine frankophone Stadt (z. B. Montréal, Dakar, Bruxelles), zwei weitere Städte Frankreichs, weitere Region; Persönlichkeiten aus Sport, Film, Musik, Literatur, Geschichte | g m e | choice, profile, term, event | Karte Welt |

### Strukturregister (jede Grammatikstruktur hat genau eine Klasse)

| Klasse | Strukturen |
|---|---|
| 6 | Genus, Plural; bestimmter, unbestimmter, zusammengezogener Artikel; Possessivbegleiter; Subjekt- und unverbundene Pronomen; Adjektive; Ortspräpositionen; il y a; Intonationsfrage, est-ce que, Fragewörter; ne … pas; Imperativ; Präsens -er, être, avoir, aller, faire |
| 7 | Teilungsartikel, Mengenangaben; Demonstrativbegleiter; quel; Grund- und Ordnungszahlen (Grundzahlen ab 6); direkte Objektpronomen; qui, que, où; ne … plus/rien/jamais/pas encore; il faut + Infinitiv; Präsens -ir, -re, unregelmäßige und reflexive Verben; pouvoir, vouloir, devoir; futur composé; passé composé mit Angleichung |
| 8 | imparfait; indirekte Objektpronomen; y/en in Wendungen; Indefinita (außer quelques); Steigerung der Adjektive; ursprüngliche und häufige Adverbien; einfache Konnektoren, Adverbialsätze, pour + Infinitiv; indirekte Rede/Frage im Präsens; on pourrait, il faudrait, j'aimerais als Wendungen; Meinungs- und Gefühlswendungen mit Infinitiv; ne … personne, non plus; code oral (Elision) |
| 9 | futur simple; conditionnel présent; subjonctif présent mit häufigen Auslösern; si-Sätze der Gegenwart; passé composé/imparfait im Kontrast; gérondif; Passiv Präsens (rezeptiv); ce qui/ce que, Relativpronomen mit Präposition, dont, lequel; Hervorhebung; Fragen mit Präposition, Inversion; Infinitiv mit de nach dire/demander; en bei Mengen; quelques; personne ne, rien ne, ne … que; abgeleitete Adverbien und ihre Steigerung; konsekutive und adversative Konnektoren; weitere Zeitangaben |
| 10 | plus-que-parfait; conditionnel passé; Zeitenfolge; si-Sätze der Vergangenheit; avant de, après avoir/être; Demonstrativpronomen; je (ne) crois (pas) que; subjonctif nach Konjunktionen; ne … ni … ni; la plupart des, bien des; sans + Infinitiv, konzessive Verknüpfungen; Herausstellung |

Nicht eingeplant, weil der Gym-Plan sie erst in Klasse 11 nennt und Sek I sie nicht führt: y produktiv (je m'y intéresse), celui qui im Relativsatz als eigenes Thema, auquel/pour lequel, gérondif konzessiv, absolute Frage, ne … aucun, je me réjouis de, autant que, après que/avant que/jusqu'à ce que.

## 5. Werkzeug- und Bildwünsche

| Nr. | Werkzeug/Figur | Für | Nötige Parameter bzw. Verhalten |
|---|---|---|---|
| 1 | **Strenge Akzentprüfung** beim Tippen (neu, Option je Paket oder Notiz) | alle Französischpakete, besonders Konjugation | `checkTextAnswer` ignoriert heute Akzente (`parle` = `parlé`, `a` = `à`, `ou` = `où`) und lässt auf „normal“ ab 5 Buchstaben einen Fehler zu (`parle` = `parles`). Gebraucht: Akzente zählen, keine Tippfehlertoleranz bei Formen, Apostroph tolerant, Alternativen der Reform 1990 |
| 2 | **Sonderzeichen-Leiste** (é è ê ë à â î ï ô û ù ç œ, ’), auch mit Steuerkreuz bedienbar | alle getippten Antworten | Sprache `fr`, Groß/klein |
| 3 | **Wortform-Tabelle** | alle `konjugation-…` | Infinitiv, Zeit/Modus, 6 Personen (je/j', tu, il/elle/on, nous, vous, ils/elles), Lücken wählbar, Hilfsverb, Angleichung (mehrere richtige Formen: allé/allée) |
| 4 | **Französische Sprachausgabe** (`fr-FR`; `vorleser.ts` setzt heute fest `de-DE`) | Wortschatz, Aussprache, Hörfragen | Sprache je Feld (Vorderseite fr, Rückseite de), langsam/normal, vorab erzeugte Audiodateien wäre Cornelius' Entscheidung |
| 5 | **Satzbau-Kacheln** (vorhandenes Werkzeug `kacheln` prüfen) | Pronomenstellung, Verneinung, Fragen, Zeitenfolge | Wortliste, gültige Reihenfolgen |
| 6 | **Karte** (Natural Earth): Frankreich und frankophone Welt | kl7/08, kl8/03, kl8/08, kl9/08, kl10/06 | Ausschnitt, Ebenen Städte/Flüsse/Gebirge/Regionen/Länder, markierter Ort, Antippen |
| 7 | **Bildtafeln** ohne Schrift (Hotspot) | kl6/02, kl6/06, kl7/01, kl7/02, kl8/03, kl10/02 | Zimmer (Gegenstände, Lagebeziehungen), Stadtplan, gedeckter Tisch, Körper, Alltagsszene zum Beschreiben |
| 8 | **Zeitleiste** | kl9/05, kl10/04 | zwei bis drei Ereignisse relativ zueinander (vorher, Hintergrund, danach) |
| 9 | Vorhandene Uhr-Figur `uhr(h; m)` | kl6/03 | Feld „Bild“ fester Fragen |

## 6. Offene Fachfragen

1. Sollen beim Tippen Akzente streng zählen (Empfehlung: ja, bei Konjugation immer, beim Wortschatz abschaltbar)?
2. Reicht die zweite Fremdsprache, oder wird später auch Französisch als erste Fremdsprache (ab Klasse 5, Gym F1 V3.0) gebraucht?
3. Klasse 10 am Gymnasium: Fast alle Grammatik in `kl10/03` bis `kl10/05` steht für Klasse 10 nur im Sek-I-Plan (M/E); der Gym-Plan bringt plus-que-parfait, conditionnel passé, si-Sätze der Vergangenheit, celui und den erweiterten subjonctif erst in Klasse 11. Die Notizen bekommen nach dem Niveau-Schema `m` bzw. `e`, Gymnasiasten der Klasse 10 sehen sie also auch. Ist das als Vorgriff recht, oder soll es später ein Paket `kl11` geben?
4. Abfragerichtung Wortschatz: beide (Französisch→Deutsch und Deutsch→Französisch) oder zuerst nur das Verstehen?
5. Vorkenntnisse aus der Grundschule (Rheinschiene): eigenes Wiederholungspaket oder genügt `kl6/01`?
6. Die Klassenaufteilung sollte eine Fachlehrkraft gegen das benutzte Lehrwerk ansehen.
7. Jahreszahlen, Einwohnerzahlen und Personen der Landeskundepakete beim Bau prüfen (Wikidata/Wikipedia); lebende Personen nur sparsam.
