# Physik Sekundarstufe I Baden-Württemberg, Klassen 7–10, Niveaus G / M / E

Recherche für die Physik-Pakete (Issue #1856, Phase P0). Stand: 18. Dezember 2026. Schlagwörter fürs Paket: `fach::physik`, `klasse::7|8|9|10`, `niveau::g|m|e`. Übersicht, Quellen und Entscheidungen: [`../physik-lehrplan-bw.md`](../physik-lehrplan-bw.md).

---

## 1. Quellen und Stand

- **Gemeinsamer Bildungsplan der Sekundarstufe I, Physik, Fassung vom 8. April 2026 (V3.0).** Er gilt für Werkreal- und Hauptschule, Realschule, Gemeinschaftsschule. Gesamttext: `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_SEK1_PH(V3.0)`. Gliederung: 3.1 Klassen 7/8/9 (8 Abschnitte), 3.2 Klasse 10 (4 Abschnitte). Jede Teilkompetenz steht in drei Spalten G, M, E (Kürzel `3.1.7 (12.M)` = Abschnitt 3.1.7, Teilkompetenz 12, Spalte M).
- Ältere Fassung: V1 vom 23.3.2016 (`BP2016BW_ALLG_SEK1_PH`), eine V2 gibt es für Sek I Physik nicht. Sie gilt fort für alle, die vor 2026/27 in Klasse 7 eingetreten sind.
- **Inkraftsetzung:** 1.8.2026, erstmals für Schüler, die 2026/27 in Klasse 5, 6 oder 7 eintreten. Im Schuljahr 2026/27 arbeitet nur Klasse 7 nach V3.0; Klasse 8 folgt 2027/28, Klasse 9 2028/29, Klasse 10 2029/30 (Ableitung aus dem Wortlaut).
- **Wer lernt auf welchem Niveau:** Werkreal-/Hauptschule G; Realschule ab Klasse 6 je nach Leistung G oder M (Reform des Schulgesetzes 2025, siehe `mathe-lehrplan-bw/sek1-gm.md` 1.2); Gemeinschaftsschule G, M und E nebeneinander. E ist der gymnasiale Anspruch, aber nicht der Text des Gymnasialplans (siehe `gymnasium.md`).
- Anders als bei Mathe kennzeichnet der Physikplan keine [MSA]-Teilkompetenzen.
- **Zwei Besonderheiten der Spalten (aus der Seitenstruktur geprüft, 73 Teilkompetenzen):** In **Klasse 10 (3.2) ist die Spalte G leer**, dort stehen Standards nur für M und E. Die **Akustik (3.1.3 (11)–(14)) steht nur in der Spalte E**; die Einleitung des Abschnitts spricht deshalb von „optischen und *gegebenenfalls* akustischen Phänomenen“. Weitere Teilkompetenzen nur auf M und E: 3.1.3 (10), 3.1.4 (1), 3.1.6 (2), 3.1.7 (12), (13); nur M: 3.1.7 (14); nur E: 3.1.2 (6), 3.1.5 (4), 3.1.7 (15), 3.2.1 (4).

### 1.1 Zuordnung zu einzelnen Klassen (nicht amtlich)

Der Plan kennt nur 7/8/9 und 10. Es gibt keine frei lesbare Verteilung (die Beispielcurricula auf schule-bw.de sind seit 16.12.2026 offline). Vorschlag, orientiert an der Kapitelfolge des Klett-Plans für das Gymnasium (Schall, Temperatur, Energie, Bewegung, Kräfte, Licht, Magnetismus) und an der Logik des Aufbaus:

| Klasse | Abschnitte des Plans |
|---|---|
| 7 | 3.1.1 Denk- und Arbeitsweisen, Energie qualitativ (3.1.2 (1)–(4), (10)), Akustik (3.1.3 (11)–(14)), Wärmelehre-Grundlagen (3.1.8), kinematische Grundgrößen (3.1.4) |
| 8 | Dynamik (3.1.5), Optik (3.1.3 (1)–(10)), Magnetismus (3.1.6) |
| 9 | Elektrizitätslehre (3.1.7), Energie quantitativ und Versorgung (3.1.2 (5)–(9)) |
| 10 | Klasse 10 vollständig (3.2), nur Niveau M und E |

Wer ein Thema in einer Nachbarklasse hat (viele Schulen schieben Optik nach 7 oder Magnetismus nach 7), setzt beide `klasse::`-Schlagwörter.

### 1.2 Was die Niveaus unterscheidet

Die Verben der Teilkompetenzen steigen von G über M nach E: **nennen / beschreiben / erklären bzw. erläutern**. Rechnen verlangt der Plan nur an wenigen Stellen (siehe Formeltabelle in Abschnitt 4 der Übersicht). Für die Pakete heißt das:

- `niveau::g` (Klasse 7–9; in Klasse 10 hat G keine Standards): Begriffe erkennen, Vorgänge beschreiben, einfache Zusammenhänge (je-desto), nur wenige und einfache Rechnungen (v = s/t).
- `niveau::m`: dazu Formeln F_G = m·g, P = E/t, P = U·I, R = U/I und ihr Gebrauch in einfachen Aufgaben.
- `niveau::e`: dazu Lageenergie, ΔE/Δt, Dichte, Reihen- und Parallelschaltung von Widerständen, Kelvin, ΔE = c·m·ΔT und das Erläutern mit Modellen.
- Fachbegriffe, die der Plan kursiv setzt, sind für alle Niveaus verbindlich.

---

## 2. Themenlisten

**Aufbau je Thema:**

- **Leitidee · Niveaus · Planstellen:** Abschnitt und Nummer der Teilkompetenzen (3.1 = Klassen 7/8/9, 3.2 = Klasse 10)
- **Inhalte:** was der Plan verlangt, in eigenen Worten
- **G / M / E:** Unterschiede im Anspruch (nur wo es welche gibt)
- **Aufgabenformen:** konkrete Aufgabentypen
- **Schülerfehler:** typische Fehlvorstellungen als Ablenker; *neu:* markiert Vorschläge für Fehlerkennungen
- **Eignung:** 🎲 = Vorlage mit Zufallszahlen, ❓ = feste Quizfrage, 🖼 = nur mit Bild sinnvoll; **F** = braucht Formeln und Einheiten, **B** = braucht ein Bild, das der Katalog noch nicht zeichnen kann; dazu Ideen für Begriffe, Paare und Schätzfragen

---

### Klasse 7

Physik beginnt als eigenes Fach. Anknüpfen kann man an den Physikanteil von BNT in Klasse 5/6 (siehe `bnt.md`).

#### 7.1 Naturwissenschaftlich arbeiten: Beobachtung, Erklärung, Hypothese, Modell
- **Leitidee:** Denk- und Arbeitsweisen · G M E · 3.1.1 (1)–(3)
- **Inhalte:** Beobachtung (Sinneseindruck, Messung) von Erklärung (Gesetz, Modell) unterscheiden. Aussagen der Physik sind überprüfbar (Frage, Hypothese, Experiment, Bestätigung oder Widerlegung). Modelle haben eine Funktion und Grenzen.
- **G / M / E:**
  - G nennt die Unterscheidungskriterien, M und E beschreiben sie.
  - G und M zeigen Modelle am Stromkreis und am Elementarmagneten, E zusätzlich am Lichtstrahl und am Teilchenmodell.
- **Aufgabenformen:**
  - „Beobachtung oder Erklärung?“ (zwei Sätze zuordnen).
  - Aus einer Fragestellung eine überprüfbare Hypothese auswählen.
  - Welcher Versuch kann die Hypothese widerlegen?
  - Modell nennen, das zu einer Beschreibung passt.
- **Schülerfehler:**
  - Beobachtung und Deutung vermischt („der Magnet zieht, weil er Kraft hat“ als Beobachtung) (*neu:* `beobachtung-erklaerung`).
  - Hypothese mit Ergebnis verwechselt.
  - Modell für ein Abbild der Wirklichkeit halten (*neu:* `modell-realitaet`).
- **Eignung:** ❓ fest. Begriffe (Hypothese, Modell, Experiment, Messwert, Variable) und Paare (Aussage ↔ Beobachtung oder Erklärung). Kein Formelbedarf.

#### 7.2 Größen, Einheiten und Messen
- **Leitidee:** Denk- und Arbeitsweisen · G M E · 3.1.1 (4)
- **Inhalte:** Eine Größe besteht aus Maßzahl und Einheit; Größe und Einheit sind verschieden. E: SI-Einheitensystem und Vorsätze (milli, kilo …). Dazu gehören Messunsicherheit und Messgeräte aus den Einführungsthemen (siehe 7.5).
- **G / M / E:** G und M erläutern nur „Maßzahl und Einheit“, E beschreibt die Funktion des SI-Systems und die Vorsätze.
- **Aufgabenformen:**
  - Umrechnen m ↔ km, g ↔ kg, s ↔ min, ms ↔ s (🎲).
  - Welche Einheit gehört zu welcher Größe?
  - Wert in Normdarstellung schreiben (E).
  - Messgerät mit passender Skala wählen.
- **Schülerfehler:**
  - Faktor 100 statt 1000 (*neu:* `einheit-faktor`).
  - Größe und Einheit vertauscht („Die Länge ist ein Meter“ ist hier richtig, „Meter ist die Länge“ nicht).
  - h und min mit 100 statt 60 umgerechnet (`stunde-100-minuten`).
- **Eignung:** 🎲 Umrechnungsvorlagen mit Fehlerkennungen, ❓ Zuordnung Größe ↔ Einheit. **F.** Schätzfragen: Länge eines Schritts, Masse einer Tafel Schokolade, Dauer eines Herzschlags.

#### 7.3 Schall: Entstehung, Ausbreitung, Wahrnehmung
- **Leitidee:** Optik und Akustik · nur E · 3.1.3 (11), (13), (14)
- **Inhalte:** Schall entsteht an schwingenden Körpern, breitet sich in Stoffen aus (nicht im leeren Raum) und wird von einem Empfänger wahrgenommen. Lautstärke und Tonhöhe sind Wahrnehmungen, die man mit Amplitude und Frequenz messbar verbindet. Hörschäden durch Lärm und Kopfhörer bewerten.
- **G / M / E:** Der Plan führt die Akustik nur in der Spalte E. Für G und M ist das Paket kein Pflichtstoff; ob es dort trotzdem erscheint, entscheidet P1.
- **Aufgabenformen:**
  - Schallquelle, Ausbreitungsmedium, Empfänger zuordnen.
  - In welchem Stoff breitet sich Schall am schnellsten aus (qualitativ)?
  - Lärmschutz begründen (Dämmen, Abstand, Pausen).
  - Wirkung von Lautstärke auf das Gehör einordnen.
- **Schülerfehler:**
  - Schall breitet sich im Vakuum aus (*neu:* `schall-vakuum`).
  - Hohe Töne sind lauter (Tonhöhe und Lautstärke vertauscht).
  - Schall ist „Luft, die sich bewegt“ (Materietransport statt Schwingung).
- **Eignung:** ❓ fest, wenig Rechnung. Begriffe (Schallquelle, Empfänger, Ultraschall, Dezibel in Worten), Paare (Schallquelle ↔ Beispiel). Schätzfragen: Lautstärke von Alltagsgeräuschen (qualitativ).

#### 7.4 Schwingungen: Amplitude und Frequenz
- **Leitidee:** Optik und Akustik · nur E · 3.1.3 (12), (13)
- **Inhalte:** Schwingungen sind sich wiederholende Hin- und Herbewegungen; Amplitude (größte Auslenkung) und Frequenz (Zahl der Schwingungen je Sekunde, Hertz). Lautstärke gehört zur Amplitude, Tonhöhe zur Frequenz.
- **G / M / E:** nur Spalte E (siehe 7.3). Der Plan nennt keine Formel f = 1/T. Eine Periodendauer ist im Plan nicht ausdrücklich genannt, eignet sich als Zusatz auf E.
- **Aufgabenformen:**
  - Aus einem Bild (Schwingungskurve) Amplitude und Frequenz ablesen (🖼).
  - Frequenz aus „10 Schwingungen in 2 s“ bestimmen (🎲, nur als Zusatz).
  - „Je höher die Frequenz, desto …“.
  - Einen Ton nach Frequenz ordnen.
- **Schülerfehler:**
  - Amplitude als Länge der ganzen Schwingung (Peak-to-Peak) gelesen (*neu:* `amplitude-ganz`).
  - Frequenz = Dauer einer Schwingung.
  - Größere Amplitude ändert die Tonhöhe.
- **Eignung:** 🎲 wenige, 🖼 Schwingungskurve **B**, ❓ Begriffe. **F** (Hertz). Kein 3D-Bedarf.

#### 7.5 Temperatur messen und Ausdehnung
- **Leitidee:** Grundlagen der Wärmelehre · G M E · 3.1.8 (1), (2)
- **Inhalte:** Temperatur messen, Celsiusskala über Schmelz- und Siedetemperatur des Wassers. Stoffe dehnen sich bei Erwärmung in der Regel aus.
- **G / M / E:**
  - G erklärt die Celsiusskala, M zusätzlich eine weitere Temperaturskala (zum Beispiel Kelvin oder Fahrenheit).
  - E beschreibt Celsius und Kelvin mit absolutem Nullpunkt (Planung in 9.10) und nennt Volumen- und Dichteänderung.
- **Aufgabenformen:**
  - Fixpunkte nennen (0 °C, 100 °C bei Normdruck).
  - Thermometer: Flüssigkeit steigt, weil sie sich ausdehnt.
  - Messgerät mit eigener Skala planen.
  - M: Celsius ↔ Kelvin umrechnen (🎲, T/K = ϑ/°C + 273).
- **Schülerfehler:**
  - Temperatur und Wärme(menge) vermischt (*neu:* `temperatur-waerme`).
  - Kelvin = Celsius + 237 oder – 273 (*neu:* `kelvin-offset`).
  - Wasser dehnt sich immer aus (Anomalie nicht im Plan).
- **Eignung:** ❓ fest, 🎲 Celsius ↔ Kelvin (M/E), 🖼 Thermometer **B**. **F.** Schätzfragen: Temperatur im Kühlschrank, Körper, Backofen.

#### 7.6 Energie: Formen, Übertragung, Erhaltung
- **Leitidee:** Energie · G M E · 3.1.2 (1)–(4)
- **Inhalte:** Energie bleibt erhalten; sie wird übertragen und gespeichert (Lage-, Bewegungs-, thermische Energie). Energieübertragungsketten in Alltag und Technik (mechanisch, elektrisch, thermisch, Strahlung). Das „Verschwinden“ von Energie ist die Umwandlung in thermische Energie (Energieentwertung).
- **G / M / E:** gleich formuliert für alle drei Niveaus. Rechnen ist nicht verlangt.
- **Aufgabenformen:**
  - Energieform zuordnen (Springbrunnen, Akku, Fön).
  - Kette ergänzen (Sonne → Pflanze → Mensch → Bewegung).
  - „Wohin ist die Energie gegangen?“ (Reibung, Bremse).
  - Gerät und Energieübertragung zuordnen (Wasserkocher: elektrisch → thermisch).
- **Schülerfehler:**
  - Energie wird erzeugt oder verbraucht (*neu:* `energie-verbraucht`).
  - Energie ist ein Stoff, der „drin ist“.
  - Energieverlust heißt Energievernichtung statt Umwandlung.
- **Eignung:** ❓ fest, Ketten als Paare (Energieform ↔ Beispiel). 🖼 Sankey-Bild ist erst bei Wirkungsgrad nötig. **Kein F** in 7.6.

#### 7.7 Wärmeübertragung: Leitung, Strömung, Strahlung
- **Leitidee:** Grundlagen der Wärmelehre · G M E · 3.1.8 (3)
- **Inhalte:** Die drei Übertragungsarten (Wärmeleitung, Wärmeströmung, Wärmestrahlung); G und M nennen sie als Wärmeströmung, E als Konvektion. Wärme fließt von der wärmeren zur kälteren Stelle.
- **G / M / E:** G und M beschreiben, E erläutert.
- **Aufgabenformen:** Beispiel zuordnen (Heizkörper, Lagerfeuer in Handnähe, Löffel im Topf), Stoffe nach Leitfähigkeit ordnen, Zimmerheizung erklären.
- **Schülerfehler:**
  - Kälte „strömt“ ins Haus (statt Wärme hinaus) (*neu:* `kaelte-fliesst`).
  - Strahlung braucht Luft.
  - Metall „ist kälter“ als Holz bei gleicher Temperatur (Leitfähigkeit mit Temperatur verwechselt).
- **Eignung:** ❓ fest, Paare (Alltagssituation ↔ Übertragungsart). 🖼 Pfeilbilder **B** möglich. Kein F.

#### 7.8 Energie im Alltag sorgsam nutzen
- **Leitidee:** Energie, Wärmelehre · G M E · 3.1.2 (10), 3.1.8 (4)
- **Inhalte:** Die eigene Umgebung auf Energieverbrauch hin untersuchen, technische Maßnahmen (Dämmung, Wärmeschutzverglasung, Leuchtmittel, Stoßlüften) und Verhaltensregeln ableiten. Anwendungen der Wärmeübertragung beurteilen.
- **G / M / E:** G untersucht und leitet ab; M und E beurteilen und bewerten zusätzlich.
- **Aufgabenformen:** Aussage zu einer Maßnahme prüfen („Dauerkipp lüftet gut“), Maßnahme der passenden Übertragungsart zuordnen, Vor- und Nachteile abwägen.
- **Schülerfehler:**
  - Wärmedämmung „hält Kälte draußen“ statt Wärme drin.
  - Standby verbrauche „nichts“.
  - Eine Maßnahme als einzig richtig verstehen (Abwägung fehlt).
- **Eignung:** ❓ fest, Bewertungsfragen mit je einer plausiblen Begründung als richtige Antwort. Schätzfragen: Leistung Standby, Heizung, Wasserkocher (nur Größenordnung). Kein F.

#### 7.9 Bewegung und Geschwindigkeit
- **Leitidee:** Mechanik: Kinematik · G M E (Teilkompetenz (1) nur M und E) · 3.1.4 (1), (2), (4)
- **Inhalte:** Bewegungen verbal beschreiben (Zeit, Ort, Geschwindigkeit, Geschwindigkeitsänderung), s-t-Diagramme erstellen und lesen, Geschwindigkeit aus Messdaten berechnen.
- **G / M / E:**
  - G rechnet v = s/t („Geschwindigkeit = Strecke : Zeitspanne“), M mit v = s/t, E mit v = Δs/Δt und erläutert die Quotientenbildung.
  - Klassifizieren (gleichförmig, beschleunigt, Richtung) und das Richtungsvorzeichen im s-t-Diagramm verlangt nur E.
- **Aufgabenformen:**
  - v aus s und t, s aus v und t, t aus s und v (🎲).
  - km/h ↔ m/s umrechnen (🎲, Faktor 3,6).
  - s-t-Diagramm: Steigung, Stillstand, schneller/langsamer (🖼).
  - Zwei Bewegungen vergleichen.
- **Schülerfehler:**
  - Umrechnung km/h → m/s mit 3,6 falsch herum (*neu:* `kmh-ms-vertauscht`).
  - Zeit in Minuten statt Sekunden gelassen (`einheit-vergessen`).
  - Im s-t-Diagramm die Steigung als „Höhe“ gelesen, Horizontale = „fährt gleichmäßig“ (*neu:* `st-horizontal`).
  - Mittlere Geschwindigkeit als Mittelwert zweier Geschwindigkeiten ohne Zeitgewicht.
- **Eignung:** 🎲 stark (v = s/t mit Einheiten), 🖼 s-t-Diagramme **B**, ❓ Begriffe (Geschwindigkeit, Strecke, Zeitspanne). **F.** Schätzfragen: Geschwindigkeit von Fußgänger, Rad, Zug.

---

### Klasse 8

#### 8.1 Kräfte und ihre Wirkungen
- **Leitidee:** Mechanik: Dynamik · G M E · 3.1.5 (2), (3)
- **Inhalte:** Kräfte ändern Betrag und Richtung der Geschwindigkeit und verformen Körper (Gummiband, Schraubenfeder, Federkraftmesser). Physikalischer Kraftbegriff gegen Alltagssprache.
- **G / M / E:** E nennt das Hooke'sche Gesetz (Verlängerung proportional zur Kraft); G und M beschreiben Verformung.
- **Aufgabenformen:** Wirkung einer Kraft erkennen (Verformung, Beschleunigung, Richtungsänderung), Federkraftmesser lesen (🖼), einfache Proportion (E: doppelte Kraft, doppelte Dehnung).
- **Schülerfehler:**
  - „Kraft“ als Eigenschaft eines Körpers („der Ball hat Kraft“) (*neu:* `kraft-besitz`).
  - Kraft nur bei Bewegung.
  - Hooke gilt unbegrenzt (Elastizitätsgrenze).
- **Eignung:** ❓ fest, wenige 🎲 (E: Dehnung proportional). **F** (Newton). Begriffe: Kraft, Newton, Federkraftmesser, Elastizität.

#### 8.2 Masse und Gewichtskraft
- **Leitidee:** Mechanik: Dynamik · G M E · 3.1.5 (5)
- **Inhalte:** Masse (kg) ist die Menge Stoff, ortsunabhängig; Gewichtskraft (N) hängt vom Ort ab. M und E: Ortsfaktor g, F_G = m·g.
- **G / M / E:** G beschreibt Zusammenhang und Unterschied nur verbal; M und E rechnen.
- **Aufgabenformen:**
  - F_G aus m (🎲, g = 9,81 N/kg, Alternative 10 N/kg im Text).
  - m aus F_G (🎲).
  - Mond, Erde: gleiche Masse, andere Gewichtskraft.
  - Waage zeigt kg, misst aber Kraft.
- **Schülerfehler:**
  - Masse und Gewichtskraft verwechselt (*neu:* `masse-gewicht`).
  - „Gewicht in kg“ ohne Unterschied.
  - g als 9,81 m/s ohne Quadrat bzw. N/kg und m/s² durcheinander (*neu:* `einheit-g`).
- **Eignung:** 🎲 stark (M/E), ❓ Begriffe. **F**, Fehlvorstellung wichtig **V**. Schätzfragen: Gewichtskraft eines Apfels (≈ 1 N), eines Schülers.

#### 8.3 Trägheit und Newtons Prinzipien (verbal)
- **Leitidee:** Mechanik: Dynamik · G M E · 3.1.5 (1), (4)
- **Inhalte:** Trägheitsprinzip beschreiben und anwenden (G, M) bzw. beschreiben (E). Newtons Prinzipien zur verbalen Erklärung einfacher Alltagssituationen (nur E nennt (4)).
- **G / M / E:** (4) steht nur in der Spalte E; Wechselwirkungsprinzip nennt der Plan nicht gesondert.
- **Aufgabenformen:** Tischtuchversuch, Ruck beim Anfahren, Bremsen mit Gurt erklären; „Welche Kraft wirkt, welche Gegenkraft?“ (E, verbal).
- **Schülerfehler:**
  - Bewegung braucht immer eine Kraft (aristotelische Vorstellung) (*neu:* `bewegung-kraft`).
  - Gegenkraft hebt sich auf, obwohl sie an einem anderen Körper angreift (*neu:* `wechselwirkung`).
  - Trägheit ist eine Kraft.
- **Eignung:** ❓ fest, Paare (Situation ↔ Prinzip), 🖼 Kräftepfeile **B**. Kein F.

#### 8.4 Kräfte zusammensetzen: Gleichgewicht und resultierende Kraft
- **Leitidee:** Mechanik: Dynamik · G M E · 3.1.5 (6)
- **Inhalte:** Mehrere Kräfte auf einen Körper eindimensional zusammenfassen. M und E: resultierende Kraft, Kräftegleichgewicht; E rechnet quantitativ.
- **G / M / E:** G beschreibt, M beschreibt mit den Begriffen, E beschreibt quantitativ.
- **Aufgabenformen:**
  - F_res aus zwei Kräften auf einer Linie (🎲, Betrag und Richtung).
  - Ist der Körper im Gleichgewicht? (🖼)
  - Fehlende Kraft ergänzen.
  - Seilziehen: beide gleich stark, was passiert?
- **Schülerfehler:**
  - Kräfte entgegengesetzter Richtung addiert statt subtrahiert (*neu:* `kraefte-vorzeichen`).
  - Gleichgewicht bedeutet Ruhe (statt gleichförmige Bewegung möglich).
  - Reibung vergessen.
- **Eignung:** 🎲 (M/E), 🖼 Kräftepfeile **B**. **F.**

#### 8.5 Sicheres Verhalten im Straßenverkehr
- **Leitidee:** Mechanik: Kinematik und Dynamik · G M E · 3.1.4 (3), 3.1.5 (7)
- **Inhalte:** Aus Mechanik Regeln ableiten und bewerten: Reaktionszeit, Anhalteweg, Sicherheitsgurt, Abstand.
- **G / M / E:** für alle drei Niveaus gleich.
- **Aufgabenformen:**
  - Reaktionsweg aus v und t_R (🎲, s = v·t, Anwendung von v = s/t).
  - Wie verändert sich der Weg bei doppelter Geschwindigkeit? (qualitativ; ein Quadrat im Bremsweg nennt der Plan hier nicht).
  - Gurt, Kindersitz, Abstand begründen.
- **Schülerfehler:**
  - Bremsweg proportional zur Geschwindigkeit.
  - Reaktionsweg = Bremsweg.
  - Km/h und m/s gemischt (*neu:* `kmh-ms-vertauscht`).
- **Eignung:** 🎲 für Reaktionsweg, ❓ Bewertung. **F.** Schätzfragen: Reaktionszeit, Bremsweg bei 50 km/h.

#### 8.6 Einfache Maschinen: Hebel und Rollen
- **Leitidee:** Mechanik: Dynamik · G M E · 3.1.5 (8)
- **Inhalte:** Eine einfache Maschine (Hebel, Rolle) untersuchen (G, M experimentell, E beschreibend) und Anwendungen beschreiben. Der Plan nennt kein Hebelgesetz als Formel.
- **Aufgabenformen:** Hebel erkennen (Schere, Wippe, Brechstange), „Wo hilft die Maschine?“ (Kraft sparen, Richtung ändern), lose und feste Rolle unterscheiden (Beschreibung).
- **Schülerfehler:**
  - Maschinen sparen Arbeit (Energie) statt Kraft (*neu:* `maschine-arbeit`).
  - Rolle verdoppelt die Kraft.
- **Eignung:** ❓ fest, 🖼 Hebelbilder **B**. Rechenaufgaben nur als Zusatz mit Hebelgesetz, im Plan nicht genannt.

#### 8.7 Licht, Schatten, Sehen und Finsternisse
- **Leitidee:** Optik und Akustik · G M E · 3.1.3 (1)–(5)
- **Inhalte:** Sender und Empfänger beim Sehen. Lichtausbreitung im Lichtstrahlenmodell, Schattenraum und Schattenbild, Kern- und Halbschatten. Mondphasen, Sonnen- und Mondfinsternis. Streuung, Absorption (M, E auch Emission und Transmission).
- **G / M / E:** G nennt, M beschreibt, E erklärt die Schatten. Mondphasen und Finsternisse erklären alle drei Niveaus, G mit offener Beispielliste, M und E mit den drei festen Phänomenen. Emission und Transmission nennen nur M und E.
- **Aufgabenformen:** Schatten bei Lichtquelle und Gegenstand (🖼), Skizze Mondphase, Wann ist Sonnenfinsternis? (Neumond), Körper nach Lichtdurchlässigkeit sortieren.
- **Schülerfehler:**
  - Mondphasen entstehen durch den Erdschatten (*neu:* `mondphase-erdschatten`).
  - Wir sehen, weil unser Auge Licht aussendet (Sehstrahlen).
  - Schatten ist größer, wenn die Lichtquelle näher am Schirm ist (Lage und Größe vertauscht).
  - Licht „hört irgendwo auf“ (Reichweite).
- **Eignung:** ❓ fest, 🖼 Strahlengang **B** und Mondphasenbild **B**. Kein F. Begriffe: Lichtquelle, Schattenraum, Halbschatten, Neumond.

#### 8.8 Reflexion und Spiegelbild
- **Leitidee:** Optik und Akustik · G M E · 3.1.3 (6)
- **Inhalte:** Reflexion an ebenen Flächen, Reflexionsgesetz (Einfallswinkel = Reflexionswinkel); nur E nennt das Spiegelbild.
- **Aufgabenformen:** Winkel bestimmen (🎲, α = α′, zum Lot gemessen), Strahlengang am ebenen Spiegel (🖼), Spiegelbild konstruieren (E), Mehrfachspiegel.
- **Schülerfehler:**
  - Winkel zur Spiegelfläche statt zum Lot gemessen (*neu:* `winkel-zum-lot`).
  - Spiegelbild liegt „auf“ dem Spiegel.
  - Reflexion nur an glatten Flächen (diffuse Reflexion übersehen).
- **Eignung:** 🎲 einfache Winkelaufgaben, 🖼 Strahlengang **B**. **F** (Winkel in °).

#### 8.9 Brechung und Linsen
- **Leitidee:** Optik und Akustik · G M E · 3.1.3 (7), (8)
- **Inhalte:** Brechung beim Übergang zwischen Stoffen beschreiben; Sammellinse und Brennpunkt. Der Plan nennt kein Brechungsgesetz und keine Linsenformel.
- **Aufgabenformen:** Strahl bricht zum Lot oder vom Lot weg (Luft → Wasser), Sammellinse bündelt, Brennpunkt zeigen, Lupe.
- **Schülerfehler:**
  - Strahl wird zur Wasseroberfläche gebrochen (statt zum Lot).
  - Brennpunkt = Linsenmitte.
  - Gegenstand erscheint „tiefer“ (Scheintiefe) wird für Fehler gehalten.
- **Eignung:** ❓ fest, 🖼 Strahlengang **B**. Kein F. Begriffe: Brechung, Lot, Sammellinse, Brennpunkt, Brennweite.

#### 8.10 Farben, Prisma und Spektrum
- **Leitidee:** Optik und Akustik · G M E · 3.1.3 (9), (10)
- **Inhalte:** Weißes Licht wird im Prisma zerlegt (G Prisma; M und E optisches Spektrum). Teilkompetenz (10) fehlt auf G; M beschreibt die Grenzen der Wahrnehmung (optischer Bereich), E erkennt sichtbares Licht als Ausschnitt des elektromagnetischen Spektrums (Infrarot, Ultraviolett).
- **Aufgabenformen:** Farbreihenfolge (rot außen, violett stärker gebrochen), IR und UV in Alltag und Gefahren (Sonnenschutz), Reihenfolge der Strahlungsarten.
- **Schülerfehler:**
  - Das Prisma „färbt“ das Licht (statt zerlegt).
  - UV ist sichtbar.
  - Rot wird am stärksten gebrochen (*neu:* `prisma-rot`).
- **Eignung:** ❓ fest, Paare (Strahlungsart ↔ Anwendung). 🖼 Spektrum **B** (Farbleiste). Kein F.

#### 8.11 Magnetismus
- **Leitidee:** Magnetismus · G M E · 3.1.6 (1), (2)
- **Inhalte:** ferromagnetische Stoffe, Pole, Anziehen und Abstoßen. Magnetfeld (M, E), Feldlinien von Stab- (M, E) und Hufeisenmagneten (E), Erdmagnetfeld, Kompass, Elementarmagnete-Modell.
- **G / M / E:** G untersucht mit einfachen Experimenten und nennt Pole und Wechselwirkung; M nennt das Feld; E beschreibt das Zusammenwirken mehrerer Magnete, Feldlinien und Erdmagnetfeld.
- **Aufgabenformen:** Stoffe magnetisch oder nicht, Pole zeichnen (Feldlinien von Nord nach Süd, 🖼), Kompassnadel im Feld, Magnet teilen (zwei Magnete).
- **Schülerfehler:**
  - Magnete ziehen alle Metalle an (nur Eisen, Nickel, Cobalt).
  - Gleiche Pole ziehen sich an.
  - Beim Teilen entsteht ein einzelner Pol (*neu:* `monopol`).
  - Der Nordpol der Nadel zeigt zum magnetischen Südpol der Erde nicht verstanden (Richtung).
- **Eignung:** ❓ fest, 🖼 Feldlinienbilder **B**. Kein F.

---

### Klasse 9

#### 9.1 Stromkreis, Bauteile, Leiter und Nichtleiter
- **Leitidee:** Grundgrößen der Elektrizitätslehre · G M E · 3.1.7 (1), (2), (4), (5)
- **Inhalte:** Bauteile (Quelle, Schalter, Lampe, Leitung) und ihre Funktion, Schaltzeichen, Schaltplan lesen und aufbauen, Leiter und Nichtleiter, Modelle zum Stromkreis (G und M beschreiben, M und E erklären).
- **Aufgabenformen:** Schaltzeichen zuordnen, Schaltplan auf Stromfluss prüfen (brennt die Lampe?) (🖼), Leiter/Nichtleiter zuordnen.
- **Schülerfehler:**
  - Strom fließt von beiden Polen „in die Lampe hinein“ (Zwei-Seiten-Vorstellung) (*neu:* `strom-beidseitig`).
  - Strom wird in der Lampe „verbraucht“ (*neu:* `strom-verbraucht`).
  - Wasser leitet nicht (reines Wasser, Leitungswasser).
- **Eignung:** ❓ fest, 🖼 Schaltpläne **B**, Paare (Schaltzeichen ↔ Bauteil). Kein F.

#### 9.2 Stromstärke und Spannung messen
- **Leitidee:** Grundgrößen der Elektrizitätslehre · G M E · 3.1.7 (3), (6)
- **Inhalte:** Ströme brauchen einen Antrieb und werden durch Widerstände beeinflusst (Stromstärke, Spannung, Widerstand, Ladung); I und U messen (Amperemeter in Reihe, Voltmeter parallel).
- **Aufgabenformen:** Messgerät richtig einbauen (🖼), Skala ablesen (🎲), Einheiten A, V, Ω zuordnen.
- **Schülerfehler:**
  - Amperemeter parallel zur Lampe angeschlossen (Kurzschluss) (*neu:* `messgeraet-falsch`).
  - Spannung „fließt“ durch den Draht (Spannung und Strom vermischt) (*neu:* `spannung-fliesst`).
  - Strom wird nach der Lampe kleiner.
- **Eignung:** ❓ fest, 🎲 Ablesen, 🖼 Schaltplan **B**. **F** (A, mA, V).

#### 9.3 Reihen- und Parallelschaltung
- **Leitidee:** Grundgrößen der Elektrizitätslehre · G M E · 3.1.7 (7)
- **Inhalte:** Gesetzmäßigkeiten für I und U in Reihe und parallel beschreiben und anwenden (G, M anwenden; M und E erläutern).
- **Aufgabenformen:** Reihe: I gleich, U addiert (🎲); parallel: U gleich, I addiert (🎲). Welche Lampe leuchtet, wenn eine ausfällt? (🖼)
- **Schülerfehler:**
  - Bei Reihe teilt sich der Strom (*neu:* `reihe-strom-teilt`).
  - Parallelschaltung addiert die Spannungen.
  - „In der Wohnung sind alle Geräte in Reihe.“
- **Eignung:** 🎲 stark, 🖼 Schaltplan **B**. **F.**

#### 9.4 Widerstand und Ohmsches Gesetz
- **Leitidee:** Grundgrößen der Elektrizitätslehre · M E · 3.1.7 (12), (13); G ohne (12), (13)
- **Inhalte:** R = U/I untersuchen und erläutern; M untersucht die Abhängigkeit des Widerstands von Länge, Querschnitt und Material und beschreibt veränderliche Widerstände; E zeichnet Kennlinien auf und interpretiert sie (Draht, technischer Widerstand, Diode).
- **Aufgabenformen:** R aus U und I (🎲), I aus U und R (🎲), Kennlinie lesen (🖼), „Wird der Draht länger, so …“.
- **Schülerfehler:**
  - Mehr Spannung heißt mehr Widerstand (*neu:* `r-proportional-u`).
  - R als Eigenschaft der Spannung.
  - Ω mit Ampere verwechselt (`einheit-vergessen`).
- **Eignung:** 🎲 (M/E), 🖼 Kennlinien **B**. **F.** G: Eignung nur für verbale Vorstellung eines „Widerstands“ (Pfad 9.2).

#### 9.5 Bauteile und Widerstandsschaltungen
- **Leitidee:** Grundgrößen der Elektrizitätslehre · M E · 3.1.7 (14), (15)
- **Inhalte:** M untersucht einfache elektronische Bauteile (Diode, LED, temperatur- und lichtabhängige Widerstände); E untersucht die Reihen- und Parallelschaltung zweier Widerstände (R_ges = R₁ + R₂, 1/R_ges = 1/R₁ + 1/R₂).
- **Aufgabenformen:** R_ges berechnen (🎲, E), Welche Schaltung hat den kleineren Gesamtwiderstand?, Sperrrichtung der Diode, Dämmerungsschalter beschreiben.
- **Schülerfehler:**
  - Parallel geschaltet ergibt R₁ + R₂ (*neu:* `r-parallel-summe`).
  - Kehrwert vergessen: 1/R_ges = 1/R₁ + 1/R₂ als R_ges = 1/R₁ + 1/R₂ (*neu:* `kehrwert-vergessen`).
  - LED leuchtet in beiden Richtungen.
- **Eignung:** 🎲 (E) mit Fehlerkennungen, 🖼 Schaltplan **B**. **F.**

#### 9.6 Elektrische Leistung und Energie
- **Leitidee:** Grundgrößen der Elektrizitätslehre · G M E · 3.1.7 (8), (9)
- **Inhalte:** Energietransport im Stromkreis; Zusammenhang von I, U, Leistung und Energie (M, E: P = U·I). Angaben auf Geräten (Typenschild: V, A, W) beschreiben.
- **G / M / E:** G beschreibt ohne Formel.
- **Aufgabenformen:** P aus U und I (🎲), I aus P und U (🎲), Typenschild lesen, Energie in Wh/kWh aus P und t (Zusatz; der Plan nennt die Beziehung nur verbal, die Rechnung ergibt sich aus P = E/t), Kosten eines Geräts (Zusatz).
- **Schülerfehler:**
  - P in W mit E in kWh vertauscht (*neu:* `leistung-energie`).
  - „Stromverbrauch“ als verbrauchte Strommenge.
  - mA nicht in A umgerechnet (*neu:* `einheit-milli`).
- **Eignung:** 🎲 stark (M/E). **F.** Schätzfragen: Leistung Toaster, Smartphone-Ladegerät, Fön.

#### 9.7 Wirkungen und Gefahren des elektrischen Stroms
- **Leitidee:** Grundgrößen der Elektrizitätslehre · G M E · 3.1.7 (10), (11)
- **Inhalte:** thermische und magnetische Wirkung des Stroms (Spule, Elektromagnet, Elektromotor); Gefahren des Stroms und Schutz (Sicherung, Schutzleiter, FI nicht genannt).
- **Aufgabenformen:** Wirkung zuordnen (Toaster: thermisch, Klingel: magnetisch), Sicherung/Schutzleiter erklären, Verhalten bei Stromunfall.
- **Schülerfehler:**
  - Schutzleiter führt den Strom des Geräts.
  - Vögel auf der Leitung „spüren nichts“ wegen Gummifüßen.
  - Sicherung verhindert Berührungsunfälle.
- **Eignung:** ❓ fest, Paare (Wirkung ↔ Gerät), 🖼 Elektromagnet **B**. Kein F.

#### 9.8 Energie quantitativ: Lageenergie, Leistung, Wirkungsgrad
- **Leitidee:** Energie · M E (G ohne Rechnung) · 3.1.2 (6)–(9)
- **Inhalte:** Nur E berechnet die Lageenergie (E = m·g·h, Nullniveau). Leistung P = E/t (M) bzw. ΔE/Δt (E). Typische Leistungen im Alltag ermitteln und vergleichen. Zusammenhang von zugeführter und nutzbarer Energie (Wirkungsgrad) beschreiben, alle Niveaus.
- **Aufgabenformen:** E_Lage (🎲, E), P = E/t (🎲, M/E), Wirkungsgrad aus Nutz- und zugeführter Energie (Zusatz, Formel nicht im Plan), Sankey-Diagramme (🖼).
- **Schülerfehler:**
  - Nullniveau vergessen.
  - Masse statt Gewichtskraft eingesetzt oder g vergessen (*neu:* `g-vergessen`).
  - Wirkungsgrad über 100 % (nutz/zugeführt vertauscht) (*neu:* `wirkungsgrad-umgekehrt`).
- **Eignung:** 🎲 stark, 🖼 Sankey **B**. **F.**

#### 9.9 Energieversorgung und Energieentwertung
- **Leitidee:** Energie · G M E · 3.1.2 (4), (5), (10)
- **Inhalte:** Kraftwerke mit Energieübertragungsketten beschreiben (Wasser-, Kohlekraftwerk), Energieentwertung, Maßnahmen für sorgsamen Umgang.
- **Aufgabenformen:** Kette ergänzen (Kohlekraftwerk: chemisch → thermisch → mechanisch → elektrisch), Kraftwerke vergleichen, „Energieerzeugung“ physikalisch deuten.
- **Schülerfehler:**
  - Kraftwerke erzeugen Energie (*neu:* `energie-erzeugt`).
  - Erneuerbare haben keine Verluste.
  - Atomkraft setzt keine thermische Energie frei.
- **Eignung:** ❓ fest, Paare (Kraftwerk ↔ Energieträger), 🖼 Ketten **B**. Kein F.

#### 9.10 Dichte und Temperatur (quantitativ), Kelvin
- **Leitidee:** Grundlagen der Wärmelehre · E (M: weitere Skala) · 3.1.8 (1), (2)
- **Inhalte:** E: Änderung von Volumen und Dichte (ρ = m/V) bei Erwärmung; Celsius- und Kelvinskala mit absolutem Nullpunkt (T = ϑ + 273 K). M beschreibt eine weitere Temperaturskala. Aufbauend auf 7.5.
- **Aufgabenformen:** ρ aus m und V (🎲, E), Schwimmen oder Sinken aus ρ, Celsius ↔ Kelvin, Ausdehnung bei Erwärmung erklären.
- **Schülerfehler:**
  - Dichte als Masse (ohne Volumen) gedeutet.
  - Beim Erwärmen nimmt die Masse zu.
  - 0 K = −273 °C als „kälteste Temperatur im Alltag“ (Absolutnullpunkt).
- **Eignung:** 🎲 (E), ❓ fest. **F** (g/cm³, kg/m³).

---

### Klasse 10

#### 10.1 Elektromagnetische Induktion
- **Leitidee:** Elektromagnetismus · M E · 3.2.2 (1)
- **Inhalte:** Induktion qualitativ untersuchen und beschreiben (Magnet und Spule, Bewegung nötig).
- **Aufgabenformen:** Wann leuchtet die Lampe? (Magnet bewegt/ruht), Wirkung der Windungszahl und Geschwindigkeit (je-desto).
- **Schülerfehler:**
  - Ruhender Magnet in der Spule induziert Spannung.
  - Strom entsteht aus nichts (Energieerhaltung vergessen).
- **Eignung:** ❓ fest, 🖼 Aufbau **B**. Kein F.

#### 10.2 Generator, Transformator und Stromnetz
- **Leitidee:** Elektromagnetismus · M E · 3.2.2 (2), (3), (4)
- **Inhalte:** Funktionsweise von Generator und Transformator qualitativ; elektrische Energieversorgung (Wechselspannung, Transformator, Stromnetz; E zusätzlich Gleichspannung); Angaben auf Alltagsgeräten (Akkuladung, Gleich-/Wechselspannung).
- **Aufgabenformen:** Hochspannung im Netz, Verluste kleiner; Netzteil: Wechsel- → Gleichspannung; Ladegerät lesen (mAh, V, W).
- **Schülerfehler:**
  - Transformator erzeugt Energie.
  - Gleichspannung lässt sich transformieren.
  - mAh als Energieangabe.
- **Eignung:** ❓ fest, Paare (Gerät ↔ Angabe). Kein Trafoformel im Plan. **F** nur Einheiten.

#### 10.3 Thermische Energie und Erwärmung
- **Leitidee:** Wärmelehre und Klimaphysik · M E · 3.2.3 (1)
- **Inhalte:** M berechnet den Energiebedarf zur Erwärmung von Wasser; E beschreibt die Änderung der thermischen Energie bei Temperaturänderung (ΔE = c·m·ΔT).
- **Aufgabenformen:** ΔE für Wasser (🎲, c = 4,19 kJ/(kg·K), im Text angeben), Temperaturanstieg aus ΔE (E), Wasserkocher: Zeit aus P und ΔE (verbindet mit P = E/t).
- **Schülerfehler:**
  - ΔT in K und °C vertauscht (gleiche Differenz, aber falsche Umrechnung).
  - g statt kg, kJ statt J (`einheit-milli`).
  - Temperatur und Energie gleichgesetzt.
- **Eignung:** 🎲 stark. **F.**

#### 10.4 Treibhauseffekt
- **Leitidee:** Wärmelehre und Klimaphysik · M E · 3.2.3 (2)
- **Inhalte:** Natürlicher und anthropogener Treibhauseffekt mit Strahlungshaushalt, Rückstrahlungsvermögen (Albedo), Treibhausgase, Wellenlänge und elektromagnetisches Spektrum im Überblick.
- **Aufgabenformen:** Strahlungsbilanz beschreiben, Albedo von Eis und Wald vergleichen, Treibhausgas nennen.
- **Schülerfehler:**
  - Treibhauseffekt = Ozonloch (*neu:* `treibhaus-ozonloch`).
  - Ohne Treibhauseffekt wäre es auf der Erde angenehm warm (er ist natürlich nötig).
  - Treibhausgase „sperren“ Sonnenlicht aus.
- **Eignung:** ❓ fest, 🖼 Strahlungsbilanz **B**. Kein F.

#### 10.5 Klimawandel und Energiezukunft
- **Leitidee:** Wärmelehre und Klimaphysik · M E · 3.2.3 (3), (4)
- **Inhalte:** Auswirkungen auf das Klima beschreiben und beurteilen (Kippelemente); Energieversorgung und Anpassungsmaßnahmen nach fachlichen, ökologischen, ökonomischen und sozialen Aspekten vergleichen (nachhaltige Versorgung, Speicherung).
- **Aufgabenformen:** Aussagen als Fakt oder Meinung einordnen, Vor- und Nachteile von Windkraft, Photovoltaik, Speicher.
- **Schülerfehler:**
  - Einzelwetter als Beleg gegen Klimawandel.
  - Ein Verfahren als „ganz sauber“.
- **Eignung:** ❓ fest (Bewertungsfragen; Belegfragen mit Quellenangabe prüfen). Kein F.

#### 10.6 Atombau und Isotope
- **Leitidee:** Struktur der Materie · M E · 3.2.4 (1)
- **Inhalte:** Struktur der Materie im Überblick; Aufbau des Atoms (Hülle, Kern, Elektron, Proton, Neutron, Kernladungszahl, Massenzahl, Isotope).
- **Aufgabenformen:** Protonen, Neutronen, Elektronen aus Z und A (🎲), Isotope erkennen, Atommodell zuordnen.
- **Schülerfehler:**
  - Massenzahl = Protonenzahl (*neu:* `a-z-vertauscht`).
  - Elektronen im Kern.
  - Ein Isotop ist ein anderes Element.
- **Eignung:** 🎲 (Neutronenzahl = A − Z), ❓ Begriffe, 🖼 Atommodell **B**.

#### 10.7 Radioaktivität, Strahlungsarten und Halbwertszeit
- **Leitidee:** Struktur der Materie · M E · 3.2.4 (2)
- **Inhalte:** Kernumwandlungen und ionisierende Strahlung (Spontanzerfall, α-, β-, γ-Strahlung, Halbwertszeit, Aktivität, Zählrate).
- **Aufgabenformen:** Halbwertszeit aus Zerfallskurve ablesen (🖼), Rest nach n Halbwertszeiten (🎲), Strahlungsart und Durchdringung zuordnen.
- **Schülerfehler:**
  - Nach zwei Halbwertszeiten ist alles zerfallen (*neu:* `halbwertszeit-doppelt`).
  - Halbwertszeit = halbe Lebensdauer.
  - γ-Strahlung besteht aus Teilchen mit Masse.
- **Eignung:** 🎲 (Rest = N₀/2ⁿ), 🖼 Zerfallskurve **B**. **F.**

#### 10.8 Wirkungen ionisierender Strahlung und Schutz
- **Leitidee:** Struktur der Materie · M E · 3.2.4 (3), (6)
- **Inhalte:** biologische Wirkungen und Folgen, Anwendungen (Röntgen), Absorption und Abschirmung, Lagerung radioaktiver Abfälle.
- **M / E:** M spricht von „Endlagerung“, E von „Lagerung radioaktiver Abfälle“.
- **Aufgabenformen:** Schutz durch Abstand, Zeit, Abschirmung; Röntgenaufnahme vs. Strahlentherapie; Alltagsstrahlung einordnen.
- **Schülerfehler:**
  - Bestrahlung = Kontamination (*neu:* `strahlung-kontamination`).
  - Röntgenstrahlung macht Gegenstände radioaktiv.
  - Natürliche Strahlung gibt es nicht.
- **Eignung:** ❓ fest, Paare (Strahlung ↔ Abschirmung). Kein F.

#### 10.9 Kernspaltung und Kernfusion; Nutzen und Risiken
- **Leitidee:** Struktur der Materie · M E · 3.2.4 (4), (5)
- **Inhalte:** Kernspaltung und Kernfusion beschreiben (E: Sterne); Nutzen und Risiken medizinischer und technischer Anwendungen abwägen.
- **Aufgabenformen:** Spaltung vs. Fusion zuordnen, Sonne als Fusionsreaktor, Argumente sortieren.
- **Schülerfehler:**
  - Kernfusion in Kernkraftwerken.
  - Kernkraftwerk kann explodieren wie eine Atombombe.
  - Bewertung ohne physikalisches Argument.
- **Eignung:** ❓ fest, Paare. Kein F.

#### 10.10 Modelle, Messen und Überprüfbarkeit (Rückblick)
- **Leitidee:** Denk- und Arbeitsweisen · M E (SI-System nur E) · 3.2.1 (1)–(4)
- **Inhalte:** Beobachtung vs. Erklärung, überprüfbare Aussagen, Modelle (Teilchenmodell, Atommodelle), die Bedeutung des SI-Systems (nur E).
- **Aufgabenformen:** Atommodell passend zum Befund wählen, Aussage prüfen, Modellgrenzen erkennen.
- **Schülerfehler:** siehe 7.1.
- **Eignung:** ❓ fest. Wiederholung von 7.1 und 7.2 für Niveau E.

---

## 3. Anhang: Was in der Sek I bewusst fehlt

- Kein Hooke'sches Gesetz als Formel, kein Hebelgesetz, kein Brechungsgesetz, keine Linsenformel, kein Ohm'sches Gesetz auf G (nur der Zusammenhang). Der Plan nennt sie nicht.
- Quantitative Kinematik (Beschleunigung, s = ½at²), Impuls und Erhaltungssätze liegen auch in Sek I nicht vor; sie stehen im Gymnasium in Klasse 11.
- Reibung, Druck, Auftrieb und Schweredruck kommen im Plan nicht vor (der qualitative Dichtebegriff steht im BNT-Plan, siehe `bnt.md`).
