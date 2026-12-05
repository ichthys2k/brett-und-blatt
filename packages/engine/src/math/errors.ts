/*
 * Fehlerregeln für Mathe-Ablenker (#1128): typische Fehler als benannte Regeln. Eine Aufgabenvorlage nennt im Feld „Fehler“ je Zeile
 * `kennung = Ausdruck`, z. B. `nenner-addiert = (a+b)/(2*n)`; der Ausdruck rechnet aus, was bei diesem Fehler herauskommt. Bekannte
 * Kennungen haben einen deutschen Namen für die Auswertung; unbekannte sind erlaubt und heißen wie ihre Kennung.
 */
import { parseExpr, type Expr } from './expr';
import { MathError } from './rational';

export interface ErrorRuleInfo {
  label: string;
  /** Themen, zu denen die Regel gehört (für Hilfe und Auswertung). */
  topics: readonly string[];
}

/** Der Fehlerkatalog: typische Fehler der Klassen 1–7, nach Thema. */
export const ERROR_RULES: Readonly<Record<string, ErrorRuleInfo>> = {
  // Brüche
  'nenner-addiert': { label: 'Nenner mitaddiert (Zähler + Zähler, Nenner + Nenner)', topics: ['Brüche'] },
  'nenner-behalten': { label: 'Ungleichnamige Brüche ohne Hauptnenner verrechnet', topics: ['Brüche'] },
  'ueber-kreuz': { label: 'Über Kreuz multipliziert', topics: ['Brüche'] },
  'kehrwert-vergessen': { label: 'Beim Dividieren den Kehrwert vergessen', topics: ['Brüche'] },
  'kehrwert-falsch': { label: 'Kehrwert vom falschen Bruch genommen', topics: ['Brüche'] },
  'nur-zaehler': { label: 'Nur den Zähler (oder nur den Nenner) verrechnet', topics: ['Brüche'] },
  'ganze-vergessen': { label: 'Ganze der gemischten Zahl vergessen', topics: ['Brüche'] },
  'erweitern-addiert': { label: 'Beim Erweitern addiert statt multipliziert', topics: ['Brüche'] },
  'zaehler-und-nenner': { label: 'Beim Vervielfachen Zähler und Nenner multipliziert (erweitert)', topics: ['Brüche'] },
  'nicht-gekuerzt-falsch': { label: 'Beim Kürzen Zähler und Nenner durch verschiedene Zahlen geteilt', topics: ['Brüche'] },
  // Dezimalzahlen
  'komma-falsch': { label: 'Komma an der falschen Stelle', topics: ['Dezimalzahlen'] },
  'stellen-verrutscht': { label: 'Stellen nicht untereinander (Komma unter Komma)', topics: ['Dezimalzahlen'] },
  'nachkommastellen-gezaehlt': { label: 'Nachkommastellen falsch gezählt', topics: ['Dezimalzahlen'] },
  // Prozent
  'grundwert-vertauscht': { label: 'Grundwert und Prozentwert vertauscht', topics: ['Prozent'] },
  'hundert-vergessen': { label: 'Durch 100 bzw. mal 100 vergessen', topics: ['Prozent'] },
  // Rationale Zahlen
  'vorzeichen': { label: 'Vorzeichen falsch', topics: ['Rationale Zahlen'] },
  'betrag': { label: 'Mit dem Betrag statt der Zahl gerechnet', topics: ['Rationale Zahlen'] },
  'minus-minus': { label: 'Minus mal Minus falsch', topics: ['Rationale Zahlen'] },
  // Größen und Körper
  'umrechnung-10': { label: 'Mit 10 statt 100 bzw. 1000 umgerechnet', topics: ['Größen'] },
  'flaeche-statt-volumen': { label: 'Fläche statt Volumen (oder umgekehrt)', topics: ['Körper'] },
  'kanten-addiert': { label: 'Kanten addiert statt multipliziert', topics: ['Körper'] },
  // Zuordnungen
  'umgekehrt-proportional': { label: 'Proportional statt antiproportional gerechnet (oder umgekehrt)', topics: ['Zuordnungen'] },
  'einheit-vergessen': { label: 'Schritt zur Einheit (Dreisatz) vergessen', topics: ['Zuordnungen'] },
  // Daten
  'mittelwert-statt-median': { label: 'Mittelwert statt Median (oder umgekehrt)', topics: ['Daten'] },
  'nicht-sortiert': { label: 'Median ohne Sortieren bestimmt', topics: ['Daten'] },
  // Runden
  'abgeschnitten': { label: 'Abgeschnitten statt gerundet', topics: ['Dezimalzahlen'] },
  // Allgemein
  'punkt-vor-strich': { label: 'Punkt vor Strich missachtet', topics: ['Rechnen'] },
  'rechenfehler': { label: 'Rechenfehler', topics: ['Rechnen'] },
  // Grundschule (#1189, Recherche `docs/spiele/mathe-lehrplan-bw/grundschule.md`)
  'zaehlfehler': { label: 'Um eins verzählt', topics: ['Zahlen'] },
  'zahlendreher': { label: 'Zehner und Einer vertauscht (Zahlendreher)', topics: ['Zahlen'] },
  'zehneruebergang': { label: 'Zehnerübergang nicht beachtet', topics: ['Rechnen'] },
  'nachbaraufgabe': { label: 'Ergebnis der Nachbaraufgabe im Einmaleins', topics: ['Einmaleins'] },
  'plus-statt-mal': { label: 'Addiert statt multipliziert', topics: ['Einmaleins'] },
  'rest-zu-gross': { label: 'Rest größer als der Teiler', topics: ['Division'] },
  'stunde-100-minuten': { label: 'Mit 100 statt 60 Minuten je Stunde gerechnet', topics: ['Größen'] },
  // Natürliche Zahlen und schriftliches Rechnen (#1189)
  'uebertrag-vergessen': { label: 'Übertrag vergessen', topics: ['Rechnen'] },
  'kleine-von-grosser': { label: 'Stellenweise die kleinere von der größeren Ziffer abgezogen', topics: ['Rechnen'] },
  'teilprodukt-verrutscht': { label: 'Teilprodukte beim schriftlichen Multiplizieren falsch eingerückt', topics: ['Rechnen'] },
  'null-im-quotienten': { label: 'Null im Ergebnis der Division vergessen', topics: ['Rechnen'] },
  'nullen-falsch': { label: 'Nullen vergessen oder zu viele geschrieben', topics: ['Zahlen'] },
  'basis-mal-exponent': { label: 'Potenz als Basis mal Exponent gerechnet', topics: ['Rechnen'] },
  'eins-prim': { label: '1 als Primzahl gezählt', topics: ['Teilbarkeit'] },
  'teiler-vielfache': { label: 'Teiler und Vielfache verwechselt', topics: ['Teilbarkeit'] },
  'quersumme-falsch-angewendet': { label: 'Quersummenregel auf die falsche Zahl übertragen', topics: ['Teilbarkeit'] },
  // Brüche und Dezimalzahlen (#1189)
  'groesserer-nenner-groesser': { label: 'Größerer Nenner für größeren Bruch gehalten', topics: ['Brüche'] },
  'teil-zu-rest': { label: 'Teil zum Rest statt zum Ganzen gesetzt', topics: ['Brüche'] },
  'komma-als-bruchstrich': { label: 'Komma als Bruchstrich gelesen', topics: ['Dezimalzahlen'] },
  'mehr-stellen-groesser': { label: 'Mehr Nachkommastellen für größere Zahl gehalten', topics: ['Dezimalzahlen'] },
  'komma-nur-einmal-verschoben': { label: 'Beim Teilen durch eine Dezimalzahl nur ein Komma verschoben', topics: ['Dezimalzahlen'] },
  // Größen und Maßstab (#1189)
  'umrechnung-100-statt-1000': { label: 'Mit 100 statt 1000 umgerechnet (oder umgekehrt)', topics: ['Größen'] },
  'zeit-dezimal': { label: 'Zeit wie eine Dezimalzahl behandelt (1,5 h = 1 h 50 min)', topics: ['Größen'] },
  'einheit-vergessen-mass': { label: 'Beim Maßstab die Einheit nicht umgerechnet', topics: ['Größen'] },
  // Geometrie (#1189)
  'flaeche-umfang': { label: 'Fläche und Umfang verwechselt', topics: ['Geometrie'] },
  'umfang-halb': { label: 'Umfang als a + b statt 2 · (a + b)', topics: ['Geometrie'] },
  'halb-vergessen': { label: 'Beim Dreieck die Hälfte vergessen', topics: ['Geometrie'] },
  'seite-statt-hoehe': { label: 'Schräge Seite statt Höhe genommen', topics: ['Geometrie'] },
  'radius-durchmesser': { label: 'Radius und Durchmesser verwechselt', topics: ['Geometrie'] },
  'ecken-kanten': { label: 'Ecken und Kanten verwechselt', topics: ['Körper'] },
  'diagonale-als-achse': { label: 'Diagonale für eine Symmetrieachse gehalten', topics: ['Geometrie'] },
  'koordinaten-vertauscht': { label: 'x- und y-Koordinate vertauscht', topics: ['Geometrie'] },
  'skala-geodreieck': { label: 'Winkel an der falschen Skala des Geodreiecks abgelesen', topics: ['Winkel'] },
  'neben-komplement': { label: 'Nebenwinkel mit 90° statt 180° ergänzt', topics: ['Winkel'] },
  'winkelsumme-falsch': { label: 'Falsche Winkelsumme im Dreieck oder Viereck', topics: ['Winkel'] },
  'basis-spitze': { label: 'Basiswinkel und Spitzenwinkel vertauscht', topics: ['Winkel'] },
  'umkreis-inkreis': { label: 'Umkreis- und Inkreismittelpunkt verwechselt', topics: ['Geometrie'] },
  // Rationale Zahlen, Terme und Gleichungen (#1189)
  'negativ-ordnen': { label: 'Negative Zahlen nach dem Betrag geordnet', topics: ['Rationale Zahlen'] },
  'differenz-der-betraege': { label: 'Differenz der Beträge statt Summe genommen (−4 − 9 = 5)', topics: ['Rationale Zahlen'] },
  'minus-quadrat': { label: 'Minus vor der Potenz mitquadriert (−2² = 4)', topics: ['Rationale Zahlen'] },
  'minus-klammer': { label: 'Minus vor der Klammer nicht auf alle Glieder angewandt', topics: ['Terme'] },
  'distributiv-halb': { label: 'Nur den ersten Summanden ausmultipliziert', topics: ['Terme'] },
  'plus-als-mal': { label: 'x + x als x² gerechnet', topics: ['Terme'] },
  'ungleichartige-zusammengefasst': { label: 'Ungleichartige Glieder zusammengefasst (4x + 7 = 11x)', topics: ['Terme'] },
  'potenz-vor-faktor': { label: 'Faktor mitpotenziert (3x² als (3x)²)', topics: ['Terme'] },
  'reihenfolge-subtraktion': { label: 'Bei „vermindert um“ falsch herum subtrahiert', topics: ['Terme'] },
  'eine-seite': { label: 'Nur eine Seite der Gleichung umgeformt', topics: ['Gleichungen'] },
  'seitenwechsel-vorzeichen': { label: 'Beim Seitenwechsel das Vorzeichen nicht geändert', topics: ['Gleichungen'] },
  'koeffizient-subtrahiert': { label: 'Koeffizient subtrahiert statt dividiert (3x = 18 → x = 15)', topics: ['Gleichungen'] },
  'rueckwaerts-reihenfolge': { label: 'Beim Rückwärtsrechnen die Schritte in falscher Reihenfolge umgekehrt', topics: ['Gleichungen'] },
  // Zuordnungen, Prozent und Zins (#1189)
  'additiv-statt-proportional': { label: 'Additiv statt proportional gerechnet', topics: ['Zuordnungen'] },
  'graph-als-bild': { label: 'Graph als Bild der Situation gelesen', topics: ['Zuordnungen'] },
  'falscher-grundwert': { label: 'Neuen statt alten Grundwert genommen', topics: ['Prozent'] },
  'grundwert-mal-statt-geteilt': { label: 'Grundwert mit dem Prozentsatz multipliziert statt geteilt', topics: ['Prozent'] },
  'rueckrechnung-aufschlag': { label: 'Bei der Rückrechnung den Prozentsatz abgezogen statt geteilt', topics: ['Prozent'] },
  'prozente-addiert': { label: 'Prozentsätze einfach addiert (+10 % −10 % = 0)', topics: ['Prozent'] },
  'monate-durch-100': { label: 'Monate als Hundertstel statt Zwölftel des Jahres', topics: ['Zinsen'] },
  'zinseszins-linear': { label: 'Zinseszins wie einfachen Zins gerechnet', topics: ['Zinsen'] },
  // Daten (#1189)
  'skala-falsch': { label: 'Skalenschritt im Diagramm falsch gelesen', topics: ['Daten'] },
  'symbol-gezaehlt': { label: 'Bilddiagramm: Symbole statt Werte gezählt', topics: ['Daten'] },
  'kreis-100-statt-360': { label: 'Kreisdiagramm mit 100° statt 360° gerechnet', topics: ['Daten'] },
  'anzahl-falsch': { label: 'Mittelwert durch die falsche Anzahl geteilt', topics: ['Daten'] },
  'median-gerade-anzahl': { label: 'Median bei gerader Anzahl ohne Mitte der beiden mittleren Werte', topics: ['Daten'] },
  // Grundschule Klasse 1 (#1205–#1215)
  'plus-statt-minus': { label: 'Addiert statt subtrahiert', topics: ['Rechnen'] },
  'minus-statt-plus': { label: 'Subtrahiert statt addiert', topics: ['Rechnen'] },
  'ganzes-statt-teil': { label: 'Beim Ergänzen das Ganze statt des fehlenden Teils genannt', topics: ['Rechnen'] },
  'null-falsch': { label: 'Mit der Null falsch gerechnet (7 − 0 = 0 oder 7 − 7 = 7)', topics: ['Rechnen'] },
  'zehner-als-einer': { label: 'Zehner als Einer gezählt (+10 als +1)', topics: ['Zahlen'] },
  'zehner-vergessen': { label: 'Zehner vergessen (13 + 4 = 7)', topics: ['Rechnen'] },
  'zehner-doppelt': { label: 'Zehner doppelt gezählt (13 + 4 = 27)', topics: ['Rechnen'] },
  'vorgaenger-nachfolger': { label: 'Vorgänger und Nachfolger verwechselt', topics: ['Zahlen'] },
  'zahlenstrahl-versetzt': { label: 'Am Zahlenstrahl um einen Strich versetzt abgelesen', topics: ['Zahlen'] },
  'nur-einer-verglichen': { label: 'Beim Vergleichen nur die Einer beachtet', topics: ['Zahlen'] },
  'groesser-kleiner': { label: 'Größer und kleiner verwechselt', topics: ['Zahlen'] },
  'richtung-verwechselt': { label: 'In die falsche Richtung gezählt oder gerechnet (vorwärts statt rückwärts, früher statt später)', topics: ['Zahlen'] },
  'schritt-falsch': { label: 'Schrittweite beim Zählen nicht beachtet', topics: ['Zahlen'] },
  'einerschritt': { label: 'In Einerschritten statt Zweierschritten weitergezählt', topics: ['Zahlen'] },
  'doppelt-plus-2': { label: 'Das Doppelte als plus 2 gerechnet', topics: ['Rechnen'] },
  'nicht-verdoppelt': { label: 'Nicht verdoppelt (nur eine Hälfte gezählt)', topics: ['Rechnen'] },
  'haelfte-minus-2': { label: 'Die Hälfte als minus 2 gerechnet', topics: ['Rechnen'] },
  'doppelt-statt-haelfte': { label: 'Verdoppelt statt halbiert', topics: ['Rechnen'] },
  'zehner-nicht-halbiert': { label: 'Nur die Einer halbiert, den Zehner nicht (Hälfte von 16 = 13)', topics: ['Rechnen'] },
  'nicht-ausgeglichen': { label: 'Beim Fast-Verdoppeln die 1 nicht dazugezählt', topics: ['Rechnen'] },
  'ausgleich-vergessen': { label: 'Ergebnis der Hilfsaufgabe übernommen, Ausgleich vergessen', topics: ['Rechnen'] },
  'ausgleich-falsch': { label: 'In die falsche Richtung ausgeglichen (15 − 9 = 15 − 10 − 1)', topics: ['Rechnen'] },
  'falsch-zerlegt': { label: 'Beim Zerlegen bis zur 10 die Teile vertauscht', topics: ['Rechnen'] },
  'teil-wiederholt': { label: 'Beim Zerlegen denselben Teil noch einmal abgezogen (13 − 3 − 3)', topics: ['Rechnen'] },
  'ergebnis-statt-teil': { label: 'Endergebnis statt des gefragten Zwischenschritts angegeben', topics: ['Rechnen'] },
  'teil-verwechselt': { label: 'In der Aufgabenfamilie den falschen Teil als Ergebnis genommen', topics: ['Rechnen'] },
  'ergebnis-uebernommen': { label: 'Ergebnis der bekannten oder vorigen Aufgabe übernommen', topics: ['Rechnen'] },
  'unten-addiert': { label: 'Zahlenmauer: alle unteren Steine zusammengezählt', topics: ['Rechnen'] },
  'differenz-statt-summe': { label: 'Zahlenmauer: Unterschied statt Summe gebildet', topics: ['Rechnen'] },
  'falsches-nachbarfeld': { label: 'Rechendreieck: falsche Nachbarfelder addiert', topics: ['Rechnen'] },
  'gleich-als-ergibt': { label: '„=“ als „ergibt“ gelesen (Ergebnis einer Seite eingesetzt)', topics: ['Gleichungen'] },
  'rechenkette': { label: 'Über das Gleichheitszeichen weitergerechnet (5 + 3 = 8 + 2 = 10)', topics: ['Gleichungen'] },
  'ungleich-als-gleich': { label: '„<“ wie „=“ behandelt', topics: ['Gleichungen'] },
  'schluesselwort': { label: 'Signalwort wörtlich genommen („weniger“ ⇒ minus)', topics: ['Sachrechnen'] },
  'alle-zahlen': { label: 'Mit allen Zahlen im Text gerechnet', topics: ['Sachrechnen'] },
  'zahl-abgeschrieben': { label: 'Eine Zahl aus dem Text als Antwort abgeschrieben', topics: ['Sachrechnen'] },
  'frage-verwechselt': { label: 'Eine Zahl aus der Aufgabe genannt statt das Gefragte berechnet', topics: ['Sachrechnen'] },
  'moeglichkeit-vergessen': { label: 'Beim Auflisten Möglichkeiten vergessen', topics: ['Kombinatorik'] },
  'doppelt-gezaehlt': { label: 'Gleiche Möglichkeit doppelt gezählt', topics: ['Kombinatorik'] },
  'reihenfolge-falsch': { label: 'Reihenfolge beachtet, obwohl egal (oder umgekehrt)', topics: ['Kombinatorik'] },
  'links-rechts': { label: 'Rechts und links vertauscht', topics: ['Geometrie'] },
  'formen-gezaehlt': { label: 'Formen statt ihrer Ecken, Seiten oder Würfel gezählt', topics: ['Geometrie'] },
  'dreieck-viereck': { label: 'Ecken von Dreieck und Viereck verwechselt', topics: ['Geometrie'] },
  'zwischen-mitgezaehlt': { label: 'Bei „zwischen“ die beiden Ränder mitgezählt', topics: ['Geometrie'] },
  'stelle-statt-schritte': { label: 'Zielstelle statt Anzahl der Schritte angegeben', topics: ['Geometrie'] },
  'muster-abstand': { label: 'Muster ohne den richtigen Abstand fortgesetzt', topics: ['Geometrie'] },
  'rechts-oben-verwechselt': { label: 'Schritte nach rechts und nach oben verwechselt', topics: ['Geometrie'] },
  'ganzer-weg': { label: 'Ganzen Weg statt nur einer Richtung gezählt', topics: ['Geometrie'] },
  'ergaenzt-bis-6': { label: 'Gegenüberliegende Würfelseite bis 6 statt bis 7 ergänzt', topics: ['Körper'] },
  'oben-statt-unten': { label: 'Sichtbare statt verdeckte Würfelseite genannt', topics: ['Körper'] },
  'anzahl-wert-verwechselt': { label: 'Anzahl der Münzen und Scheine mit ihrem Wert verwechselt', topics: ['Geld'] },
  'zwei-als-eins': { label: '2-€- bzw. 2-ct-Münze nur als 1 gezählt', topics: ['Geld'] },
  'euro-cent-vermischt': { label: 'Euro und Cent zusammengezählt (2 € + 50 ct = 52 €)', topics: ['Geld'] },
  'euro-cent-verwechselt': { label: 'Euro und Cent verwechselt', topics: ['Geld'] },
  'betrag-statt-unterschied': { label: 'Preis bzw. vorhandenen Betrag statt Rückgeld oder Fehlbetrag genannt', topics: ['Geld'] },
  'nicht-groesste-muenze': { label: 'Nicht die größte passende Münze genommen (2 € als zwei 1-€-Münzen)', topics: ['Geld'] },
  'zeiger-vertauscht': { label: 'Großen und kleinen Zeiger vertauscht', topics: ['Größen'] },
  'nachmittag-vergessen': { label: 'Nachmittags 12 Stunden nicht dazugezählt', topics: ['Größen'] },
  'woche-fuenf-tage': { label: 'Woche mit 5 Tagen (Schulwoche) gerechnet', topics: ['Größen'] },
  'fuenferbuendel-sechs': { label: 'Fünferbündel der Strichliste als 6 gezählt (Querstrich extra)', topics: ['Daten'] },
  'querstrich-vergessen': { label: 'Querstrich im Fünferbündel nicht mitgezählt (Bündel als 4)', topics: ['Daten'] },
  'saeule-verwechselt': { label: 'Falsche Säule oder Zeile abgelesen', topics: ['Daten'] },
  'wert-vergessen': { label: 'Einen Wert beim Zusammenzählen vergessen', topics: ['Daten'] },
  // Grundschule Klasse 2 und 3 (#1221–#1230, #1242, #1243)
  'zwischenstein-genannt': { label: 'Zahlenmauer: einen Stein der mittleren Reihe statt des Decksteins genannt', topics: ['Rechnen'] },
  'mitte-zu-leicht': { label: 'Zahlenmauer: mittlere Grundsteine zu selten gezählt', topics: ['Rechnen'] },
  'gewicht-vergessen': { label: 'Zahlenmauer: Änderung eines Grundsteins ohne seine Gewichtung übertragen', topics: ['Rechnen'] },
  'aussen-zu-schwer': { label: 'Zahlenmauer: äußeren Grundstein doppelt gewichtet', topics: ['Rechnen'] },
  'gegensinnig': { label: 'Minusaufgabe: beide Zahlen gegensinnig statt gleichsinnig verändert (50 − 20 = 55 − 15)', topics: ['Gleichungen'] },
  'null-ergibt-faktor': { label: 'Mal 0 als die Zahl selbst gerechnet (0 · 5 = 5)', topics: ['Einmaleins'] },
  'eins-ergibt-eins': { label: 'Mal 1 als 1 gerechnet (1 · 7 = 1)', topics: ['Einmaleins'] },
  'reihe-verwechselt': { label: 'Mit der falschen bzw. benachbarten Reihe gerechnet', topics: ['Einmaleins'] },
  'faktoren-verwechselt': { label: 'Anzahl und gleicher Summand verwechselt', topics: ['Einmaleins'] },
  'ergebnis-statt-faktor': { label: 'Das Ergebnis statt des gesuchten Faktors genannt', topics: ['Einmaleins'] },
  'nur-einer-verdoppelt': { label: 'Beim Verdoppeln nur die Einer verdoppelt, die Zehner nicht', topics: ['Einmaleins'] },
  'halbieren-stellenweise': { label: 'Zehner und Einer einzeln halbiert, ungeraden Zehner nicht beachtet', topics: ['Einmaleins'] },
  'falscher-faktor': { label: 'Bei der Nachbaraufgabe den falschen Faktor angesetzt', topics: ['Einmaleins'] },
  'reihe-uebersprungen': { label: 'In der Reihe eine Zahl übersprungen', topics: ['Einmaleins'] },
  'neunertrick-falsch': { label: '9er-Trick falsch abgezogen (10 · b − 1 statt 10 · b − b)', topics: ['Einmaleins'] },
  'zu-wenig-verdoppelt': { label: 'Bei 4er- oder 8er-Reihe zu selten verdoppelt', topics: ['Einmaleins'] },
  'minus-statt-geteilt': { label: 'Subtrahiert statt dividiert', topics: ['Division'] },
  'geteilt-vertauscht': { label: 'Dividend und Divisor vertauscht (Teiler als Ergebnis genommen)', topics: ['Division'] },
  'rest-quotient-vertauscht': { label: 'Rest und Ergebnis vertauscht', topics: ['Division'] },
  'rest-ergaenzt': { label: 'Bis zum nächsten Vielfachen ergänzt statt den Rest bestimmt', topics: ['Division'] },
  'rest-aufgerundet': { label: 'Angebrochene Gruppe als volle Gruppe mitgezählt', topics: ['Division'] },
  'rest-vergessen': { label: 'Bei der Probe den Rest nicht dazugezählt', topics: ['Division'] },
  'ende-abgelesen': { label: 'Am Lineal nur das Ende abgelesen (Anfang nicht bei 0)', topics: ['Größen'] },
  'einheiten-vermischt': { label: 'Meter- und Zentimeterzahl als Zahlen zusammengezählt (1 m 35 cm = 36)', topics: ['Größen'] },
  'zahlen-nebeneinander': { label: 'Meter und Zentimeter nebeneinandergeschrieben (1 m 5 cm = 15 cm)', topics: ['Größen'] },
  'halb-naechste-stunde': { label: 'Bei „halb vier“ 4:30 statt 3:30 genommen', topics: ['Größen'] },
  'viertel-verwechselt': { label: 'Viertel nach und Viertel vor verwechselt', topics: ['Größen'] },
  'minuten-zahl-abgelesen': { label: 'Zahl am Minutenzeiger statt der Minuten genannt (4 statt 20)', topics: ['Größen'] },
  'stundenzeiger-aufgerundet': { label: 'Stundenzeiger kurz vor der vollen Stunde als nächste Stunde gelesen', topics: ['Größen'] },
  'minuten-nicht-ergaenzt': { label: 'Minuten seit der vollen Stunde statt bis zur nächsten genannt', topics: ['Größen'] },
  'zwoelf-nicht-abgezogen': { label: 'Bei der 24-Stunden-Zählung 12 nicht abgezogen', topics: ['Größen'] },
  'zehn-statt-zwoelf': { label: 'Bei der 24-Stunden-Zählung 10 statt 12 abgezogen', topics: ['Größen'] },
  'minuten-stunden-zehn': { label: 'Minuten durch 10 statt durch 60 geteilt', topics: ['Größen'] },
  'halbe-stunden-gezaehlt': { label: 'Halbe Stunden statt Stunden gezählt', topics: ['Größen'] },
  'zeitspanne-stunde-daneben': { label: 'Zeitspanne um eine Stunde zu lang oder zu kurz', topics: ['Größen'] },
  'halbe-stunde-vergessen': { label: 'Bei der Zeitspanne die halbe Stunde vergessen', topics: ['Größen'] },
  'heute-mitgezaehlt': { label: 'Beim Zählen der restlichen Tage den heutigen Tag mitgezählt', topics: ['Größen'] },
  'wochen-als-tage': { label: 'Wochen wie Tage gerechnet (Datum plus Wochenzahl)', topics: ['Größen'] },
  'wuerfel-rollt': { label: 'Würfel für rollend gehalten', topics: ['Körper'] },
  'alle-gezaehlt': { label: 'Alle Körper gezählt statt nur die passenden', topics: ['Körper'] },
  'flaechen-kanten-ecken': { label: 'Flächen, Kanten und Ecken verwechselt', topics: ['Körper'] },
  'vorne-hinten': { label: 'Vorne und hinten im Bauplan vertauscht', topics: ['Körper'] },
  'verdeckte-nicht-gezaehlt': { label: 'Verdeckte Würfel nicht mitgezählt', topics: ['Körper'] },
  'alle-wuerfel-gezaehlt': { label: 'Alle Würfel gezählt statt nur die sichtbaren Quadrate', topics: ['Körper'] },
  'nur-vordere-reihe': { label: 'Nur die vordere Reihe gezählt, Türme dahinter vergessen', topics: ['Körper'] },
  'hoechster-turm': { label: 'Nur den höchsten Turm statt aller Würfel gezählt', topics: ['Körper'] },
  'gesamt-statt-rest': { label: 'Gesamtzahl genannt statt des Fehlenden', topics: ['Rechnen'] },
  'gleiche-zahl': { label: 'Gegenüber dieselbe Augenzahl genannt', topics: ['Körper'] },
  'netz-falsch': { label: 'Würfelnetz falsch beurteilt (ja und nein verwechselt)', topics: ['Körper'] },
  'verschoben-statt-gespiegelt': { label: 'Verschoben statt gespiegelt', topics: ['Geometrie'] },
  'reihe-vergessen': { label: 'Eine Reihe beim Zählen oder Spiegeln vergessen', topics: ['Geometrie'] },
  'nur-eine-reihe': { label: 'Nur eine Reihe gezählt', topics: ['Geometrie'] },
  'halbe-als-ganze': { label: 'Halbe Kästchen als ganze gezählt', topics: ['Geometrie'] },
  'halbe-vergessen': { label: 'Halbe Kästchen nicht mitgezählt', topics: ['Geometrie'] },
  'nachbarseite-genommen': { label: 'Nachbarseite statt gegenüberliegender Seite genommen', topics: ['Geometrie'] },
  'winkel-nicht-alle': { label: 'Nur zwei der vier rechten Winkel gezählt', topics: ['Geometrie'] },
  'nur-einmal-verdoppelt': { label: 'Beim zweimal gefalteten Blatt nur einmal verdoppelt', topics: ['Geometrie'] },
  'quadrat-nicht-rechteck': { label: 'Quadrat nicht als Rechteck mitgezählt', topics: ['Geometrie'] },
  'eine-achse-je-figur': { label: 'Nur eine Spiegelachse je Figur gezählt', topics: ['Geometrie'] },
  'diagonalachsen-vergessen': { label: 'Schräge Spiegelachsen des Quadrats vergessen', topics: ['Geometrie'] },
  'quadrat-rechteck-vertauscht': { label: 'Spiegelachsen von Quadrat und Rechteck vertauscht (4 und 2)', topics: ['Geometrie'] },
  'x-von-c-genommen': { label: 'Koordinate der falschen Ecke genommen', topics: ['Geometrie'] },
};

export interface CompiledErrorRule {
  id: string;
  label: string;
  expr: Expr;
}

const ID = /^[a-z0-9äöüß][a-z0-9äöüß-]*$/;

/** Name einer Fehlerregel für die Anzeige. */
export const errorRuleLabel = (id: string): string => ERROR_RULES[id]?.label ?? id;

/** Liest das Feld „Fehler“ (je Zeile `kennung = Ausdruck`; Zeilen auch mit „;“ getrennt, außer in Klammern). */
export function parseErrorRules(lines: readonly string[]): CompiledErrorRule[] {
  return lines.map((line) => {
    const m = /^([^=]+)=(.+)$/.exec(line);
    if (!m) throw new MathError(`Fehlerregel ohne „=“: ${line}`);
    const id = m[1]!.trim().toLowerCase();
    if (!ID.test(id)) throw new MathError(`Ungültige Kennung der Fehlerregel „${m[1]!.trim()}“`);
    return { id, label: errorRuleLabel(id), expr: parseExpr(m[2]!) };
  });
}
