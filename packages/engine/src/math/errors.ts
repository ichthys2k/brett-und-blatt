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

/** Der Fehlerkatalog: typische Fehler der Klassen 5–7, nach Thema. */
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
