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
