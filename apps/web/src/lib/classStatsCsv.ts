import type { ProgressPayload } from './classLearning';

/*
 * CSV der Klassenauswertung (#1902): eine Zeile je Kind und Paket, dazu die schwersten Karten der Klasse. Gerechnet wird nur aus den Ständen,
 * die die Leitung ohnehin entschlüsseln darf (Einwilligung je Kind, Ende-zu-Ende verschlüsselt); es entstehen keine neuen Daten und nichts
 * geht an den Server. Trennzeichen Semikolon und BOM, damit deutsches Excel die Datei richtig öffnet. Zellen, die mit =, +, -, @ oder
 * einem Tabulator beginnen, bekommen ein Hochkomma vorangestellt (Schutz vor Formeln aus Kindernamen).
 */

export interface CsvMember {
  name: string;
  data: ProgressPayload | null;
}

const BOM = '\uFEFF';

export function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const line = (cells: readonly (string | number)[]) => cells.map(csvCell).join(';');

/** Je Kind und Paket eine Zeile: Erledigungsgrad (gelernte Karten in %), Fälliges, Antworten der letzten 7 Tage, Vergessen. */
export function classProgressCsv(className: string, members: readonly CsvMember[], packName: (id: string) => string): string {
  const rows: string[] = [line(['Klasse', 'Kind', 'Paket', 'Karten', 'Gelernt', 'Gelernt in %', 'Fällig', 'Antworten 7 Tage', 'Vergessen', 'Tage in Folge'])];
  for (const m of [...members].sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
    if (!m.data) continue;
    for (const p of m.data.packs) {
      rows.push(line([className, m.name, packName(p.id), p.cards, p.learned, p.cards > 0 ? Math.round((p.learned / p.cards) * 100) : 0, p.due, p.answers7, p.lapses, p.streak]));
    }
  }
  return BOM + rows.join('\r\n') + '\r\n';
}

/** Je Kind und Klassenaufgabe eine Zeile: richtige Antworten seit Freischaltung, Ziel und ob es erreicht ist (#1902). */
export function classTaskCsv(className: string, members: readonly CsvMember[], tasks: readonly { id: string; title: string; count?: number }[]): string {
  const rows: string[] = [line(['Klasse', 'Kind', 'Aufgabe', 'Richtige Antworten', 'Ziel', 'Erreicht'])];
  for (const m of [...members].sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
    if (!m.data?.tasks) continue;
    for (const task of tasks) {
      const entry = m.data.tasks.find(([id]) => id === task.id);
      if (!entry) continue;
      rows.push(line([className, m.name, task.title, entry[1], task.count ?? '', task.count ? (entry[1] >= task.count ? 'ja' : 'nein') : '']));
    }
  }
  return BOM + rows.join('\r\n') + '\r\n';
}

/** Je Kind und Fehlerart eine Zeile mit dem Namen der Fehlerart und der Anzahl (#1902). */
export function classTrapCsv(className: string, members: readonly CsvMember[], ruleLabel: (rule: string) => string): string {
  const rows: string[] = [line(['Klasse', 'Kind', 'Fehlerart', 'Anzahl'])];
  for (const m of [...members].sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
    for (const [rule, n] of m.data?.traps ?? []) rows.push(line([className, m.name, ruleLabel(rule), n]));
  }
  return BOM + rows.join('\r\n') + '\r\n';
}
