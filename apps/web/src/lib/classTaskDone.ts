/*
 * „Erledigt“-Haken der Kinder für Aufgaben der Klasse (#1901). Bleibt allein auf diesem Gerät (localStorage); an die Klasse geht nichts.
 * Die Auswertung je Kind ist eine eigene, verschlüsselte Phase hinter dem Schalter `auswertung` (#1902).
 */
const KEY = 'brett-und-blatt:aufgaben-erledigt';

function read(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, number>) : {};
  } catch {
    return {};
  }
}

const id = (code: string, task: string) => `${code}:${task}`;

export function isTaskDone(code: string, task: string): boolean {
  return typeof read()[id(code, task)] === 'number';
}

export function setTaskDone(code: string, task: string, done: boolean, now = Date.now()): void {
  const all = read();
  if (done) all[id(code, task)] = now;
  else delete all[id(code, task)];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Speicher voll oder gesperrt: der Haken geht dann nur nicht verloren-sicher, nichts weiter.
  }
}
