# Physik-Lernpakete nach dem Bildungsplan Baden-Württemberg (BNT 5/6, Klasse 7–10, Kursstufe)

Stand: 18.12.2026, Phase P0 von Issue #1856 (Recherche und Themenlisten). Baut auf [Mathe-Lernpakete nach dem Bildungsplan BW](mathe-lehrplan-bw.md) und dem Lernen-Hub (`docs/spiele/mathe-lernen.md`, Vorhaben #1126) auf. Der Aufbau folgt dem Mathe-Vorbild: eine Übersicht hier, die Themenlisten je Schulart in vier Dateien.

## 1. Die Themenlisten

| Datei | Schulart, Klassen | Gültige Planfassung | Themen |
|---|---|---|---|
| [`physik-lehrplan-bw/bnt.md`](physik-lehrplan-bw/bnt.md) | Physikanteil von BNT, Klasse 5/6 (Gymnasium und Sek I) | BNT-Plan vom 23.3.2016 (V1), kein V3.0 | 3 + 3 |
| [`physik-lehrplan-bw/sek1.md`](physik-lehrplan-bw/sek1.md) | Werkreal-/Hauptschule, Realschule, Gemeinschaftsschule (Niveau G, M, E), Klasse 7–10 | Gemeinsamer Bildungsplan Sek I Physik, V3.0 vom 8.4.2026 | 9 + 11 + 10 + 10 |
| [`physik-lehrplan-bw/gymnasium.md`](physik-lehrplan-bw/gymnasium.md) | Gymnasium G9 (Niveau E), Klasse 7–10 | Bildungsplan Gymnasium Physik, V3.0 vom 8.4.2026 | 9 + 11 + 10 + 10 |
| [`physik-lehrplan-bw/kursstufe.md`](physik-lehrplan-bw/kursstufe.md) | Klasse 11 (Mechanik), Kursstufe 12/13, Leistungsfach und beide Basisfächer | wie Gymnasium V3.0 (Kursstufe erst ab 2028/29) | 11 + 16 + 8 (nur Übersicht) |

Die Pakete von Sek I und Gymnasium teilen sich einen Ordner je Klasse (Abschnitt 4), die Niveaus unterscheidet das Schlagwort. Deshalb zählt die Paketliste in Abschnitt 4 jedes Thema nur einmal.

## 2. Quellen und Stand (alles am 18.12.2026 abgerufen)

- **Gymnasium Physik V3.0** („Überarbeitete Fassung vom 08. April 2026“), Gesamttext in einer Seite: `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_PH(V3.0)`. Gliederung: 3.1 Klassen 7/8, 3.2 Klassen 9/10, 3.3 Klasse 11, 3.4 und 3.5 Basisfach (Quantenphysik bzw. Astrophysik, Klassen 12/13), 3.6 Leistungsfach, dazu Operatoren und Formelhinweise.
- **Sek I Physik V3.0** (ebenfalls „Fassung vom 08. April 2026“): `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_SEK1_PH(V3.0)`. Gliederung: 3.1 Klassen 7/8/9, 3.2 Klasse 10; jede Teilkompetenz steht in drei Spalten G, M, E.
- **Wie V3.0 abrufbar ist:** Die Adressform der Mathe-Seiten (`…_SEK1_M.V2_IK_7-8-9_01_00`) liefert für Physik nichts Brauchbares. Die Adressen `BP2016BW_ALLG_GYM_PH.V3` und `…SEK1_PH.V3` führen nur auf eine Übersichtsseite; die Unterseiten `…PH.V3_IK_…` ergaben dieselbe Seite ohne Standards (Fehlversuch der vorherigen Abfrage, in `/tmp/ph/v3`). **Brauchbar ist nur die Gesamtseite mit der Endung `(V3.0)`** unter dem Präfix `DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_<GYM|SEK1>_PH`. Das gleiche Muster gilt für andere Fächer, z. B. `…GYM_M(V3.0)` bei Mathe. Mit `(V1)` oder `(V2)` am Ende gibt es 404; die älteren Fassungen stehen unter `BP2016BW_ALLG_GYM_PH.V2_IK_…` und `BP2016BW_ALLG_GYM_PH_IK_…`. Ein PDF der V3.0-Pläne wurde den Schulen nur per Link zur Verfügung gestellt (Hinweis auf der Übersichtsseite), es ist nicht öffentlich.
- **Fassungen der älteren Pläne:** Gymnasium V1 vom 23.3.2016, V2 vom 25.3.2022. Sek I Physik kennt nur V1 (23.3.2016) und V3.0 (die Übersichtsseite führt keine V2). Die vorab extrahierten Texte in `/tmp/ph/c` sind V1/V2 und wurden für den Vergleich in Abschnitt 3 benutzt.
- **Inkraftsetzung** (Seite „Inkrafttreten“, `https://www.bildungsplaene-bw.de/32504784`, wörtlich zusammengefasst): Beide Pläne treten am **1. August 2026** in Kraft, „erstmals für die Schülerinnen und Schüler …, die im Schuljahr 2026/2027 in die Klasse 5, 6 oder 7 eintreten“. Die bisherige Fassung gilt fort für alle, die vor 2026/27 in Klasse 7 eingetreten sind. Für das Gymnasium gilt außerdem: Die Abschnitte 3.4 bis 3.6 (Kursstufe) treten erst für Schüler in Kraft, die im Schuljahr **2028/29** in die Jahrgangsstufe 1 der Qualifikationsphase eintreten. Dazu das KM-Schreiben vom 22.7.2025 (Az. KM31-6510-1/23/1) mit Inkraftsetzung „zum 1. August 2026“: `https://km.baden-wuerttemberg.de/fileadmin/redaktion/m-km/intern/PDF/Dateien/Allgemeine_Infos/Bildungsreform/Schreiben_-_Bildungsplanarbeiten_Gesamt%C3%BCberblick.pdf`.
- **Was das für 2026/27 heißt (eigene Ableitung aus dem Wortlaut):** Physik beginnt in Klasse 7. Im Schuljahr 2026/27 arbeitet damit nur **Klasse 7** nach V3.0. Die Klassen 8, 9 und 10 laufen noch nach der alten Fassung und wechseln aufsteigend (Klasse 8 ab 2027/28, Klasse 9 ab 2028/29, Klasse 10 ab 2029/30). Das gilt in Sek I und am G9-Gymnasium gleich. Pakete für Klasse 8–10 nach V3.0 passen also erst in den Folgejahren zum Unterricht der Schüler; trotzdem sind sie richtig, weil V3.0 die letzte Fassung ist. Die Unterschiede zur alten Fassung stehen in Abschnitt 3.
- **Beispielcurricula:** schule-bw.de ist seit 16.12.2026 abgeschaltet (Seite „Abschaltung des Landesbildungsservers“), die Beispielcurricula Physik (`…_PH_BC_…`) sind nicht mehr abrufbar. Ein frei lesbarer Stoffverteilungsplan ist der von Klett zu *Impulse Physik 7/8 Baden-Württemberg G9* („zur Fassung V3.0“): `https://assets.klett.de/assets/61e69451d4457faec45bbdbe8598eb722a7f709fabd452221a58c4cd749d231f/Stoffverteilungsplan_Impulse_Physik_7_8_BadenWuerttemberg_773161_G9_V3.docx`.

## 3. Was V3.0 gegenüber der alten Fassung ändert (eigener Textvergleich)

**Gymnasium (alt: V1/V2 mit G8-Gliederung 7/8 und 9/10, neu: G9 mit 7/8, 9/10, 11, 12/13):**

| Bereich | Alt (V1/V2) | Neu (V3.0) |
|---|---|---|
| Einstieg Klasse 7 | Optik und Akustik als ein Abschnitt | „Behutsame Einführung“ (Leitgedanken 1.3.4): Akustik, Messgeräte entwickeln (Temperatur), Energie effizient nutzen sind eigene Einführungsabschnitte |
| Energie | 7/8: auch Lageenergie, Leistung, Wirkungsgrad | 7/8 nur qualitativ (Eigenschaften, Ketten, Wärmetransport); Lageenergie, P = ΔE/Δt, Wirkungsgrad, Energieversorgung stehen in 9/10 (3.2.2) |
| Elektrizitätslehre | 7/8 (Grundgrößen, Schaltungen, Leistung, Gefahren) | 9/10 (3.2.3 Grundgrößen, 3.2.5 Widerstand, Kennlinien, Induktion) |
| Magnetismus | 7/8 gemeinsam mit Elektromagnetismus | 7/8 eigener Abschnitt (nur Magnete und Felder); Elektromagnet und Motor gehören zu 3.2.3 (10) |
| Kinematik und Dynamik | 7/8 qualitativ, 9/10 „Mechanik (*)“ quantitativ | 7/8 qualitativ wie vorher (v = Δs/Δt, s-t-Diagramm, Newton verbal, F_G = m·g, ein Kräftegleichgewicht); die quantitative Mechanik (a, s = ½at², Impuls, Erhaltungssätze, Kreisbewegung) steht in **Klasse 11** (3.3) |
| Wärmelehre | 9/10 Wärmelehre mit reversibel/irreversibel | 9/10 Grundlagen (Ausdehnung, Kelvin, Transportarten) und Klimaphysik (Treibhauseffekt mit Kippelementen, ΔE = c·m·ΔT); „reversibel/irreversibel“ entfällt |
| Hebel, Flaschenzug (einfache Maschinen) | 7/8 Dynamik | im Gymnasium nicht mehr genannt |
| Kursstufe | Basisfach, Leistungsfach ab Klasse 11/12 | Klasse 12/13: Leistungsfach, Basisfach Quantenphysik, Basisfach Astrophysik; die Basisfach-Pläne sind eigene Abschnitte 3.4 und 3.5 |

**Sek I (alt: V1 mit 7/8/9 und 10, neu: V3.0 mit 7/8/9 und 10):**

- Neu: eigener Abschnitt **Grundlagen der Wärmelehre** in 7/8/9 (Ausdehnung, Celsius, Wärmeübertragung); in V1 stand die gesamte Wärmelehre in Klasse 10.
- Neu in Klasse 10: **Wärmelehre und Klimaphysik** mit Treibhauseffekt und Energiebedarf zur Erwärmung von Wasser.
- Magnetismus ist in 7/8/9 ein eigener Abschnitt (3.1.6), Induktion und Generator stehen in Klasse 10 (3.2.2).
- Hebel und Rollen statt „Hebel, Flaschenzug“ in der Dynamik (8).
- Niveau G und M kennen die Lageenergie-Rechnung (E_Lage = m·g·h) nicht; sie steht nur auf E.
- Im Vergleich zu V1 stehen die Standards jetzt in drei Spalten mit gleicher Nummer (`1.G`, `1.M`, `1.E`).

Die Unterschiede sind nach dem Vergleich der Teilkompetenzen notiert; ein vollständiger Wort-für-Wort-Vergleich aller Standards wurde nicht gemacht.

## 4. Entscheidungen für die Pakete

**Ablage:** `content/physik/<stufe>/<nn>-<kurzname>/` mit den Notiztypen des Mathe-Gerüsts (`vorlagen.txt`, `merkkaesten.txt`, `fragen.txt`, `begriffe.txt`, `paare.txt`, `schaetzen.txt`).
- `<stufe>`: `bnt5`, `bnt6`, `ph7` … `ph10`, `ph11` (Klasse 11 Mechanik, Vorschlag; in der Aufgabe nicht genannt), `kst` (Kursstufe, Leistungsfach und gemeinsame Themen) und `bf` (nur, was ein Basisfach anders oder zusätzlich hat).
- **Sek I und Gymnasium teilen den Ordner** einer Klasse, anders als bei Mathe. Grund: Die Themen sind fast gleich, und die Niveaus G/M/E/Gym liegen als `niveau::`-Schlagwort je Notiz. Wo das Gymnasium ein Thema in einer anderen Klasse hat, setzt die Notiz beide `klasse::`-Schlagwörter. Das bleibt eine Entscheidung für P1 (Gerüst und `tests/physik-pakete.test.ts`).
- **Schlagwörter:** `fach::physik`, `klasse::7` … `klasse::13`, bei Sek I `niveau::g`, `niveau::m`, `niveau::e` je Notiz nach der Tabelle in `sek1.md`; **zwei Sonderfälle der Sek I:** In Klasse 10 hat der Plan keine Standards für G (nur M und E), und die Akustik (Paket `ph7` Schall und Schwingungen) steht nur auf E; Gymnasium immer `niveau::e`; BNT und Kursstufe ohne Niveau. Für BNT genügt `klasse::5`/`klasse::6`.
- **Stapel:** `Brett & Blatt::Physik::<Thema>`, guid `bub:physik:<stufe>-<nn>:<art>-<kennung>`.
- **Aufteilung auf einzelne Klassen ist nicht amtlich.** Der Plan nennt Doppelstufen (7/8 und 9/10 am Gymnasium, 7/8/9 und 10 in Sek I). Die Zuordnung in diesem Dokument ist eine eigene Ableitung (Abschnitt 5, Frage 6) und mit „Vorschlag“ gekennzeichnet.

**Formelregel für die Vorlagen:** Der Plan sagt, die aufgeführten Formeln müssen die Schüler „kennen, ihre Bedeutung wiedergeben und anwenden“ (Leitgedanken 1.3.2, 5.2). Rechenaufgaben und Merkkästen mit Formeln dürfen also nur Formeln verwenden, die der Plan nennt, und nur auf dem Niveau, das ihn nennt:

| Formel | Wo im Plan | Niveau |
|---|---|---|
| v = Δs/Δt (Sek I G/M: v = s/t) | 7/8 Kinematik | alle |
| F_G = m·g (Ortsfaktor) | 7/8 Dynamik | M, E, Gym; auf G nur der Zusammenhang |
| Hooke'sches Gesetz | 7/8 Dynamik | nur E/Gym und nur als Name, keine Formel F = D·s im Plan |
| E_Lage = m·g·h | Gym 9/10 Energie, Sek I Energie | nur E und Gym |
| P = E/t bzw. P = ΔE/Δt | Energie | M (P = E/t), E und Gym (ΔE/Δt); G nur beschreiben |
| P = U·I | Elektrizitätslehre | M, E, Gym |
| R = U/I | Elektrizitätslehre | M, E, Gym |
| R_ges = R₁ + R₂ und 1/R_ges | Elektrizitätslehre | nur E und Gym |
| ρ = m/V | Wärmelehre | nur E und Gym |
| ΔE = c·m·ΔT | Wärmelehre und Klimaphysik | E und Gym; G/M „Energiebedarf zur Erwärmung von Wasser berechnen“ ohne genannte Formel |
| Wirkungsgrad, f = 1/T, W = F·s | Zusammenhang wird verlangt, aber keine Formel genannt | nur als Zusatz markieren |

**Ortsfaktor g:** Siehe Frage 4. Vorschlag: In den Vorlagen ist `g` eine Variable mit dem Standardwert 9,81 N/kg; Aufgaben mit „Rechne mit g = 10 N/kg“ nennen den Wert im Text. Nie ohne Angabe stillschweigend 10 verwenden.

**Fachbegriffe (kursiv im Plan, „verbindlich“):** Die Begriffsnotizen sollen die im Plan kursiv gesetzten Wörter treffen. In der Gesamtseite ist die Kursivschreibung beim Extrahieren verloren gegangen; die Begriffslisten in den Dateien stützen sich deshalb auf die Wörter der Standards selbst.

**Einheiten, Bilder, Fehlvorstellungen:** Jede Themenliste nennt, was die Pakete brauchen:
- **Einheiten/Formeln** (Zeichen **F**): Umrechnen mit Vorsätzen, Formeln mit Einheitenrechnung. Vorsicht bei Schreibweise: m/s, km/h, N/kg, kWh. Die Formelausgabe geht über `\( … \)` und `math(text)` (siehe CLAUDE.md, Abschnitt „Formeln im Lernstoff“).
- **Bilder** (Zeichen **B**, 🖼): Physik braucht Zeichnungen, die der Katalog `packages/engine/src/math/figures.ts` noch nicht hat. **Fehlende Bildtypen für P1:** s-t- und v-t-Diagramm mit Messpunkten, Kräftepfeile am Körper, Strahlengang (Reflexion, Brechung, Sammellinse, Schatten, Mondphasen), Schaltplan mit Schaltzeichen, Magnetfeldlinien, Thermometerskala, Wellenbild (Amplitude, Periode), Zerfallskurve, Atommodell. Bis dahin: feste Fragen ohne Bild oder mit Textbeschreibung.
- **Fehlvorstellungen** (Zeichen **V**): Die typischen Schülerfehler sind als Falschantworten gedacht. Neue Fehlerkennungen stehen als *neu:* in den Listen und kommen nach `packages/engine/src/math/errors.ts` (oder ein eigenes physikalisches Gegenstück, P1 entscheidet).

## 5. Antworten auf die offenen Fragen

**(1) Was bedeutet das Sternchen bei „Mechanik (*)“ in Klasse 9/10 am Gymnasium?** *Nicht feststellbar.* Das Sternchen steht nur in den Überschriften der alten Fassungen V1/V2 (3.3.5 Mechanik (*) mit Kinematik, Dynamik, Erhaltungssätze) und in der Navigation. Auf keiner der gelesenen Seiten (Übersicht, Leitgedanken, die drei Unterseiten, V1 und V2) gibt es eine Legende oder Fußnote; Beispielcurricula, die es erklären könnten, sind offline (schule-bw.de abgeschaltet). Eine Vermutung (nur Vermutung, nicht belegt): Die Standards waren nicht für alle Schüler verbindlich, weil sie zum Stoff der Kursstufe vorgriffen. **In V3.0 ist die Frage erledigt:** Die Mechanik steht ohne Sternchen als Abschnitt 3.3.1 in **Klasse 11**; in Klasse 9/10 gibt es keinen Mechanik-Abschnitt mehr. Quellen: `https://www.bildungsplaene-bw.de/,Lde/BP2016BW_ALLG_GYM_PH_IK_9-10_05_01`, V3.0-Gesamtseite.

**(2) Heißt die Kursstufe im G9 jetzt 12/13?** *Ja, nach dem Wortlaut der Physikpläne:* V3.0 gliedert „3.4 Klassen 12/13 (Basisfach …)“, „3.5 Klassen 12/13 (Basisfach …)“ und „3.6 Klassen 12/13 (Leistungsfach)“; davor steht „3.3 Klasse 11“. In der Inkraftsetzung heißt die Stufe „Jahrgangsstufe 1 der Qualifikationsphase“; erstmals gelten die Kursstufen-Abschnitte für Schüler, die **2028/29** in Jahrgangsstufe 1 eintreten (zu welchem Jahrgang das gehört, steht im Plan nicht; die Zählung „Jahrgangsstufe 1“ gilt für G8 und G9). Die G8-Fassung nannte „Klassen 11/12“.

**(3) Ab welcher Klasse haben Werkreal-/Hauptschule, Realschule, Gemeinschaftsschule Physik?** Aus der Gliederung der Pläne folgt: **Physik als eigenes Fach ab Klasse 7** in allen Schularten der Sek I (der Plan beginnt mit „Klassen 7/8/9“); in Klasse 5/6 steht nur der Physikanteil im Fach BNT. Der frühere Fächerverbund „Naturwissenschaftliches Arbeiten (NWA)“ stammt aus der Stundentafel zum Bildungsplan 2004 (Verordnung vom 8.4.2013, Kontingentstundentafel Realschule mit 24 Jahreswochenstunden NWA in Klasse 5–10) und gilt für den Plan 2016 nicht mehr. *Nicht festgestellt:* die aktuellen Wochenstunden je Schulart und Klasse (die Kontingentstundentafel der Seite `https://bildungsplaene-bw.de/,Lde/4559758` verweist nur auf die Fassung von 2004). Am Gymnasium (G9): Physik beginnt ebenfalls in Klasse 7 (V3.0 3.1 „Klassen 7/8“, Leitgedanken 1.3.4 „Einführung in die Physik in Klasse 7“).

**(4) Welcher Ortsfaktor?** Der Bildungsplan nennt keinen Zahlenwert (nur „Ortsfaktor, F_G = m·g“). In frei lesbaren BW-Materialien fand sich nur das Landesmaterial „Das ABC der Physik“ (lehrerfortbildung-bw.de, zum Bildungsplan 2004): **g = 9,81 N/kg**. Die Einheitliche Merkhilfe Physik der beruflichen Schulen (schule-bw.de) war wegen der Abschaltung nicht lesbar. Der Klett-Stoffverteilungsplan nennt keinen Wert. Fazit: 9,81 N/kg als Standard, 10 N/kg nur auf ausdrücklichen Aufgabenwunsch. *Als gesichert gilt nur, dass der Plan keinen Wert vorschreibt.*

**(5) Standards für BNT 5/6, Physikanteil:** siehe [`bnt.md`](physik-lehrplan-bw/bnt.md). Kurz: 3.1.2 „Materialien trennen – Umwelt schützen“ (Dichte, Leitfähigkeit, Magnetismus), 3.1.3 „Wasser – ein lebenswichtiger Stoff“ (Aggregatzustand, Siedetemperatur, Dichte, Schwimmen), 3.1.4 „Energie effizient nutzen“ (Energieketten, drei Wärmetransportarten, Dämmung). BNT hat keine V3.0-Fassung; die Fassung vom 23.3.2016 steht noch in der Liste. Die V3.0-Biologie für Klasse 5/6 enthält keine Physik mehr, die Inhalte „Messgeräte entwickeln“ und „Energie effizient nutzen“ tauchen in V3.0 als Physik 7.

**(6) Klassenaufteilung:** Ein frei lesbarer Stoffverteilungsplan zu V3.0 mit Aufteilung auf Klasse 7 und 8 liegt nicht vor. Der Klett-Plan zu *Impulse Physik 7/8 BW G9 V3* behandelt Klasse 7/8 in einem Band und nennt nur Kapitelfolge und Stundenzahlen (Einführung 4, Schall 8, Temperatur 8, Energie 8, Bewegungen und Kräfte 18, Optik 22, Magnetismus 6, zusammen 74 Stunden); er teilt also nicht nach Klasse. Die Einteilung der Themen in `sek1.md` und `gymnasium.md` ist deshalb **nicht amtlich** und folgt der Kapitelfolge des Buchs (Klasse 7 etwa bis zum Kapitel „Bewegungen“, Klasse 8 ab „Kräfte“). Für 9/10 und die Sek I 7/8/9 liegt gar keine Verteilung vor.

## 6. Offene Punkte

- Sternchen (Frage 1) und aktuelle Stundentafeln (Frage 3) sind nicht belegbar; bei Bedarf bei Cornelius oder einer Lehrkraft nachfragen.
- Wo genau das Gymnasium die Standards der Klasse 9/10 auf 9 und 10 verteilt, ist unbekannt (Vorschlag in `gymnasium.md`).
- Die in den Leitgedanken erwähnte Kennzeichnung der Einführungsstandards für Klasse 7 war im extrahierten Text nicht sichtbar (vermutlich nur Formatierung).
- P1 braucht: Bildtypen (Abschnitt 4), Ordner und Test nach dem Muster von `tests/mathe-pakete.test.ts`, Fehlerkennungen, Entscheidung über den gemeinsamen Ordner von Sek I und Gymnasium.
- Alle Texte sind in eigenen Worten geschrieben; **vor dem Einsatz fachlich prüfen.**

## 7. Paketübersicht (Vorschlag, Zahl der Pakete je Stufe)

| Stufe | Pakete | Inhalt |
|---|---|---|
| `bnt5` | 3 | Materialien trennen, Wasser und Aggregatzustände, Dichte und Schwimmen |
| `bnt6` | 3 | Energieketten, Verbrennung und Feuer, Wärmetransport und Dämmung |
| `ph7` | 9 | Naturwissenschaftlich arbeiten, Größen und Einheiten, Schall, Schwingungen, Temperatur, Energie, Wärmeübertragung, Energie im Alltag, Bewegung und Geschwindigkeit |
| `ph8` | 11 | Kräfte, Gewichtskraft, Trägheit und Newton, Kräftegleichgewicht, Straßenverkehr, einfache Maschinen, Licht und Schatten, Reflexion, Brechung und Linsen, Farben und Spektrum, Magnetismus |
| `ph9` | 10 | Stromkreis, Messen von I und U, Reihen- und Parallelschaltung, Widerstand, Widerstandsschaltungen, Leistung und Energie, Wirkungen und Gefahren, Energie quantitativ, Energieversorgung, Wärmelehre Grundlagen |
| `ph10` | 10 | Induktion, Generator und Transformator, thermische Energie, Treibhauseffekt, Klima und Energiezukunft, Atombau, Radioaktivität, Strahlung und Schutz, Kernenergie, Modelle und SI |
| `ph11` | 11 | Mechanik (Vorschlag, Klasse 11) |
| `kst` | 16 | Leistungsfach (Übersicht) |
| `bf` | 8 | Basisfach-Besonderheiten (Übersicht) |
