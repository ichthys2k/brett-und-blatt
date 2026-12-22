# Werkzeuge: Chemie (Periodensystem, Formeln, Reaktionsgleichungen, Bilder)

Stand 21.12.2026, Teil von #2006. Code: `packages/engine/src/chem/`, Oberfläche `packages/ui/src/answerTools/gleichung/`. Diese Seite reicht zum Schreiben von Chemie-Paketen; ein Blick in den Code ist nicht nötig. Themenplan: [`lehrplan-chemie.md`](lehrplan-chemie.md).

**Kurz:** Bilder stehen als `figur-<name>-<werte>.svg` in festen Fragen und als `name(werte)` in Aufgabenvorlagen. Formeln, Stoffnamen, molare Massen und Lösungen von Gleichungen **nie von Hand rechnen**: Variablen wie `s: stoff(H2O|CO2)` und Formate wie `chemie:formel` holen sie aus der geprüften Tabelle.

## 1. Bildzonen „Periodensystem“ (fertig)

`content/chemie/bildzonen/periodensystem.txt` fragt „Wo steht Natrium?“ und „Welches Element ist markiert?“. **Nicht noch einmal anlegen.** Eine Notiz ist immer eine ganze Tafel, deshalb gibt es drei guids und keine je Element.

| Tafel | guid | Nummern der Felder |
|---|---|---|
| `psekurz` (Hauptgruppen, Perioden 1–4) | `bub:chemie:zonen-psekurz` | 1 H, 2 He, 3 Li, 4 Be, 5 B, 6 C, 7 N, 8 O, 9 F, 10 Ne, 11 Na, 12 Mg, 13 Al, 14 Si, 15 P, 16 S, 17 Cl, 18 Ar, 19 K, 20 Ca, 21 Ga, 22 Ge, 23 As, 24 Se, 25 Br, 26 Kr |
| `psemetalle` (Nebengruppen) | `bub:chemie:zonen-psemetalle` | 1 Ti, 2 Cr, 3 Mn, 4 Fe, 5 Co, 6 Ni, 7 Cu, 8 Zn, 9 Ag, 10 W, 11 Pt, 12 Au, 13 Hg |
| `psegruppen` (Elementgruppen) | `bub:chemie:zonen-psegruppen` | 1 Alkalimetalle, 2 Erdalkalimetalle, 3 Übergangsmetalle (Nebengruppen), 4 Borgruppe, 5 Kohlenstoffgruppe, 6 Stickstoffgruppe, 7 Chalkogene (Sauerstoffgruppe), 8 Halogene, 9 Edelgase |

Für eigene Fragen zeigt `figur-psekurz-11.svg` das markierte Feld von Natrium **ohne Schrift**, `figur-psekurz-0.svg` alle Nummern, `figur-psekurz.svg` die leere Tafel.

## 2. Bilder

In **festen Fragen** steht im Feld „Bild“ `<img src="figur-….svg">`, die Werte mit Bindestrich, Dezimalkomma als `p` (5,5 → `5p5`), Minus als `m` (−1 → `m1`). In einer Tabulator-Datei gehört das Feld in Anführungszeichen und die inneren werden verdoppelt: `"<img src=""figur-lewis-H2O.svg"">"`. In **Aufgabenvorlagen** steht im Feld „Bild“ der Aufruf `lewis(H2O)` oder mit Variable `schalenmodell(z)`. Wörter dürfen statt Nummern stehen, Umlaute im Dateinamen als ae, oe, ue.

| Aufruf in Vorlagen | Dateiname in Fragen | Zeigt |
|---|---|---|
| `pse(Na; Cl)` | `figur-pse-Na-Cl.svg` | ganzes Periodensystem mit Symbolen, Elemente hervorgehoben (0 bis 32) |
| `pseluecke(Mg)` | `figur-pseluecke-Mg.svg` | dasselbe, das Feld zeigt „?“ |
| `hauptgruppen(F; Cl; Br; I)` | `figur-hauptgruppen-F-Cl-Br-I.svg` | Kurzform Hauptgruppen, Perioden 1–6, mit Atommassen |
| `elementkachel(Na; 1)` | `figur-elementkachel-Na-1.svg` | ein Feld groß; zweiter Wert: 0 alles, 1 ohne Name, 2 ohne Symbol und Name, 3 ohne Ordnungszahl, 4 ohne Atommasse |
| `schalenmodell(Na)`, `schalenmodell(Na; 1; 2)` | `figur-schalenmodell-Na.svg`, `figur-schalenmodell-Cl-m1.svg` | Schalen bis Ordnungszahl 20; zweiter Wert Ladung (−3 bis 3), dritter Wert Kern: 0 „?“, 1 „11+“ (Vorgabe), 2 Symbol |
| `lewisatom(Cl)`, `lewisatom(Cl; -1)` | `figur-lewisatom-Cl.svg`, `figur-lewisatom-Cl-m1.svg` | Symbol mit Außenelektronen (Punkt = 1, Strich = Paar), nur Hauptgruppen |
| `lewis(H2O)` | `figur-lewis-H2O.svg` | Lewis-Formel mit freien Elektronenpaaren |
| `strukturformel(Ethanol)`, `strukturformel(H2O; 2)` | `figur-strukturformel-Ethanol.svg`, `figur-strukturformel-H2O-2.svg` | nur Bindungen; zweiter Wert 1 mit Elektronenpaaren, 2 mit Partialladungen δ+/δ− |
| `teilchenmodell(fest)` | `figur-teilchenmodell-fest.svg` | `fest`, `fluessig`, `gasfoermig` |
| `gemisch(loesung)` | `figur-gemisch-loesung.svg` | `loesung`, `legierung`, `suspension`, `emulsion`, `rauch`, `nebel` |
| `ionengitter()`, `elektronengas()` | `figur-ionengitter.svg`, `figur-elektronengas.svg` | Salzkristall, Metallbindung |
| `energiediagramm(exo)`, `energiediagramm(endo; 1; 1)` | `figur-energiediagramm-exo.svg`, `figur-energiediagramm-endo-1-1.svg` | `exo` oder `endo`; zweiter Wert 0 ohne Aktivierungsenergie, dritter Wert 1 mit Katalysatorkurve |
| `phskala(5.5)`, `phskala()` | `figur-phskala-5p5.svg`, `figur-phskala.svg` | pH-Skala 0–14 mit Pfeil bzw. ohne |
| `branddreieck()`, `branddreieck(2)` | `figur-branddreieck.svg`, `figur-branddreieck-2.svg` | Verbrennungsdreieck; 1 Brennstoff, 2 Sauerstoff, 3 Zündtemperatur als „?“ |
| `ghs(2)` | `figur-ghs-2.svg` | Gefahrenpiktogramm: 1 Explodierende Bombe, 2 Flamme, 3 Flamme über einem Kreis, 4 Gasflasche, 5 Ätzwirkung, 6 Totenkopf mit gekreuzten Knochen, 7 Ausrufezeichen, 8 Gesundheitsgefahr, 9 Umwelt |
| `laborgeraet(trichter)` | `figur-laborgeraet-trichter.svg` | siehe unten |

**Laborgeräte:** `becherglas` (Becherglas), `erlenmeyerkolben` (Erlenmeyerkolben), `reagenzglas` (Reagenzglas), `messzylinder` (Messzylinder), `gasbrenner` (Gasbrenner (Bunsenbrenner)), `trichter` (Trichter), `pipette` (Pipette (Tropfpipette)), `rundkolben` (Rundkolben), `spatel` (Spatel), `tiegelzange` (Tiegelzange), `schutzbrille` (Schutzbrille), `dreifuss` (Dreifuß mit Drahtnetz), `stativ` (Stativ mit Klemme), `abdampfschale` (Abdampfschale (Porzellanschale)), `moerser` (Mörser mit Pistill), `holzklammer` (Reagenzglasklammer (Holzklammer)), `buerette` (Bürette), `waage` (Laborwaage), `uhrglas` (Uhrglas), `scheidetrichter` (Scheidetrichter).

**Moleküle für `lewis` und `strukturformel`:** `H2` (Wasserstoff), `O2` (Sauerstoff), `N2` (Stickstoff), `F2` (Fluor), `Cl2` (Chlor), `Br2` (Brom), `I2` (Iod), `HF` (Fluorwasserstoff), `HCl` (Chlorwasserstoff), `HBr` (Bromwasserstoff), `H2O` (Wasser), `H2S` (Schwefelwasserstoff), `H2O2` (Wasserstoffperoxid), `CO2` (Kohlenstoffdioxid), `NH3` (Ammoniak), `CH4` (Methan), `CCl4` (Tetrachlormethan), `C2H6` (Ethan), `C3H8` (Propan), `C4H10` (Butan), `C5H12` (Pentan), `C6H14` (Hexan), `C7H16` (Heptan), `C2H4` (Ethen), `C2H2` (Ethin), `CH3OH` (Methanol), `C2H5OH` (Ethanol), `C3H7OH` (Propanol), `CH3COOH` (Ethansäure), Oxonium (Aufruf `lewis(Oxonium)`), Hydroxid (Aufruf `lewis(Hydroxid)`), Ammonium (Aufruf `lewis(Ammonium)`).

**Vorsicht, das Bild darf nicht verraten, was gefragt ist:** `pse` und `hauptgruppen` zeigen Symbole und nennen hervorgehobene Elemente in der Beschreibung für Bildschirmleser. Für „Welches Element ist markiert?“ nimm `pseluecke` oder `psekurz`. Die Beschreibungen der Laborgeräte, Schalenmodelle und Piktogramme nennen nur, was man sieht.

### Beispiele für das Feld „Bild“ einer Quizfrage

1. „Wie heißt dieses Laborgerät?“ → Erlenmeyerkolben: `"<img src=""figur-laborgeraet-erlenmeyerkolben.svg"">"`
2. „Welches Atom ist dargestellt?“ → Natrium: `"<img src=""figur-schalenmodell-Na.svg"">"`
3. „In welchem Zustand sind die Teilchen?“ → gasförmig: `"<img src=""figur-teilchenmodell-gasfoermig.svg"">"`
4. „Welches Element fehlt?“ → Magnesium: `"<img src=""figur-pseluecke-Mg.svg"">"`
5. „Ist die Reaktion exotherm oder endotherm?“ → exotherm: `"<img src=""figur-energiediagramm-exo.svg"">"`

## 3. Aufgabenvorlagen

### Variablen (Feld „Variablen“, eine je Zeile, in der Datei mit `<br>`)

- `s: stoff(H2O|CO2|Natriumchlorid)` – ein Stoff aus Tabelle 6.2 über Formel oder Name; oder eine Gruppe: `element`, `molekuel`, `salz`, `oxid`, `saeure`, `base`, `organisch`, `alkan`, `ion`.
- `z: element(Na|Cl)`, `z: element(1-20)`, `z: element(hauptgruppen)`, `z: element(halogene)` (auch `alkalimetalle`, `erdalkalimetalle`, `edelgase` …). Der Wert ist die Ordnungszahl.
- `g: gleichung(leicht)` – Reaktionsgleichung aus Tabelle 6.3 nach Stufe (`leicht`, `mittel`, `schwer`), Thema (`oxidation`, `verbrennung`, `salzbildung`, `redox`, `wasser`, `neutralisation`, `zerlegung`, `ionen`, `kreislauf`) oder Kennung. Mehrere mit `|`. Wörter, die Thema und Kennung zugleich sind (`wasser`), gelten als Thema.

### Schreibweise in Aufgabe und Lösung

In der Vorlage `{s:chemie:formel}`, im Feld „Format“ ohne Klammern `chemie:formel`.

| Format | zu | Ausgabe |
|---|---|---|
| `chemie:formel` | `stoff` | H₂O |
| `chemie:stoff` | `stoff` | Wasser |
| `chemie:symbol` | `element` | Na |
| `chemie:element` | `element` | Natrium |
| `chemie:luecke` | `gleichung` | □ H₂ + □ O₂ → □ H₂O |
| `chemie:gleichung` | `gleichung` | 2 H₂ + O₂ → 2 H₂O |
| `chemie:worte` | `gleichung` | Wasserstoff + Sauerstoff → Wasser |

Für diese Formate entstehen die **Falschantworten von selbst** (andere Indizes, vergessene oder nicht gekürzte Koeffizienten, ähnliche Stoffe und Elemente); das Feld „Fehler“ bleibt leer. Weil „nicht gekürzt“ als falsch gilt, gehört „mit den kleinsten ganzen Zahlen“ in die Aufgabe.

Zahlen mit Komma im Text immer als `{n:dezimal}` schreiben, sonst erscheint ½ statt 0,5.

### Funktionen in Ausdrücken

| Funktion | Ergebnis |
|---|---|
| `molmasse(s)` | molare Masse in g/mol aus den Atommassen der Tabelle 6.1 (H₂O: 18; NaCl: 58,5) |
| `atome(s)`, `atomzahl(s; 8)` | alle Atome einer Formeleinheit; Atome eines Elements (Ordnungszahl oder Variable) |
| `ladung(s)` | Ladung eines Ions |
| `atommasse(z)`, `neutronen(z)` | Atommasse; gerundete Atommasse minus Ordnungszahl (bei Cl, Cu, Br besser die Massenzahl angeben) |
| `periode(z)`, `hauptgruppe(z)`, `aussenelektronen(z)` | Lage und Außenelektronen (nur Hauptgruppen) |
| `en(z)` | Elektronegativität nach Pauling |
| `koeffizient(g; 1)` | Koeffizient des ersten, zweiten … Stoffs von links |

**Fehlerkennungen** für das Feld „Fehler“ (`kennung = Ausdruck`): `molmasse-index-vergessen` (Bei der molaren Masse den Index nicht beachtet), `n-kehrwert` (Masse und molare Masse vertauscht (n = M/m)), `n-mal-statt-geteilt` (Multipliziert statt dividiert (n = m · M)), `m-geteilt-statt-mal` (Dividiert statt multipliziert (m = n/M)), `ml-nicht-umgerechnet` (Milliliter nicht in Liter umgerechnet), `c-kehrwert` (Volumen durch Stoffmenge geteilt (c = V/n)), `ordnungszahl-massenzahl` (Ordnungszahl und Massenzahl verwechselt), `gruppe-periode-vertauscht` (Gruppe und Periode verwechselt), `ladung-vorzeichen` (Vorzeichen der Ladung vertauscht).

### Werkzeug `gleichung(g)`

Im Feld „Werkzeug“: Beim Tippen erscheinen vor jedem Stoff Knöpfe für mehr und weniger, dazu „Atome zählen“ (entfällt, wenn die Lehrkraft Hinweise sperrt). Bedienbar mit Maus, Finger, Tastatur und Steuerkreuz. Nur mit `g: gleichung(…)`, Lösung `g` und Format `chemie:gleichung`. In Auswahlrunden wählt man zwischen fertigen Gleichungen.

### Vollständige Beispieldatei

Zum Kopieren; guid, Stapel, Thema und Schlagwörter anpassen. Die Spalten „Beispiel“, „Beispiel-Lösung“ und „Beispiel-Bild“ füllt `MATHE_SCHREIBEN=1 MATHE_PFAD=chemie/ corepack pnpm exec vitest run tests/mathe-inhalte.test.ts`.

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Aufgabenvorlage
#deck:Brett & Blatt::Chemie 9
#columns:guid	Stapel	Vorlage	Variablen	Lösung	Format	Bedingungen	Fehler	Erklärung	Stufe	Thema	Beispiel	Beispiel-Lösung	Bild	Beispiel-Bild	Werkzeug	Tags
#guid column:1
#deck column:2
#tags column:17
#bub paket:{"id":"chemie-beispiel","name":"Chemie Klasse 9 – Beispiel","license":"CC-BY-SA-4.0"}
bub:chemie:beispiel-ausgleichen	Brett & Blatt::Chemie 9::Beispiel	Gleiche mit den kleinsten ganzen Zahlen aus: {g:chemie:luecke}	g: gleichung(leicht)	g	chemie:gleichung			Links und rechts müssen von jeder Atomsorte gleich viele Atome stehen. Die Indizes in den Formeln bleiben, wie sie sind.	3	Beispiel	Gleiche mit den kleinsten ganzen Zahlen aus: □ H₂O₂ → □ H₂O + □ O₂	2 H₂O₂ → 2 H₂O + O₂			gleichung(g)	fach::chemie klasse::9 niveau::m niveau::e
bub:chemie:beispiel-formel-salz	Brett & Blatt::Chemie 9::Beispiel	Wie lautet die Formel von {s:chemie:stoff}?	s: stoff(NaCl|MgCl2|CaCl2|AlCl3|K2O|Al2O3)	s	chemie:formel			Die Ladungen der Ionen heben sich auf.	3	Beispiel	Wie lautet die Formel von Kaliumoxid?	K₂O				fach::chemie klasse::9 niveau::m niveau::e
bub:chemie:beispiel-molare-masse	Brett & Blatt::Chemie 9::Beispiel	Berechne die molare Masse von {s:chemie:stoff} ({s:chemie:formel}).	s: stoff(H2O|CO2|CH4|NH3|NaCl)	molmasse(s)	groesse:g/mol~1%			Atommassen aus dem Periodensystem mit den Indizes malnehmen und zusammenzählen.	3	Beispiel	Berechne die molare Masse von Wasser (H₂O).	18 g/mol				fach::chemie klasse::9 niveau::m niveau::e
bub:chemie:beispiel-stoffmenge	Brett & Blatt::Chemie 9::Beispiel	Welche Stoffmenge sind {m:dezimal} g {s:chemie:stoff}? Die molare Masse beträgt {M:dezimal} g/mol.	s: stoff(H2O|CO2|CH4|NaCl)<br>n: 0,5..4 schritt 0,5<br>M = molmasse(s)<br>m = n * M	n	groesse:mol~2%		n-kehrwert = M / m<br>n-mal-statt-geteilt = m * M	n = m : M	3	Beispiel	Welche Stoffmenge sind 8 g Methan? Die molare Masse beträgt 16 g/mol.	0,5 mol				fach::chemie klasse::9 niveau::m niveau::e
bub:chemie:beispiel-konzentration	Brett & Blatt::Chemie 9::Beispiel	{n:dezimal} mol {s:chemie:stoff} werden zu {V} ml Lösung aufgefüllt. Wie groß ist die Konzentration?	s: stoff(NaCl|NaOH|HCl)<br>n: 0,1 | 0,2 | 0,5 | 1<br>V: 100 | 200 | 250 | 500	n / (V / 1000)	groesse:mol/l~2%		ml-nicht-umgerechnet = n / V<br>c-kehrwert = V / 1000 / n	c = n : V, das Volumen in Litern.	4	Beispiel	0,5 mol Natriumchlorid werden zu 100 ml Lösung aufgefüllt. Wie groß ist die Konzentration?	5 mol/l				fach::chemie klasse::9 niveau::m niveau::e
bub:chemie:beispiel-aussenelektronen	Brett & Blatt::Chemie 9::Beispiel	Wie viele Außenelektronen hat das Atom?	z: element(3-18)	aussenelektronen(z)			gruppe-periode-vertauscht = periode(z)	Außenelektronen sind die Elektronen auf der äußersten Schale.	2	Beispiel	Wie viele Außenelektronen hat das Atom?	5	schalenmodell(z; 0; 0)	"<img src=""figur-schalenmodell-7-0-0.svg"">"		fach::chemie klasse::9 niveau::m niveau::e
```

## 4. Getippte Formeln: Schlagwort `tippen::formel`

Formeln in Paaren, Begriffen und Quizfragen bekommen das Schlagwort `tippen::formel`. Dann gilt beim Tippen:

- `H2O`, `H₂O`, `H_2O` und `H 2 O` sind gleich; `Ca2+` = `Ca²⁺`, `SO42-` = `SO₄²⁻`.
- Groß- und Kleinschreibung zählt: `Co` ist nicht `CO`, `h2o` ist falsch.
- Gleichungen: `2 H2 + O2 -> 2 H2O`; die Reihenfolge auf einer Seite ist frei, die Koeffizienten müssen die kleinsten sein. `2; 1; 2` geht auch.
- Mehrere Lösungen trennt ` / ` (mit Leerzeichen). Ist die Lösung keine Formel, gilt `tippen::genau`.

Lösungen immer mit echten Tiefzahlen schreiben (`H₂SO₄`). Vorlagen mit `chemie:formel`, `chemie:symbol` oder `chemie:gleichung` brauchen das Schlagwort nicht. Bei Paaren aus Name und Formel gilt die Regel für beide Richtungen, der Name muss dann genau stimmen.

```text
Wie lautet die Formel von Schwefelsäure?	H₂SO₄	…	fach::chemie klasse::9 niveau::m niveau::e tippen::formel
```

## 5. Grenzen

- Es gibt keine Bilder von Versuchsaufbauten (Filtration, Destillation, Elektrolyse, Titration), keine Tafeln für Gasbrenner oder Rutherford-Versuch, keine räumlichen Molekülbilder und keine Hydrathülle.
- Schalenmodell nur bis Calcium (2-8-8-2).
- Atommassen sind auf eine Nachkommastelle gerundet; in Klammern steht bei radioaktiven Elementen die Massenzahl des langlebigsten Isotops. Aufgaben zur molaren Masse mit Toleranz (`~1%`) schreiben.
- Neue Stoffe und Gleichungen kommen nur ans Ende von `substances.ts` und `equations.ts` (die Nummern stehen in Bildnamen).
- Alle Zeichnungen sind Schemata und vor dem Einsatz fachlich zu prüfen.

## 6. Tabellen

### 6.1 Elemente

Gruppe: römisch = Hauptgruppe, „Nb“ = Nebengruppe, „Ln“/„Ac“ = Lanthanoide und Actinoide. EN = Elektronegativität nach Pauling.

| Symbol | Name | Z | Masse | Periode | Gruppe | Art | 25 °C | EN |
|---|---|---|---|---|---|---|---|---|
| H | Wasserstoff | 1 | 1,0 | 1 | I | nichtmetall | gasförmig | 2,2 |
| He | Helium | 2 | 4,0 | 1 | VIII | nichtmetall | gasförmig | – |
| Li | Lithium | 3 | 6,9 | 2 | I | metall | fest | 0,98 |
| Be | Beryllium | 4 | 9,0 | 2 | II | metall | fest | 1,57 |
| B | Bor | 5 | 10,8 | 2 | III | halbmetall | fest | 2,04 |
| C | Kohlenstoff | 6 | 12,0 | 2 | IV | nichtmetall | fest | 2,55 |
| N | Stickstoff | 7 | 14,0 | 2 | V | nichtmetall | gasförmig | 3,04 |
| O | Sauerstoff | 8 | 16,0 | 2 | VI | nichtmetall | gasförmig | 3,44 |
| F | Fluor | 9 | 19,0 | 2 | VII | nichtmetall | gasförmig | 3,98 |
| Ne | Neon | 10 | 20,2 | 2 | VIII | nichtmetall | gasförmig | – |
| Na | Natrium | 11 | 23,0 | 3 | I | metall | fest | 0,93 |
| Mg | Magnesium | 12 | 24,3 | 3 | II | metall | fest | 1,31 |
| Al | Aluminium | 13 | 27,0 | 3 | III | metall | fest | 1,61 |
| Si | Silicium | 14 | 28,1 | 3 | IV | halbmetall | fest | 1,9 |
| P | Phosphor | 15 | 31,0 | 3 | V | nichtmetall | fest | 2,19 |
| S | Schwefel | 16 | 32,1 | 3 | VI | nichtmetall | fest | 2,58 |
| Cl | Chlor | 17 | 35,5 | 3 | VII | nichtmetall | gasförmig | 3,16 |
| Ar | Argon | 18 | 39,9 | 3 | VIII | nichtmetall | gasförmig | – |
| K | Kalium | 19 | 39,1 | 4 | I | metall | fest | 0,82 |
| Ca | Calcium | 20 | 40,1 | 4 | II | metall | fest | 1 |
| Sc | Scandium | 21 | 45,0 | 4 | Nb | metall | fest | 1,36 |
| Ti | Titan | 22 | 47,9 | 4 | Nb | metall | fest | 1,54 |
| V | Vanadium | 23 | 50,9 | 4 | Nb | metall | fest | 1,63 |
| Cr | Chrom | 24 | 52,0 | 4 | Nb | metall | fest | 1,66 |
| Mn | Mangan | 25 | 54,9 | 4 | Nb | metall | fest | 1,55 |
| Fe | Eisen | 26 | 55,8 | 4 | Nb | metall | fest | 1,83 |
| Co | Cobalt | 27 | 58,9 | 4 | Nb | metall | fest | 1,88 |
| Ni | Nickel | 28 | 58,7 | 4 | Nb | metall | fest | 1,91 |
| Cu | Kupfer | 29 | 63,5 | 4 | Nb | metall | fest | 1,9 |
| Zn | Zink | 30 | 65,4 | 4 | Nb | metall | fest | 1,65 |
| Ga | Gallium | 31 | 69,7 | 4 | III | metall | fest | 1,81 |
| Ge | Germanium | 32 | 72,6 | 4 | IV | halbmetall | fest | 2,01 |
| As | Arsen | 33 | 74,9 | 4 | V | halbmetall | fest | 2,18 |
| Se | Selen | 34 | 79,0 | 4 | VI | nichtmetall | fest | 2,55 |
| Br | Brom | 35 | 79,9 | 4 | VII | nichtmetall | flüssig | 2,96 |
| Kr | Krypton | 36 | 83,8 | 4 | VIII | nichtmetall | gasförmig | 3 |
| Rb | Rubidium | 37 | 85,5 | 5 | I | metall | fest | 0,82 |
| Sr | Strontium | 38 | 87,6 | 5 | II | metall | fest | 0,95 |
| Y | Yttrium | 39 | 88,9 | 5 | Nb | metall | fest | 1,22 |
| Zr | Zirconium | 40 | 91,2 | 5 | Nb | metall | fest | 1,33 |
| Nb | Niob | 41 | 92,9 | 5 | Nb | metall | fest | 1,6 |
| Mo | Molybdän | 42 | 96,0 | 5 | Nb | metall | fest | 2,16 |
| Tc | Technetium | 43 | [98] | 5 | Nb | metall | fest | 1,9 |
| Ru | Ruthenium | 44 | 101,1 | 5 | Nb | metall | fest | 2,2 |
| Rh | Rhodium | 45 | 102,9 | 5 | Nb | metall | fest | 2,28 |
| Pd | Palladium | 46 | 106,4 | 5 | Nb | metall | fest | 2,2 |
| Ag | Silber | 47 | 107,9 | 5 | Nb | metall | fest | 1,93 |
| Cd | Cadmium | 48 | 112,4 | 5 | Nb | metall | fest | 1,69 |
| In | Indium | 49 | 114,8 | 5 | III | metall | fest | 1,78 |
| Sn | Zinn | 50 | 118,7 | 5 | IV | metall | fest | 1,96 |
| Sb | Antimon | 51 | 121,8 | 5 | V | halbmetall | fest | 2,05 |
| Te | Tellur | 52 | 127,6 | 5 | VI | halbmetall | fest | 2,1 |
| I | Iod | 53 | 126,9 | 5 | VII | nichtmetall | fest | 2,66 |
| Xe | Xenon | 54 | 131,3 | 5 | VIII | nichtmetall | gasförmig | 2,6 |
| Cs | Caesium | 55 | 132,9 | 6 | I | metall | fest | 0,79 |
| Ba | Barium | 56 | 137,3 | 6 | II | metall | fest | 0,89 |
| La | Lanthan | 57 | 138,9 | 6 | Nb | metall | fest | 1,1 |
| Ce | Cer | 58 | 140,1 | 6 | Ln | metall | fest | – |
| Pr | Praseodym | 59 | 140,9 | 6 | Ln | metall | fest | – |
| Nd | Neodym | 60 | 144,2 | 6 | Ln | metall | fest | – |
| Pm | Promethium | 61 | [145] | 6 | Ln | metall | fest | – |
| Sm | Samarium | 62 | 150,4 | 6 | Ln | metall | fest | – |
| Eu | Europium | 63 | 152,0 | 6 | Ln | metall | fest | – |
| Gd | Gadolinium | 64 | 157,2 | 6 | Ln | metall | fest | – |
| Tb | Terbium | 65 | 158,9 | 6 | Ln | metall | fest | – |
| Dy | Dysprosium | 66 | 162,5 | 6 | Ln | metall | fest | – |
| Ho | Holmium | 67 | 164,9 | 6 | Ln | metall | fest | – |
| Er | Erbium | 68 | 167,3 | 6 | Ln | metall | fest | – |
| Tm | Thulium | 69 | 168,9 | 6 | Ln | metall | fest | – |
| Yb | Ytterbium | 70 | 173,0 | 6 | Ln | metall | fest | – |
| Lu | Lutetium | 71 | 175,0 | 6 | Ln | metall | fest | – |
| Hf | Hafnium | 72 | 178,5 | 6 | Nb | metall | fest | 1,3 |
| Ta | Tantal | 73 | 180,9 | 6 | Nb | metall | fest | 1,5 |
| W | Wolfram | 74 | 183,8 | 6 | Nb | metall | fest | 2,36 |
| Re | Rhenium | 75 | 186,2 | 6 | Nb | metall | fest | 1,9 |
| Os | Osmium | 76 | 190,2 | 6 | Nb | metall | fest | 2,2 |
| Ir | Iridium | 77 | 192,2 | 6 | Nb | metall | fest | 2,2 |
| Pt | Platin | 78 | 195,1 | 6 | Nb | metall | fest | 2,28 |
| Au | Gold | 79 | 197,0 | 6 | Nb | metall | fest | 2,54 |
| Hg | Quecksilber | 80 | 200,6 | 6 | Nb | metall | flüssig | 2 |
| Tl | Thallium | 81 | 204,4 | 6 | III | metall | fest | 1,62 |
| Pb | Blei | 82 | 207,2 | 6 | IV | metall | fest | 2,33 |
| Bi | Bismut | 83 | 209,0 | 6 | V | metall | fest | 2,02 |
| Po | Polonium | 84 | [209] | 6 | VI | metall | fest | – |
| At | Astat | 85 | [210] | 6 | VII | halbmetall | fest | – |
| Rn | Radon | 86 | [222] | 6 | VIII | nichtmetall | gasförmig | – |
| Fr | Francium | 87 | [223] | 7 | I | metall | fest | – |
| Ra | Radium | 88 | [226] | 7 | II | metall | fest | 0,9 |
| Ac | Actinium | 89 | [227] | 7 | Nb | metall | fest | – |
| Th | Thorium | 90 | 232,0 | 7 | Ac | metall | fest | – |
| Pa | Protactinium | 91 | 231,0 | 7 | Ac | metall | fest | – |
| U | Uran | 92 | 238,0 | 7 | Ac | metall | fest | 1,38 |
| Np | Neptunium | 93 | [237] | 7 | Ac | metall | fest | – |
| Pu | Plutonium | 94 | [244] | 7 | Ac | metall | fest | – |
| Am | Americium | 95 | [243] | 7 | Ac | metall | fest | – |
| Cm | Curium | 96 | [247] | 7 | Ac | metall | fest | – |
| Bk | Berkelium | 97 | [247] | 7 | Ac | metall | fest | – |
| Cf | Californium | 98 | [251] | 7 | Ac | metall | fest | – |
| Es | Einsteinium | 99 | [252] | 7 | Ac | metall | fest | – |
| Fm | Fermium | 100 | [257] | 7 | Ac | metall | fest | – |
| Md | Mendelevium | 101 | [258] | 7 | Ac | metall | fest | – |
| No | Nobelium | 102 | [259] | 7 | Ac | metall | fest | – |
| Lr | Lawrencium | 103 | [266] | 7 | Ac | metall | fest | – |
| Rf | Rutherfordium | 104 | [267] | 7 | Nb | metall | – | – |
| Db | Dubnium | 105 | [268] | 7 | Nb | metall | – | – |
| Sg | Seaborgium | 106 | [269] | 7 | Nb | metall | – | – |
| Bh | Bohrium | 107 | [270] | 7 | Nb | metall | – | – |
| Hs | Hassium | 108 | [271] | 7 | Nb | metall | – | – |
| Mt | Meitnerium | 109 | [278] | 7 | Nb | – | – | – |
| Ds | Darmstadtium | 110 | [281] | 7 | Nb | – | – | – |
| Rg | Roentgenium | 111 | [282] | 7 | Nb | – | – | – |
| Cn | Copernicium | 112 | [285] | 7 | Nb | – | – | – |
| Nh | Nihonium | 113 | [286] | 7 | III | – | – | – |
| Fl | Flerovium | 114 | [289] | 7 | IV | – | – | – |
| Mc | Moscovium | 115 | [290] | 7 | V | – | – | – |
| Lv | Livermorium | 116 | [293] | 7 | VI | – | – | – |
| Ts | Tenness | 117 | [294] | 7 | VII | – | – | – |
| Og | Oganesson | 118 | [294] | 7 | VIII | – | – | – |

### 6.2 Stoffe (`stoff(…)`)

| Formel | Aufruf | Name | M in g/mol | Gruppen |
|---|---|---|---|---|
| H₂ | `H2` | Wasserstoff | 2 | element, molekuel |
| O₂ | `O2` | Sauerstoff | 32 | element, molekuel |
| N₂ | `N2` | Stickstoff | 28 | element, molekuel |
| Cl₂ | `Cl2` | Chlor | 71 | element, molekuel |
| H₂O | `H2O` | Wasser | 18 | molekuel, oxid |
| CO₂ | `CO2` | Kohlenstoffdioxid | 44 | molekuel, oxid |
| NH₃ | `NH3` | Ammoniak | 17 | molekuel, base |
| CH₄ | `CH4` | Methan | 16 | molekuel, organisch, alkan |
| HCl | `HCl` | Chlorwasserstoff | 36,5 | molekuel, saeure |
| C₂H₆ | `C2H6` | Ethan | 30 | molekuel, organisch, alkan |
| C₂H₄ | `C2H4` | Ethen | 28 | molekuel, organisch |
| C₂H₅OH | `C2H5OH` | Ethanol | 46 | molekuel, organisch |
| C₃H₈ | `C3H8` | Propan | 44 | molekuel, organisch, alkan |
| C₄H₁₀ | `C4H10` | Butan | 58 | molekuel, organisch, alkan |
| C₅H₁₂ | `C5H12` | Pentan | 72 | molekuel, organisch, alkan |
| C₆H₁₄ | `C6H14` | Hexan | 86 | molekuel, organisch, alkan |
| C₇H₁₆ | `C7H16` | Heptan | 100 | molekuel, organisch, alkan |
| CH₃COOH | `CH3COOH` | Ethansäure | 60 | molekuel, organisch, saeure |
| CH₃OH | `CH3OH` | Methanol | 32 | molekuel, organisch |
| C₂H₂ | `C2H2` | Ethin | 26 | molekuel, organisch |
| CCl₄ | `CCl4` | Tetrachlormethan | 154 | molekuel, organisch |
| F₂ | `F2` | Fluor | 38 | element, molekuel |
| Br₂ | `Br2` | Brom | 159,8 | element, molekuel |
| I₂ | `I2` | Iod | 253,8 | element, molekuel |
| HF | `HF` | Fluorwasserstoff | 20 | molekuel, saeure |
| HBr | `HBr` | Bromwasserstoff | 80,9 | molekuel, saeure |
| H₂S | `H2S` | Schwefelwasserstoff | 34,1 | molekuel |
| H₂O₂ | `H2O2` | Wasserstoffperoxid | 34 | molekuel |
| H₃O⁺ | `H3O+` | Oxonium-Ion | 19 | ion |
| OH⁻ | `OH-` | Hydroxid-Ion | 17 | ion |
| NH₄⁺ | `NH4+` | Ammonium-Ion | 18 | ion |
| CO | `CO` | Kohlenstoffmonooxid | 28 | molekuel, oxid |
| SO₂ | `SO2` | Schwefeldioxid | 64,1 | molekuel, oxid |
| SO₃ | `SO3` | Schwefeltrioxid | 80,1 | molekuel, oxid |
| NO | `NO` | Stickstoffmonooxid | 30 | molekuel, oxid |
| NO₂ | `NO2` | Stickstoffdioxid | 46 | molekuel, oxid |
| O₃ | `O3` | Ozon | 48 | molekuel |
| P₄O₁₀ | `P4O10` | Phosphorpentaoxid | 284 | molekuel, oxid |
| H₂SO₄ | `H2SO4` | Schwefelsäure | 98,1 | molekuel, saeure |
| HNO₃ | `HNO3` | Salpetersäure | 63 | molekuel, saeure |
| H₂CO₃ | `H2CO3` | Kohlensäure | 62 | molekuel, saeure |
| H₃PO₄ | `H3PO4` | Phosphorsäure | 98 | molekuel, saeure |
| C₆H₁₂O₆ | `C6H12O6` | Glucose | 180 | molekuel, organisch |
| C₃H₇OH | `C3H7OH` | Propanol | 60 | molekuel, organisch |
| NaCl | `NaCl` | Natriumchlorid | 58,5 | salz |
| KCl | `KCl` | Kaliumchlorid | 74,6 | salz |
| NaBr | `NaBr` | Natriumbromid | 102,9 | salz |
| KI | `KI` | Kaliumiodid | 166 | salz |
| LiF | `LiF` | Lithiumfluorid | 25,9 | salz |
| MgCl₂ | `MgCl2` | Magnesiumchlorid | 95,3 | salz |
| CaCl₂ | `CaCl2` | Calciumchlorid | 111,1 | salz |
| AlCl₃ | `AlCl3` | Aluminiumchlorid | 133,5 | salz |
| AgCl | `AgCl` | Silberchlorid | 143,4 | salz |
| AgBr | `AgBr` | Silberbromid | 187,8 | salz |
| CaF₂ | `CaF2` | Calciumfluorid | 78,1 | salz |
| MgO | `MgO` | Magnesiumoxid | 40,3 | salz, oxid |
| CaO | `CaO` | Calciumoxid | 56,1 | salz, oxid |
| Na₂O | `Na2O` | Natriumoxid | 62 | salz, oxid |
| Li₂O | `Li2O` | Lithiumoxid | 29,8 | salz, oxid |
| Al₂O₃ | `Al2O3` | Aluminiumoxid | 102 | salz, oxid |
| CuO | `CuO` | Kupfer(II)-oxid | 79,5 | salz, oxid |
| Cu₂O | `Cu2O` | Kupfer(I)-oxid | 143 | salz, oxid |
| Fe₂O₃ | `Fe2O3` | Eisen(III)-oxid | 159,6 | salz, oxid |
| FeO | `FeO` | Eisen(II)-oxid | 71,8 | salz, oxid |
| ZnO | `ZnO` | Zinkoxid | 81,4 | salz, oxid |
| Na₂S | `Na2S` | Natriumsulfid | 78,1 | salz |
| FeS | `FeS` | Eisen(II)-sulfid | 87,9 | salz |
| CuS | `CuS` | Kupfer(II)-sulfid | 95,6 | salz |
| NaOH | `NaOH` | Natriumhydroxid | 40 | salz, base |
| KOH | `KOH` | Kaliumhydroxid | 56,1 | salz, base |
| Ca(OH)₂ | `Ca(OH)2` | Calciumhydroxid | 74,1 | salz, base |
| Mg(OH)₂ | `Mg(OH)2` | Magnesiumhydroxid | 58,3 | salz, base |
| CaCO₃ | `CaCO3` | Calciumcarbonat | 100,1 | salz |
| Na₂CO₃ | `Na2CO3` | Natriumcarbonat | 106 | salz |
| NaHCO₃ | `NaHCO3` | Natriumhydrogencarbonat | 84 | salz |
| CuSO₄ | `CuSO4` | Kupfer(II)-sulfat | 159,6 | salz |
| CaSO₄ | `CaSO4` | Calciumsulfat | 136,2 | salz |
| Na₂SO₄ | `Na2SO4` | Natriumsulfat | 142,1 | salz |
| AgNO₃ | `AgNO3` | Silbernitrat | 169,9 | salz |
| NH₄Cl | `NH4Cl` | Ammoniumchlorid | 53,5 | salz |
| (NH₄)₂SO₄ | `(NH4)2SO4` | Ammoniumsulfat | 132,1 | salz |
| Na⁺ | `Na+` | Natrium-Ion | 23 | ion |
| K⁺ | `K+` | Kalium-Ion | 39,1 | ion |
| Mg²⁺ | `Mg2+` | Magnesium-Ion | 24,3 | ion |
| Ca²⁺ | `Ca2+` | Calcium-Ion | 40,1 | ion |
| Al³⁺ | `Al3+` | Aluminium-Ion | 27 | ion |
| Ag⁺ | `Ag+` | Silber-Ion | 107,9 | ion |
| Cu²⁺ | `Cu2+` | Kupfer(II)-Ion | 63,5 | ion |
| Fe²⁺ | `Fe2+` | Eisen(II)-Ion | 55,8 | ion |
| Fe³⁺ | `Fe3+` | Eisen(III)-Ion | 55,8 | ion |
| F⁻ | `F-` | Fluorid-Ion | 19 | ion |
| Cl⁻ | `Cl-` | Chlorid-Ion | 35,5 | ion |
| Br⁻ | `Br-` | Bromid-Ion | 79,9 | ion |
| I⁻ | `I-` | Iodid-Ion | 126,9 | ion |
| O²⁻ | `O2-` | Oxid-Ion | 16 | ion |
| S²⁻ | `S2-` | Sulfid-Ion | 32,1 | ion |
| NO₃⁻ | `NO3-` | Nitrat-Ion | 62 | ion |
| SO₄²⁻ | `SO42-` | Sulfat-Ion | 96,1 | ion |
| CO₃²⁻ | `CO32-` | Carbonat-Ion | 60 | ion |
| H⁺ | `H+` | Wasserstoff-Ion (Proton) | 1 | ion |
| Zn²⁺ | `Zn2+` | Zink-Ion | 65,4 | ion |
| K₂O | `K2O` | Kaliumoxid | 94,2 | salz, oxid |
| ZnCl₂ | `ZnCl2` | Zinkchlorid | 136,4 | salz |
| BaCl₂ | `BaCl2` | Bariumchlorid | 208,3 | salz |
| FeCl₃ | `FeCl3` | Eisen(III)-chlorid | 162,3 | salz |
| MgSO₄ | `MgSO4` | Magnesiumsulfat | 120,4 | salz |

### 6.3 Reaktionsgleichungen (`gleichung(…)`)

| Kennung | Stufe | Themen | Gleichung |
|---|---|---|---|
| `wasser` | leicht | wasser, verbrennung | 2 H₂ + O₂ → 2 H₂O |
| `magnesiumoxid` | leicht | oxidation | 2 Mg + O₂ → 2 MgO |
| `kupferoxid` | leicht | oxidation | 2 Cu + O₂ → 2 CuO |
| `calciumoxid` | leicht | oxidation | 2 Ca + O₂ → 2 CaO |
| `zinkoxid` | leicht | oxidation | 2 Zn + O₂ → 2 ZnO |
| `kohlenstoffmonooxid` | leicht | oxidation | 2 C + O₂ → 2 CO |
| `natriumchlorid` | leicht | salzbildung | 2 Na + Cl₂ → 2 NaCl |
| `chlorwasserstoff` | leicht | redox | H₂ + Cl₂ → 2 HCl |
| `wasserzerlegung` | leicht | wasser, zerlegung | 2 H₂O → 2 H₂ + O₂ |
| `ammoniak` | mittel | redox | N₂ + 3 H₂ → 2 NH₃ |
| `aluminiumoxid` | mittel | oxidation | 4 Al + 3 O₂ → 2 Al₂O₃ |
| `eisenoxid` | mittel | oxidation | 4 Fe + 3 O₂ → 2 Fe₂O₃ |
| `natriumoxid` | mittel | oxidation | 4 Na + O₂ → 2 Na₂O |
| `lithiumoxid` | mittel | oxidation | 4 Li + O₂ → 2 Li₂O |
| `aluminiumchlorid` | mittel | salzbildung | 2 Al + 3 Cl₂ → 2 AlCl₃ |
| `aluminiumbromid` | mittel | salzbildung | 2 Al + 3 Br₂ → 2 AlBr₃ |
| `eisenchlorid` | mittel | salzbildung | 2 Fe + 3 Cl₂ → 2 FeCl₃ |
| `methan` | mittel | verbrennung, kreislauf | CH₄ + 2 O₂ → CO₂ + 2 H₂O |
| `schwefeltrioxid` | leicht | oxidation | 2 SO₂ + O₂ → 2 SO₃ |
| `kohlenstoffmonooxidverbrennung` | leicht | verbrennung | 2 CO + O₂ → 2 CO₂ |
| `kupferoxidkohlenstoff` | mittel | redox | 2 CuO + C → 2 Cu + CO₂ |
| `hochofen` | mittel | redox | Fe₂O₃ + 3 CO → 2 Fe + 3 CO₂ |
| `thermit` | mittel | redox | Fe₂O₃ + 2 Al → Al₂O₃ + 2 Fe |
| `silberoxid` | mittel | zerlegung | 2 Ag₂O → 4 Ag + O₂ |
| `natriumwasser` | mittel | wasser, redox | 2 Na + 2 H₂O → 2 NaOH + H₂ |
| `calciumwasser` | mittel | wasser, redox | Ca + 2 H₂O → Ca(OH)₂ + H₂ |
| `magnesiumsalzsaeure` | mittel | salzbildung, redox | Mg + 2 HCl → MgCl₂ + H₂ |
| `wasserstoffperoxid` | leicht | zerlegung | 2 H₂O₂ → 2 H₂O + O₂ |
| `calciumhydroxidsalzsaeure` | mittel | neutralisation | Ca(OH)₂ + 2 HCl → CaCl₂ + 2 H₂O |
| `schwefelsaeurenatronlauge` | mittel | neutralisation | H₂SO₄ + 2 NaOH → Na₂SO₄ + 2 H₂O |
| `kalksalzsaeure` | mittel | salzbildung | CaCO₃ + 2 HCl → CaCl₂ + H₂O + CO₂ |
| `ethen` | mittel | verbrennung | C₂H₄ + 3 O₂ → 2 CO₂ + 2 H₂O |
| `ethanol` | mittel | verbrennung | C₂H₅OH + 3 O₂ → 2 CO₂ + 3 H₂O |
| `propan` | mittel | verbrennung | C₃H₈ + 5 O₂ → 3 CO₂ + 4 H₂O |
| `ethan` | schwer | verbrennung | 2 C₂H₆ + 7 O₂ → 4 CO₂ + 6 H₂O |
| `butan` | schwer | verbrennung | 2 C₄H₁₀ + 13 O₂ → 8 CO₂ + 10 H₂O |
| `heptan` | schwer | verbrennung | C₇H₁₆ + 11 O₂ → 7 CO₂ + 8 H₂O |
| `fotosynthese` | mittel | kreislauf | 6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂ |
| `zellatmung` | mittel | kreislauf | C₆H₁₂O₆ + 6 O₂ → 6 CO₂ + 6 H₂O |
| `phosphorsaeure` | schwer | neutralisation | 2 H₃PO₄ + 3 Ca(OH)₂ → Ca₃(PO₄)₂ + 6 H₂O |
| `ammoniakverbrennung` | schwer | redox | 4 NH₃ + 5 O₂ → 4 NO + 6 H₂O |
| `phosphor` | mittel | oxidation | 4 P + 5 O₂ → P₄O₁₀ |
| `natriumion` | mittel | ionen, redox | 2 Na + Cl₂ → 2 Na⁺ + 2 Cl⁻ |
| `aluminiumkupfer` | schwer | ionen, redox | 2 Al + 3 Cu²⁺ → 2 Al³⁺ + 3 Cu |
| `kupfersilber` | mittel | ionen, redox | Cu + 2 Ag⁺ → Cu²⁺ + 2 Ag |
| `chloridoxidation` | mittel | ionen, redox | 2 Cl⁻ → Cl₂ + 2 e⁻ |
| `aluminiumreduktion` | mittel | ionen, redox | Al³⁺ + 3 e⁻ → Al |
