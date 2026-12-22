# Chemie-Lernpakete nach dem Bildungsplan Baden-Württemberg (Gymnasium und Sekundarstufe I, Klasse 7–10)

Stand: 21.12.2026, Themenplan. Gebaut und fachlich gegengelesen: alle 23 Pakete dieses Plans (22.12.2026). Vorbilder: [Geschichte-Themenplan](lehrplan-geschichte.md), [Physik-Lernpakete](physik-lehrplan-bw.md), Lernarten in [Mathe lernen](mathe-lernen.md).

## 1. Quelle und Stand

- **Gymnasium G9, Chemie, V3.0** („Überarbeitete Fassung vom 08. April 2026“), Gesamtseite, abgerufen am 21.12.2026: `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_CH(V3.0)`. Gliederung: **3.1 Klassen 8/9/10**, 3.2 Klasse 11 (organische Chemie), 3.3 Basisfach und 3.4 Leistungsfach (12/13).
- **Sek I, Chemie, V3.0** (08. April 2026), abgerufen am 21.12.2026: `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_SEK1_CH(V3.0)`. Gliederung: **3.1 Klassen 7/8/9**, **3.2 Klasse 10**; je Teilkompetenz drei Spalten G, M, E.
- **Beginn:** Am G9-Gymnasium beginnt Chemie in **Klasse 8**, in der Sek I im Band **7/8/9** (ob eine Schule schon in Klasse 7 anfängt, legt ihr Stundenplan fest). In 5/6 gibt es kein Fach Chemie; Vorstufen stehen im Fach BNT (V1, `BP2016BW_ALLG_GYM_BNT`, Abschnitte 3.1.2 „Materialien trennen“ und 3.1.3 „Wasser“ gelesen). Deshalb keine Pakete `kl5`/`kl6`.
- **Gültigkeit** (Seite „Inkrafttreten“, `https://www.bildungsplaene-bw.de/32504784`): Beide V3.0-Pläne treten am 1.8.2026 in Kraft, erstmals für alle, die 2026/27 in Klasse 5, 6 oder 7 eintreten. Abgeleitet: Sek I arbeitet 2026/27 nur in Klasse 7 nach V3.0; am Gymnasium gilt V3.0 Chemie **erstmals 2027/28 in Klasse 8**. Die höheren Klassen laufen aufsteigend noch nach der alten Fassung (Gymnasium V2 vom 25.3.2022, Sek I V1 vom 23.3.2016).
- **Gelesen:** Gymnasium 3.1 und 3.2 vollständig, Sek I 3.1 und 3.2 vollständig; die Belegung der Spalten G/M/E wurde Zelle für Zelle aus dem HTML ausgewertet.
- **Nicht gelesen oder nicht geprüft:** Kursstufe (3.3, 3.4); Vergleich mit den alten Fassungen V1/V2; Beispielcurricula und Schulbücher; Stundentafel (ab wann einzelne Schulen beginnen); die im Plan kursiv gesetzten Fachbegriffe (Kursivschreibung geht beim Umwandeln verloren); der Sek-I-BNT-Plan.
- Stofftexte unten in eigenen Worten. Die Verteilung der Bänder auf einzelne Klassen ist eine **eigene Aufteilung, nicht amtlich**.

## 2. Regeln für die Pakete

- **Eine Paketreihe je Klasse** für beide Schularten: `content/chemie/kl<n>/<nn>-<thema>/`, je Notiztyp eine Datei (`fragen.txt`, `begriffe.txt`, `paare.txt`, `profile.txt`, `vorlagen.txt`, `merkkaesten.txt`, `schaetzen.txt`, `bildzonen.txt`). Richtwert 40–80 Notizen je Paket.
- **Stapel** `Brett & Blatt::Chemie::<Thema>`, **guid** `bub:chemie:kl<n>-<nn>:<art>-<kennung>`.
- **Schlagwörter:** `fach::chemie`, `klasse::<n>`, `niveau::g|m|e` je Notiz. Die Ordnernummer folgt in der Regel der Sek I (Ausnahme: `kl9/03` und `kl9/04` folgen dem Gymnasium, die Sek I hat diesen Stoff erst in Klasse 10); unterrichtet das Gymnasium in einer anderen Klasse, stehen **zwei** `klasse::`-Schlagwörter an der Notiz (Spalte „Plan-Kapitel“: „Sek I in Klasse x, Gym in Klasse y“). Gymnasium immer `niveau::e`.
- **Achtung Technik:** `classifyLearnItem` (`packages/ui/src/packs/learnTopics.ts`) wertet nur das **erste** `klasse::`-Schlagwort aus und liest Schlagwörter bisher nur bei Mathe, Biologie, Englisch und Physik. Vor dem Bau: `chemie/` ergänzen und ein Thema unter allen seinen Klassen zeigen (Abschnitt 5).
- **Niveau in Klasse 10 (Sek I):** 3.2 hat **keine** G-Standards. Stoffmengenrechnen, Titration, Protonenübergang, Halogenid-Nachweis, Lösevorgang auf Teilchenebene und das Ableiten von Wechselwirkungen stehen nur auf **E**, auch M verlangt sie nicht.
- **Formeln:** im Text Unicode-Indizes oder `\( \mathrm{H_2O} \)`, Ausgabe immer über `math(text)`. KaTeX-`\ce` (mhchem) ist nicht eingebaut. Getippte Formeln erst nach dem Werkzeug „Formelprüfung“ (Abschnitt 5) abfragen, bis dahin Auswahlfragen.
- **Zahlenwerte:** Atommassen, Schmelz- und Siedetemperaturen, Dichten und Luftanteile nur aus einer freien, benannten Quelle (z. B. Wikidata, CC0) und vor Freigabe geprüft; Rundung einheitlich (Vorschlag: Atommassen auf eine Nachkommastelle).
- **Sicherheit:** keine Anleitungen zu gefährlichen Versuchen; Experimente nur als Beobachten, Deuten, Schutzmaßnahmen.

## 3. Bestand im Repo

| Datei | Inhalt | Nutzen |
|---|---|---|
| `content/kompendium/natur.txt` | 51 Fragen mit `fach::chemie`, davon 29 Symbol-Fragen (Zeichen und Element), 22 Allgemeinwissen (Wasserformel, Luft, Kochsalz, Destillation, pH 7 u. a.); Klassenschlagwörter 4–7, nicht nach Plan | bleibt im Kompendium; nicht kopieren, in Chemie-Paketen neu und planbezogen formulieren |
| `content/physik/bnt5/01`–`03` | Stoffe trennen, Aggregatzustände, Dichte (Physik/BNT) | Vorwissen für kl7; Fragen nicht doppeln |
| `content/physik/ph10/06-atombau` | Atombau aus Physiksicht (Isotope, Kern) | Überschneidung mit kl8/05; Chemie legt den Schwerpunkt auf Hülle und Periodensystem |
| `packages/engine/src/math/units.ts` | kennt g, l, mol und Quotienten (`g/mol`, `mol/l`) | Stoffmengen-Vorlagen mit `groesse:` sind möglich |

Ordner `content/chemie/`, Periodensystem-Daten und Chemie-Figuren gibt es noch nicht.

## 4. Themenplan

Abkürzungen in „Plan-Kapitel“: die Nummer in Klammern ist die Teilkompetenz. „Gym“ = 3.1.x des Gymnasialplans, „S1“ = Sek-I-Plan.

### Klasse 7 (Sek I; am Gymnasium Klasse 8)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl7/01-labor-sicherheit` | Labor, Gefahrstoffe, Arbeitsweise | Gym 3.1.1(1–5), Kl. 8 / S1 3.1.1(1–5), Kl. 7 | Becherglas, Erlenmeyerkolben, Reagenzglas, Messzylinder, Trichter, Tiegelzange, Gasbrenner (Teile, Flammen, Bedienfolge); die neun GHS-Piktogramme, Signalwort, Schutzmaßnahmen, Entsorgung; Frage, Hypothese, Versuch, Beobachtung, Deutung, Protokoll, Modell | alle; E begründet das Vorgehen | choice, pair, term, hotspot, cloze | `ghs(n)`, `geraet(name)`, Tafel Gasbrenner |
| `kl7/02-stoffeigenschaften` | Stoffe erkennen an Eigenschaften | Gym 3.1.2.1(1,2), Kl. 8 / S1 3.1.2.1(1,2), Kl. 7 | Farbe, Geruch, Verformbarkeit, Magnetisierbarkeit, Leitfähigkeit, Löslichkeit, Dichte, Schmelz- und Siedetemperatur; Steckbriefe O₂, CO₂, H₂O, H₂, Fe, Cu, NaCl | E zusätzlich Dichte, Schmelztemperatur, Luft, N₂, Cl₂, Ag, Mg, MgO, Ethanol (Sek I E) | profile, choice, task (ρ = m/V nur E), schaetzen | `geraet`, `task` mit `groesse:g/cm³` |
| `kl7/03-gemische-trennen` | Gemische trennen, vom Rohstoff zum Produkt | Gym 3.1.2.1(3,4), Kl. 8 / S1 3.1.2.1(3,4), Kl. 7 | Filtrieren, Sedimentieren, Dekantieren, Eindampfen, Destillieren, Chromatografie, Magnettrennung und jeweils genutzte Eigenschaft; Kochsalzgewinnung (Sole, Bergbau, Meerwasser) bis Verwendung | E zusätzlich Eisen und Kupfer als Beispiele. Die Verfahrensnamen nennt der Plan nicht einzeln (übliche Auswahl) | choice, pair, cloze, hotspot | `aufbau(verfahren)`, Tafel Destillation |
| `kl7/04-stoffordnung` | Stoffe ordnen | Gym 3.1.2.1(5), Kl. 8 / S1 3.1.2.1(5), Kl. 7 | Reinstoff, Gemisch, Element, Verbindung, Metall, Nichtmetall, Salz, flüchtiger/molekularer Stoff; Lösung, Legierung, Suspension, Emulsion, Rauch, Nebel | G ohne Gemischarten; M Lösung, Legierung, Suspension, Emulsion; E auch homogen/heterogen, Rauch, Nebel | choice, pair, term | `teilchenbild(art)` |
| `kl7/05-teilchenmodell` | Teilchen und Aggregatzustände | Gym 3.1.2.2(1–3), Kl. 8 / S1 3.1.2.2(1–3), 3.1.2.3(1,2), Kl. 7 | Stoffteilchenmodell; fest, flüssig, gasförmig und Übergänge; Lösen, Diffusion, Brownsche Bewegung; Atom, Molekül, Ionengruppe; Ordnung in Metalle, Edelgase, molekulare Stoffe, Salze; Grenzen des Modells | G nur Aggregatzustände und Bausteine; M auch Lösen und Wechselwirkungen; E auch Diffusion, Brown | choice, cloze, term, hotspot | `teilchenbild(zustand)` |

### Klasse 8 (Sek I und Gymnasium)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl8/01-chemische-reaktion` | Stoffe werden umgewandelt | Gym 3.1.3.1(1,3,5), 3.1.3.2(1,2) / S1 3.1.3.1(1,3,5), 3.1.3.2(1,2,5) | Merkmale einer Reaktion (neue Stoffe, Energie), Abgrenzung zum physikalischen Vorgang; Edukte, Produkte, Reaktionsschema in Worten; Neuanordnung und Bindungen lösen/knüpfen; Synthese und Analyse; Erhaltung der Masse | G: neue Stoffe, Massenerhaltung beschreiben, Umkehrbarkeit am Beispiel Oxidation; M: Teilchenebene, Symbolschreibweise; E: Atomzahlerhaltung, Massenverhältnis, Verhältnisformel | choice, cloze, pair, task (Masse erhalten) | `teilchenbild` vorher/nachher |
| `kl8/02-energie-reaktionsverlauf` | Energie, Start und Tempo, Brandschutz | Gym 3.1.3.3(1–3,5–7), 3.1.3.1(8) / S1 3.1.3.3(1–3,5–7), 3.1.3.1(8) | exotherm, endotherm; chemische, thermische, Strahlungs-, elektrische Energie; Energiestufen von Edukten und Produkten; Aktivierungsenergie, Katalysator; Zerteilungsgrad, Temperatur; Verbrennungsdreieck, Löschmittel, Brandschutz | G ohne Energievergleich und Katalysator, nur Zerteilungsgrad; M und E Temperatur dazu | choice, pair, term, cloze | `energiediagramm(art; kat)`, Branddreieck |
| `kl8/03-luft-sauerstoff-oxidation` | Luft, Verbrennung, Oxide | Gym 3.1.2.1(8), 3.1.3.1(2,7) / S1 3.1.2.1(6), 3.1.3.1(2,7) | Anteile von N₂, O₂, Edelgasen, CO₂ (in Volumenprozent); CO₂-Zunahme und Klimafolgen; Reaktionen von Metallen, Schwefel, Kohlenstoff mit Sauerstoff; Oxidation, Oxid; Glimmspanprobe, Kalkwasserprobe | G: Metalle und Nichtmetalle, ohne Anteile im Einzelnen; M, E: Volumenanteile | choice, schaetzen, pair, cloze | Kreisdiagramm Luft, `aufbau(nachweis)` |
| `kl8/04-wasser-wasserstoff` | Wasser und Wasserstoff | Gym 3.1.3.1(2,5,7) / S1 3.1.3.1(2,5,7) | Wasserstoff: Eigenschaften, Knallgasprobe, Verbrennung zu Wasser; Zerlegen und Bilden von Wasser als Analyse und Synthese; Wassernachweis (weißes Kupfersulfat oder Cobaltchloridpapier) | G: nur Wasserstoff-Nachweis; M: Analyse/Synthese; Wassernachweis nur E und Gym | choice, cloze, term, profile | `aufbau(knallgasprobe)` |
| `kl8/05-atombau` | Atome und Ionen | Gym 3.1.2.2(4,5) / S1 3.1.2.2(4,5) | Proton, Neutron, Elektron; Kern-Hülle-Modell; Rutherford-Streuversuch; Schalen- bzw. Energiestufenmodell, Außenelektronen; Ionenbildung, Edelgaskonfiguration; Lewis-Schreibweise, Ionisierungsenergie | G: Kern-Hülle, drei Teilchen, Modellversuch; M: Schalen, Ionen; E: Lewis, Ionisierungsenergie | choice, task (Teilchen zählen), term, hotspot | `atom(z; ladung)`, `lewis(symbol)`, Tafel Rutherford, Werkzeug `schalen(z)` |
| `kl8/06-periodensystem` | Ordnung der Elemente | Gym 3.1.2.2(6) / S1 3.1.2.2(6) | Symbole der wichtigsten Elemente, Ordnungszahl, Massenzahl, Protonen, Neutronen, Elektronen, Gruppe, Periode, Außenelektronen; Mendelejew und Meyer | G: Symbol und Protonenzahl; M: alle Größen; E: Forscher. Hauptgruppennamen (Alkalimetalle, Halogene, Edelgase) sind Zusatz | profile (Element-Steckbrief), pair, task, choice, event (1869) | Periodensystem: antippen (`pse(...)`) |

### Klasse 9 (Sek I; Bindungen am Gymnasium in Klasse 9, in der Sek I teils Klasse 10)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl9/01-ionenbindung-salze` | Salze | Gym 3.1.2.3(1), 3.1.3.2(4), Kl. 9 / S1 3.1.2.3(3), 3.1.3.2(3), Kl. 9 | Elektronenabgabe und -aufnahme, Kation, Anion, Ionengitter; Sprödigkeit, hohe Schmelztemperatur, Leitfähigkeit der Lösung; Verhältnisformeln (NaCl, MgO, CaCl₂, Al₂O₃) | G: NaCl, Formeln aus vorgegebenen Ionen; M: mit Periodensystem, Leitfähigkeit; E: Salze allgemein, Edelgasregel | choice, task (Verhältnisformel), pair, term | Ionengitter-Figur, Periodensystem |
| `kl9/02-metallbindung` | Metalle | Gym 3.1.2.3(2,7), Kl. 9 / S1 3.1.2.3(4), Kl. 9 | Atomrümpfe und Elektronengas; Verformbarkeit, Leitfähigkeit; Legierungen; Eisen und Kupfer (Gewinnung, Verwendung) | M beschreiben, E Elektronengasmodell; G keine Standards zur Metallbindung | choice, pair, cloze | `elektronengas()` |
| `kl9/03-molekuele-bindung` | Elektronenpaarbindung | Gym 3.1.2.3(3), 3.1.3.2(4,5), Kl. 9 / S1 3.2.1.3(1), 3.2.2.2(1,3), Kl. 10 | bindende und freie Elektronenpaare, Edelgasregel, Einfach-, Doppel-, Dreifachbindung, Valenzstrichformel; Summen- und Strukturformel, räumliche Darstellung | M mit Anleitung, ohne Informationsgehalt der Strukturformel; E selbstständig | choice, pair, task, hotspot | `strukturformel(stoff)`, `lewis` |
| `kl9/04-polaritaet-raumbau` | Raumbau und Dipole | Gym 3.1.2.3(4–6), Kl. 9 / S1 3.2.1.3(2–4), Kl. 10 | Elektronegativität, Partialladung, polare und unpolare Bindung; Elektronenpaarabstoßung (linear, gewinkelt, pyramidal, tetraedrisch); Dipol bei H₂, HCl, CO₂, H₂O, NH₃, CH₄, CCl₄ | M: CH₄ und H₂O beschreiben, Dipol nur Wasser; E: EPA, alle sieben. G keine Standards | choice, pair, task (ΔEN) | `strukturformel(stoff; partialladung)` |
| `kl9/05-formeln-gleichungen` | Formeln und Reaktionsgleichungen | Gym 3.1.3.2(2,3), Kl. 9 / S1 3.1.3.2(4,5), Kl. 9 und 3.2.2.2(2), Kl. 10 | Index und Koeffizient, Molekül- und Verhältnisformel, Atome zählen, Gleichungen aufstellen und ausgleichen | G: H₂O, O₂, CO₂, Wortschema; M: Symbolschreibweise, in Klasse 10 Formelgleichung mit Anleitung; E: selbstständig | task, choice, cloze | Werkzeug `gleichung(...)`, Formelprüfung |
| `kl9/06-redox-elektrolyse` | Elektronen geben und nehmen | Gym 3.1.3.1(6), 3.1.3.3(4), Kl. 9 / S1 3.1.3.1(6), 3.1.3.3(4), Kl. 9 | Oxidation, Reduktion, Redoxreaktion, Donator und Akzeptor, Elektronenübergang; Elektrolyse einer Metallsalzlösung, Elektroden, Prinzip des Energiespeichers | G: nur Vorgänge mit Sauerstoff, keine Elektrolyse; M, E: Elektronenübergang und Elektrolyse | choice, pair, cloze, hotspot | Tafel Elektrolysezelle |

### Klasse 10 (Sek I nur M und E; Gymnasium Klasse 10)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl10/01-wechselwirkungen-wasser` | Kräfte zwischen Teilchen, Wasser | Gym 3.1.2.3(8–12), 3.1.3.1(4) / S1 3.2.1.3(5–10); 3.1.3.1(4) in Kl. 9 | Wechselwirkungen temporärer und permanenter Dipole, Wasserstoffbrücken; Siedetemperatur, Löslichkeit; Dichteanomalie; Hydratation, Lösen von Salzen als Reaktion; Bindungstyp aus Eigenschaften | M: H-Brücken, Siedetemperatur; E: alle drei, Anomalie, Hydratation | choice, cloze, pair, schaetzen | `strukturformel(...; h-bruecken)`, Hydrathülle |
| `kl10/02-saeuren-laugen` | Saure und alkalische Lösungen | Gym 3.1.2.1(2,6,7), 3.1.2.2(7), 3.1.3.1(9) / S1 3.2.1.1(1–3), 3.2.1.2(1), 3.2.2.1(2) | sauer, neutral, alkalisch, pH-Skala (nur Einordnung), Universalindikator, Rotkohl; Oxonium- und Hydroxid-Ionen; Na, NaOH, Salzsäure; Natronlauge, Ammoniaklösung, Kohlensäurelösung, Essig im Alltag | M, E; Salzsäure als Steckbrief nur E | choice, pair, profile, term | `phskala(wert)`, Indikatorfarben |
| `kl10/03-neutralisation-nachweise` | Protonenübergang, Titration, Ionennachweis | Gym 3.1.3.1(6,7), 3.1.3.2(6) / S1 3.2.2.1(1,3), 3.2.2.2(5) | Protonendonator und -akzeptor, Neutralisation, Salz und Wasser; Titration mit Bromthymolblau oder Phenolphthalein, Geräte, Auswertung; Chlorid- und Bromid-Nachweis mit Silbernitrat | Sek I nur E | choice, task (c₁V₁ = c₂V₂), pair, hotspot | Tafel Titration, Werkzeug `gleichung` |
| `kl10/04-stoffmenge-rechnen` | Stoffmenge, Masse, Konzentration | Gym 3.1.3.2(7) / S1 3.2.2.2(4) | Atommasse, Teilchenzahl, Stoffmenge, molare Masse, n = m/M, N = n·N_A, c = n/V; Gym auch Dichte und Massenanteil | Sek I nur E (ohne Dichte, Massenanteil); kein molares Volumen (erst Klasse 11) | task, choice, term | Vorlagen mit Stofftabelle, `groesse:g/mol`, Periodensystem |
| `kl10/05-kohlenstoffkreislauf` | Kohlenstoffatome im Kreislauf | Gym 3.1.3.1(10) / S1 3.2.2.1(4) | Fotosynthese, Atmung, Verbrennung, Zersetzung, Ozean, fossile Lager; Eingriffe des Menschen, Treibhauseffekt | M: belebte Natur; E, Gym: System von Reaktionen | choice, cloze, hotspot | Tafel Kohlenstoffkreislauf |
| `kl10/06-organische-stoffe` | Organische Stoffe (Einstieg) | Gym erst Klasse 11 (3.2) / S1 3.2.1.1(4–7) | Methan, Heptan, Ethen, Ethanol, Ethansäure; Erdgas, Benzin, Polymere; Nutzen und Gefahren von Ethanol; homologe Reihe der Alkane und Alkanole | M, E (nur Sek I). Für den Ausblick Gym 11 später mit `klasse::11` | profile, choice, pair, task (Summenformel der Alkane) | `strukturformel` |

**Umfang:** kl7: 5, kl8: 6, kl9: 6, kl10: 6 Pakete, zusammen 23.

**Ausblick Klasse 11 (Gym 3.2, nicht Teil dieser Reihe):** Gewinnung organischer Stoffe, Eigenschaften und Stoffklassen, funktionelle Gruppen, Isomerie, IUPAC-Namen, Polymere, Substitution, Addition, Kondensation, radikalischer Mechanismus, Oxidationsreihe mit Oxidationszahlen, Titration einer Carbonsäure, Summenformel über das molare Volumen, CO₂-Bilanz von Brennstoffen. Möglich wären vier bis fünf Pakete `kl11/…`.

## 5. Werkzeug- und Bildwünsche

Nach Nutzen geordnet. Alle Bilder selbst gezeichnet, im Grundkörper ohne lösungsverratende Schrift.

1. **Periodensystem** (kl8/05–06, kl9/01, 03, 04, kl10/04). Datenmodul z. B. `packages/engine/src/chem/elements.ts`: Ordnungszahl, Symbol, deutscher Name, Atommasse, Gruppe, Periode, Metall/Halbmetall/Nichtmetall, Zustand bei Raumtemperatur, Außenelektronen, Schalenbelegung; Quelle je Feld. Antwort-Werkzeug „Element antippen“ (`pse(<bereich>)`, Bereich `z1-20`, `hauptgruppen`, `alle`; Modus Symbol, Name oder Gruppe/Periode gesucht; mit Steuerkreuz und A bedienbar, im Hochformat scrollbar oder nur Hauptgruppen). Figur `pse(markiert…)`. Element-Steckbriefe (`profile`) lassen sich aus den Daten erzeugen.
2. **Reaktionsgleichungen ausgleichen** (kl9/05, kl9/06, kl10/03). Werkzeug `gleichung(Edukte; Produkte)`: Koeffizienten je Stoff mit Plus/Minus, Atombilanz als Hilfe (abschaltbar), richtig nur mit kleinsten ganzen Zahlen. Die Prüfung rechnet die Bilanz aus den Formeln (Klammern wie Ca(OH)₂). Vorlagen wählen per Seed aus einer Liste mit Niveau.
3. **Stofftabelle in Aufgabenvorlagen** (kl10/04, kl9/01). Vorlagenvariablen sind heute nur Zahlen. Nötig: z. B. `s: stoff(H2O|CO2|NaCl)`, im Text als Formel oder Name, im Ausdruck `M(s)`, berechnet aus den Elementdaten. Ebenso `element(z1-20)` mit `Z(e)`, `A(e)`, `gruppe(e)`. Typische Fehler: `n = M/m`, Index vergessen, ml nicht in l umgerechnet (Kennungen in `errors.ts`).
4. **Formelprüfung für getippte Antworten** (kl9, kl10). `foldText` ignoriert Groß-/Kleinschreibung (Co und CO wären gleich) und zerlegt Unicode-Indizes nicht (H2O ≠ H₂O). Nötig: Format `formel`, groß/klein streng, `2`, `₂` und `_2` gleichwertig, Ionenladungen (`Na+`, `Ca²⁺`).
5. **Atom- und Molekülfiguren** (kl8/05, kl9/01–04, kl10): `atom(z; ladung)` (Schalen 2-8-8-2, bis Z = 20), `lewis(symbol)`, `strukturformel(stoff; ansicht)` mit Katalog (H₂, O₂, N₂, Cl₂, HCl, H₂O, NH₃, CH₄, CO₂, CCl₄, Ethen, Heptan, Ethanol, Ethansäure) und Ansichten freie Elektronenpaare, Partialladungen, räumlich; optional Werkzeug `schalen(z)` (Elektronen setzen). Ein 3D-Molekülmodell ist nicht nötig.
6. **Gefahrensymbole:** `ghs(n)`, n = 1–9. Die Piktogramme sind genormt; selbst nachzeichnen oder eine geprüft gemeinfreie Vorlage nehmen (Herkunft dokumentieren). Für kl7/01.
7. **Laborgeräte und Aufbauten:** `geraet(name)` (etwa 15 Geräte) und `aufbau(name)` (Filtration, Eindampfen, Destillation, Chromatografie, Knallgasprobe, Kalkwasserprobe, Titration). Für kl7/01–03, kl8/03–04, kl10/03.
8. **Bildtafeln (`hotspot`, `zoneBoards.ts`):** Gasbrenner, Destillation, Rutherford-Versuch, Atommodell, Elektrolysezelle, Titration, Kohlenstoffkreislauf.
9. **Schemata:** `teilchenbild(zustand|gemischart)`, `energiediagramm(exo|endo; katalysator)`, `phskala(wert)`, Ionengitter, Elektronengas, Branddreieck, Hydrathülle; Kreisdiagramm der Luft (vorhandene Datenfiguren prüfen).
10. **Gerüst:** Inhaltsformat `chemie` in `packages/engine/src/anki/contentPacks.ts`, Test `tests/chemie-pakete.test.ts` nach dem Vorbild Physik, `learnTopics.ts` (`chemie/` als Fach, Schlagwörter auswerten, mehrere Klassen).

## 6. Offene Fachfragen

1. **Klassenzuordnung:** Die Verteilung oben ist eine Annahme. Soll das Gymnasium eher der Gym-Klasse folgen (Grundlagen in `kl8` statt `kl7`)? Solange nur das erste `klasse::`-Schlagwort zählt, fänden Gymnasiasten der Klasse 8 die Pakete unter Klasse 7.
2. **G-Niveau:** Für Klasse 10 gibt es keine G-Standards. Sollen G-Lernende dort trotzdem Pakete (Wiederholung) bekommen?
3. **Alte Fassung:** Die höheren Klassen lernen 2026/27 noch nach V1/V2. Genügt V3.0 (wie bei Physik), oder braucht es einen Abgleich?
4. **Organik in `kl10/06`:** nur Sek I, oder zugleich als Vorschau für Gymnasium Klasse 11?
5. **Atommassen und g/mol:** gerundet auf eine Nachkommastelle, oder Schulbuchwerte mit ganzen Zahlen?
6. **Gefahrenpiktogramme:** selbst gezeichnet oder gemeinfreie Originaldateien (Lizenzprüfung je Datei)?
7. **BNT:** Wer plant das Fach BNT (Klasse 5/6) als Ganzes? Die Chemie-Vorstufen liegen heute teils in den Physikpaketen `bnt5`.
