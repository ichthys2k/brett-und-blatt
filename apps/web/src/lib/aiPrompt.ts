/* Vorlage für KI-Werkzeuge, die Karteikarten zum Anki-Import erzeugen (#101); seit #696 hier statt in `screens/AnkiText.tsx`. */

export const AI_PROMPT = `Erzeuge 20 Karteikarten zum Thema „…“ für den Import in Anki.
Ausgabe: nur die Liste, eine Karte je Zeile, Vorderseite und Rückseite mit einem Tabulator getrennt.
Keine Kopfzeile, keine Nummerierung, kein Text davor oder danach.
Zeilenumbrüche innerhalb einer Karte als <br>. Nutze für Fettdruck <b>…</b>.`;
