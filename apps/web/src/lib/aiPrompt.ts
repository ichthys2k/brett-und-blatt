import { ERROR_RULES, FIGURE_HELP, ZONE_BOARDS } from '@brett-und-blatt/engine';

/* Vorlage für KI-Werkzeuge, die Karteikarten zum Anki-Import erzeugen (#101); seit #696 hier statt in `screens/AnkiText.tsx`. */

export const AI_PROMPT = `Erzeuge 20 Karteikarten zum Thema „…“ für den Import in Anki.
Ausgabe: nur die Liste, eine Karte je Zeile, Vorderseite und Rückseite mit einem Tabulator getrennt.
Keine Kopfzeile, keine Nummerierung, kein Text davor oder danach.
Zeilenumbrüche innerhalb einer Karte als <br>. Nutze für Fettdruck <b>…</b>.`;

/**
 * Vorlagen je Lernart für den Lernen-Hub (#794): Die KI schreibt Zeilen im Spaltenformat des passenden Notiztyps (Tabulator zwischen den
 * Feldern), die sich unter „Tabelle einfügen“ einlesen lassen. Die Lehrkraft prüft die Fragen selbst.
 */
export const AI_LEARN_PROMPTS: Readonly<Record<'choice' | 'estimate' | 'event' | 'term' | 'pair' | 'cloze' | 'task', { label: string; notetype: string; prompt: string }>> = {
  choice: {
    label: 'Quizfragen',
    notetype: 'Brett & Blatt: Quizfrage',
    prompt: `Erzeuge 20 Quizfragen zum Thema „…“ für Klasse … .
Ausgabe: nur die Liste, eine Frage je Zeile, die Spalten mit einem Tabulator getrennt:
Frage, richtige Antwort, falsche Antwort 1, falsche Antwort 2, falsche Antwort 3, kurze Erklärung (ein Satz), Quelle (Link oder leer), Bild (leer), Stufe 1–5 (1 sehr leicht, 5 sehr schwer).
Die falschen Antworten sollen glaubwürdig und von gleicher Art sein wie die richtige. Keine Kopfzeile, keine Nummerierung, kein Text davor oder danach.`,
  },
  estimate: {
    label: 'Schätzfragen',
    notetype: 'Brett & Blatt: Schätzfrage',
    prompt: `Erzeuge 15 Schätzfragen zum Thema „…“ mit genau bekannter Zahl als Antwort.
Ausgabe: nur die Liste, eine Frage je Zeile, die Spalten mit einem Tabulator getrennt:
Frage, Zahl (ganze Zahl ohne Tausenderpunkt), Einheit, kleinster sinnvoller Schätzwert, größter sinnvoller Schätzwert, kurze Erklärung, Quelle.
Keine Kopfzeile, keine Nummerierung, kein Text davor oder danach.`,
  },
  event: {
    label: 'Ereignisse mit Jahr',
    notetype: 'Brett & Blatt: Ereignis',
    prompt: `Erzeuge 20 Ereignisse zum Thema „…“ mit gesichertem Jahr.
Ausgabe: nur die Liste, ein Ereignis je Zeile, die Spalten mit einem Tabulator getrennt:
Ereignis (kurz), Jahr (vor Christus negativ), Rang (leer), Reihe (Oberthema, z. B. „Antike“), kurze Erklärung, Quelle.
Keine Kopfzeile, keine Nummerierung, kein Text davor oder danach.`,
  },
  term: {
    label: 'Begriffe',
    notetype: 'Brett & Blatt: Begriff',
    prompt: `Erzeuge 20 Fachbegriffe zum Thema „…“ für Klasse … .
Ausgabe: nur die Liste, ein Begriff je Zeile, die Spalten mit einem Tabulator getrennt:
Begriff, Erklärung in einem Satz (ohne den Begriff selbst), fünf naheliegende Wörter mit <br> getrennt, zwei Umschreibungen mit <br> getrennt, Emoji (oder leer), andere Schreibweisen (oder leer).
Keine Kopfzeile, keine Nummerierung, kein Text davor oder danach.`,
  },
  cloze: {
    label: 'Merkkästen',
    notetype: 'Brett & Blatt: Merkkasten',
    prompt: `Erzeuge die wichtigsten Merkkästen (Regeln, Definitionen, Merksätze) zum Thema „…“ für Klasse … , in eigenen Worten.
Ausgabe: nur die Liste, ein Merkkasten je Zeile, die Spalten mit einem Tabulator getrennt:
Merksatz mit 2–4 Lücken in Anki-Schreibweise {{c1::…}}, {{c2::…}} (Lücken auf Fachbegriffe und Kernaussagen, je Lücke höchstens drei Wörter), Titel (kurz), ein Beispiel, Bild (leer), Quelle (z. B. Buchseite oder leer).
Formeln als \\(…\\). Keine Kopfzeile, keine Nummerierung, kein Text davor oder danach.`,
  },
  task: {
    label: 'Aufgabenvorlagen (Mathe)',
    notetype: 'Brett & Blatt: Aufgabenvorlage',
    prompt: `Erzeuge 10 Aufgabenvorlagen für Mathe zum Thema „…“ für Klasse … . Aus jeder Vorlage entstehen Aufgaben mit immer neuen Zahlen.
Ausgabe: nur die Liste, eine Vorlage je Zeile, die Spalten mit einem Tabulator getrennt:
Vorlage (Aufgabentext mit Platzhaltern in geschweiften Klammern, z. B. {a}/{n} + {b}/{n}), Variablen (z. B. a: 1..9; b: 1..9; n: 3..12 oder p: 10|20|25|50), Lösung als Rechenausdruck mit den Variablen (z. B. (a+b)/n), Format (leer, bruch, gemischt, dezimal oder prozent), Bedingungen (z. B. a+b < n; ggT(a+b; n) = 1, oder leer), Fehler (typische Fehler als kennung = Ausdruck, mit ; getrennt, z. B. nenner-addiert = (a+b)/(2*n); Kennungen möglichst aus: ${Object.keys(ERROR_RULES).join(', ')}), Erklärung in einem Satz, Stufe 1–5, Thema, zwei leere Spalten (Beispiel und Beispiel-Lösung rechnet Brett & Blatt selbst aus), Bild (optional, nur wenn ein Bild die Aufgabe trägt; Werte mit ; getrennt, auch Rechenausdrücke mit den Variablen, z. B. uhr(h; m) oder bruchstreifen(z; n); erlaubt: ${FIGURE_HELP.filter((f) => !Object.hasOwn(ZONE_BOARDS, f.name)).map((f) => f.usage.split(' – ')[0]).join(', ')}).
Rechenzeichen im Aufgabentext: + − · : . Keine Kopfzeile, keine Nummerierung, kein Text davor oder danach.`,
  },
  pair: {
    label: 'Paare',
    notetype: 'Einfach',
    prompt: AI_PROMPT,
  },
};
