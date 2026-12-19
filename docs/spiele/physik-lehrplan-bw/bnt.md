# Physikanteil im Fach BNT (Biologie, Naturphänomene und Technik), Klassen 5/6

Recherche für die Physik-Pakete (Issue #1856, Phase P0). Stand: 18. Dezember 2026. Alle Inhalte in eigenen Worten. Schlagwörter fürs Paket: `fach::physik`, `klasse::5|6` (ohne Niveau). Übersicht und Quellen: [`../physik-lehrplan-bw.md`](../physik-lehrplan-bw.md). Anschlussthemen für Klasse 7: [`gymnasium.md`](gymnasium.md) und [`sek1.md`](sek1.md).

---

## 1. Quellen und Stand

- **Gymnasium:** Bildungsplan BNT, Klassen 5/6, vom 23. März 2016 (V1): `https://www.bildungsplaene-bw.de/,Lde/BP2016BW_ALLG_GYM_BNT`. Physikalische Abschnitte: 3.1.2 „Materialien trennen – Umwelt schützen“, 3.1.3 „Wasser – ein lebenswichtiger Stoff“, 3.1.4 „Energie effizient nutzen“ (Einzelseiten `…GYM_BNT_IK_5-6_02` bis `…_04`). Außerdem 3.1.1 „Denk- und Arbeitsweisen der Naturwissenschaften und der Technik“ (Experimentieren, Messen, Protokoll).
- **Sek I:** gemeinsamer Bildungsplan BNT, Klassen 5/6, vom 23. März 2016 (V1): `https://www.bildungsplaene-bw.de/,Lde/BP2016BW_ALLG_SEK1_BNT`. Gleiche Abschnitte 3.1.2 bis 3.1.4, mit den Spalten G, M, E. Dazu technische Abschnitte 3.1.10 „Ein Produkt entsteht“ und 3.1.11 „Ein bewegtes Objekt erfinden“ (Werkstoffe, Bauen; sie sind Technik, nicht Physik, und kommen hier nicht vor).
- **V3.0 gibt es für BNT nicht.** Die Übersichtsseiten führen BNT nur mit V1 (23.3.2016). Die V3.0-Biologie für Klasse 5/6 (8.4.2026) enthält nur Säugetiere, Angepasstheiten, Erwachsenwerden, Insekten und Blütenpflanzen und keinen Physikanteil. Das KM-Schreiben vom 22.7.2025 erlaubt für 2025/26 weiterhin die BNT-Lehrwerke. Wie die physikalischen BNT-Inhalte ab 2026/27 in Klasse 5/6 unterrichtet werden, ist aus den Plänen nicht erkennbar; die Inhalte „Messgeräte entwickeln“ und „Energie effizient nutzen“ erscheinen in V3.0 als Physik in Klasse 7. **Offener Punkt:** Ob BNT in Klasse 5/6 ab 2026/27 weiter gilt, bei Cornelius oder einer Lehrkraft klären, bevor `bnt5`/`bnt6` gebaut werden.
- **Niveaus:** Die Spalten G, M, E unterscheiden sich bei den physikalischen Standards fast nur in einzelnen Verben („begründen“ statt „erklären“). Deshalb genügen die Schlagwörter `klasse::5` und `klasse::6`.
- **Zuordnung Klasse 5/6 (nicht amtlich):** Der Plan nennt nur 5/6 und keine Reihenfolge. Vorschlag: Klasse 5 „Materialien trennen“ und „Wasser“, Klasse 6 „Energie“. Eine Quelle dafür gibt es nicht (Schulbuch-Inhaltsverzeichnisse zu BNT waren nicht frei zu finden); Pakete tragen deshalb beide Klassen-Schlagwörter, wenn die Schule sie anders legt.
- **g = 9,81 oder 10 N/kg** spielt in BNT keine Rolle (keine Kraftrechnung).

---

## 2. Themenlisten

Zeichen wie in `sek1.md`: 🎲, ❓, 🖼, **F** (Formeln und Einheiten), **B** (Bild nötig), **V** (Fehlvorstellungen wichtig). In BNT gibt es keine Formeln; erzeugte Aufgaben sind Messwerte und Zuordnungen.

### Klasse 5 (Vorschlag)

#### bnt5-01 Materialien und ihre Eigenschaften, Stoffe trennen
- **Leitidee:** BNT 3.1.2 (2), (3), (5) · alle Niveaus
- **Inhalte:** Materialien nach Eigenschaften unterscheiden (Aussehen, elektrisch leitend, ferromagnetisch, Dichte) und passende Trennverfahren wählen (Auslesen, Leitfähigkeitsprüfung, Magnettrennung, Schwimmtrennung). Verbundstoffe (zum Beispiel Getränkeverpackung) in ihre Bestandteile trennen. Recycling nach Materialeigenschaften.
- **Aufgabenformen:**
  - Welches Verfahren trennt Eisenschrott von Plastik? (Magnet).
  - Leiter oder Nichtleiter (Kupfer, Holz, Eisen).
  - Welches Material schwimmt auf Wasser?
  - Verbundstoff erkennen.
- **Schülerfehler:**
  - Alle Metalle sind magnetisch (*neu:* `metall-magnetisch`).
  - Was nicht magnetisch ist, leitet nicht.
  - Was groß ist, sinkt (Dichte mit Größe verwechselt).
- **Eignung:** ❓ fest, Paare (Material ↔ Eigenschaft ↔ Trennverfahren). Kein F, Bild nicht nötig. Begriffe: Verbundstoff, Wertstoff, leitend, ferromagnetisch.

#### bnt5-02 Wasser: Temperatur und Aggregatzustände
- **Leitidee:** BNT 3.1.3 (1), (2) · alle Niveaus
- **Inhalte:** Erwärmen und Abkühlen von Wasser beschreiben (Aggregatzustand, Volumenänderung). Temperaturverlauf beim Erhitzen dokumentieren und die Siedetemperatur ermitteln (Celsiusskala).
- **Aufgabenformen:**
  - Zustand bei 0 °C, 20 °C, 100 °C nennen.
  - Aus einer Messreihe (Zeit, Temperatur) die Siedetemperatur ablesen (🎲).
  - Thermometer ablesen.
  - Schmelzen, Verdampfen, Erstarren, Kondensieren zuordnen.
- **Schülerfehler:**
  - Wasser wird während des Siedens noch wärmer (Temperatur-Plateau übersehen) (*neu:* `siede-plateau`).
  - Dampf ist sichtbar (Nebel mit Wasserdampf verwechselt).
  - Eis hat 0 °C und deshalb „keine Temperatur“.
- **Eignung:** 🎲 Ablesen aus Tabellen, 🖼 Zeit-Temperatur-Diagramm **B**, ❓ Begriffe. **F** nur °C.

#### bnt5-03 Masse, Volumen und Dichte (qualitativ): Schwimmen, Schweben, Sinken
- **Leitidee:** BNT 3.1.3 (4), (5) · alle Niveaus
- **Inhalte:** Masse und Volumen eines Körpers bestimmen. Schwimmen, Schweben, Sinken mit einem **qualitativen Dichtebegriff** erklären (keine Formel ρ = m/V in BNT; sie folgt in Klasse 9/10).
- **Aufgabenformen:** Masse mit der Waage, Volumen durch Wasserverdrängung; „Was ist dichter, Holz oder Wasser?“; U-Boot sinkt und taucht auf (qualitativ).
- **Schülerfehler:**
  - Schwere Körper sinken immer (Dichte und Masse vermischt) (*neu:* `schwer-sinkt`).
  - Ein Stück Metall schwimmt nie (Schiff).
  - Volumen = Masse.
- **Eignung:** ❓ fest, wenige 🎲 (Volumen durch Verdrängung: V₂ − V₁). **F** (g, ml, cm³). Begriffe: Masse, Volumen, Dichte (qualitativ).

### Klasse 6 (Vorschlag)

#### bnt6-01 Energieübertragungsketten und Energieträger
- **Leitidee:** BNT 3.1.4 (1), (4), (14) · alle Niveaus
- **Inhalte:** Propädeutischer Energiebegriff. Energieübertragungsketten in Natur und Technik beschreiben (Sonne → Pflanze → Mensch, fossile und erneuerbare Energieträger → Haushalt) und Gründe für sorgsamen Umgang erkennen. Verbrennung unter dem Aspekt der Energieabgabe. Energie an einem einfachen technischen Beispiel (Gummibandantrieb, Elektromotor, Sonnenkollektor, Fahrrad) beschreiben.
- **Aufgabenformen:** Kette ergänzen, Energieträger zuordnen, Beispielgerät und Energieform. Die biologischen Teile (Nutzpflanzen (2), (3), Tiere (12), (13)) liegen im Fach Biologie und sind hier nicht erfasst.
- **Schülerfehler:**
  - Energie wird verbraucht (*neu:* `energie-verbraucht`).
  - Kette ohne Sonne am Anfang.
  - Energie „gehört“ zu einem Gegenstand.
- **Eignung:** ❓ fest, Paare (Gerät ↔ Energieform), 🖼 Kette **B**. Kein F.

#### bnt6-02 Verbrennung und Feuer
- **Leitidee:** BNT 3.1.4 (5), (6), (7) · alle Niveaus
- **Inhalte:** brennbare Materialien (Kerzenwachs, Brennergas) und Sauerstoff als Luftbestandteil, Zündtemperatur und Flammtemperatur untersuchen, Feuerlöschen mit den Verbrennungsbedingungen erklären und durchführen (Brandschutz, Verantwortung).
- **Aufgabenformen:** Welche drei Bedingungen braucht ein Feuer? (Brennstoff, Sauerstoff, Zündtemperatur), Welche Löschmethode passt (Fettbrand: nie Wasser)? Kerze unter dem Glas.
- **Schülerfehler:**
  - Feuer braucht nur Brennstoff.
  - Kerze verbrennt „die Luft ganz“ (Sauerstoffanteil).
  - Wasser löscht jeden Brand.
- **Eignung:** ❓ fest. Sicherheitsfragen mit klarer richtiger Antwort. Kein F.

#### bnt6-03 Wärmetransport, Wärmestrahlung und Dämmung
- **Leitidee:** BNT 3.1.4 (8)–(11) · alle Niveaus
- **Inhalte:** die drei thermischen Energietransportarten untersuchen und beschreiben, Wärmestrahlung und Aufnahme durch Materialien (Sonnenkollektor), geeignete Wärmedämmung, Experimente zum sorgsamen Umgang mit Energie (Kochen, Stoßlüften, Beleuchtung) und daraus Alltagsregeln.
- **Aufgabenformen:** Beispiel zu Übertragungsart (Löffel in der Suppe, Heizkörper, Sonne), Dämmstoff wählen, Verhaltensregel begründen.
- **Schülerfehler:**
  - Kälte strömt ins Haus (*neu:* `kaelte-fliesst`).
  - Metall fühlt sich kälter an, also ist es kälter.
  - Dunkle Flächen reflektieren Wärmestrahlung stärker.
- **Eignung:** ❓ fest, Paare, 🖼 **B**. Kein F. Fortsetzung in `ph7-07` und `ph7-08`.

---

## 3. Bezug zu Klasse 7

BNT legt qualitative Grundlagen: Dichte (bnt5-03 → ph9-10), Celsiusskala und Aggregatzustände (bnt5-02 → ph7-05), Energieketten (bnt6-01 → ph7-06), Wärmetransport und Dämmung (bnt6-03 → ph7-07, ph7-08). Wer BNT spielt, soll in Klasse 7 dieselben Begriffe in strengerer Form wiederfinden; Pakete bnt5 und bnt6 sind deshalb schlank (je Thema 6 bis 8 Fragen, kaum Formeln).
