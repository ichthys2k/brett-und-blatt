import { Rng } from '../random';
import { taskInstances, type LearnItem, type TaskItem } from './learnItems';

/*
 * Klassenarbeits-Generator (#1903): Aus den Aufgabenvorlagen eines Themas entsteht ein Aufgabenblatt mit Punkten, in zwei Fassungen A und B
 * (gleiche Vorlagen und Punkte, andere Zahlen), dazu ein Lösungsblatt mit Erwartungshorizont. Reine Rechnung: gleicher Startwert ergibt
 * dieselbe Arbeit, nichts wird gespeichert, Noten kommen nicht vor.
 */

export interface ExamOptions {
  /** Anzahl der Aufgaben (1–20). */
  count?: number;
  /** Punkte je Aufgabe (1–10); Standard 3. */
  points?: number;
  /** Eine oder zwei Fassungen (A, B). */
  versions?: 1 | 2;
  /** Nur Aufgaben bis zu dieser Stufe (1–5), sonst alle. */
  maxLevel?: number;
  seed?: string;
}

export interface ExamTask {
  /** Laufende Nummer ab 1. */
  no: number;
  prompt: string;
  /** Bild, z. B. `figur:uhr(3; 45)`. */
  figure?: string;
  /** Antwort-Werkzeug (nur zur Anzeige der Lösung, nicht auf Papier). */
  answer: string;
  points: number;
  /** Erwartungshorizont: Was wie viele Punkte bringt. */
  scheme: { text: string; points: number }[];
  /** Hinweis der Vorlage (Info-Feld), falls vorhanden. */
  note?: string;
}

export interface ExamVersion {
  label: 'A' | 'B';
  tasks: ExamTask[];
  total: number;
}

export interface Exam {
  versions: ExamVersion[];
  /** Zahl der Vorlagen, die zur Auswahl standen. */
  available: number;
}

/** Punkte teilen: Ergebnis 1 P (ab 2 P), der Rest für Ansatz und Rechenweg; ab 4 P getrennt in Ansatz und Rechnung. */
export function examScheme(points: number): { text: string; points: number }[] {
  if (points <= 1) return [{ text: 'richtiges Ergebnis', points }];
  if (points === 2) return [{ text: 'richtiger Ansatz bzw. Rechenweg', points: 1 }, { text: 'richtiges Ergebnis', points: 1 }];
  const rest = points - 1;
  const approach = Math.ceil(rest / 2);
  return [
    { text: 'richtiger Ansatz', points: approach },
    { text: 'Rechenweg nachvollziehbar', points: rest - approach },
    { text: 'richtiges Ergebnis', points: 1 },
  ];
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(n)));

/** `null`, wenn der Stoff keine Aufgabenvorlagen hat. */
export function buildExam(items: readonly LearnItem[], options: ExamOptions = {}): Exam | null {
  const points = clamp(options.points ?? 3, 1, 10);
  const versions = options.versions === 1 ? 1 : 2;
  const seed = options.seed ?? 'klassenarbeit';
  const maxLevel = options.maxLevel;
  const templates = items.filter((i): i is TaskItem => i.kind === 'task' && (maxLevel === undefined || (i.level ?? 1) <= maxLevel));
  if (templates.length === 0) return null;
  const count = Math.min(clamp(options.count ?? 8, 1, 20), templates.length);
  // Auswahl und Reihenfolge gelten für beide Fassungen; leichte Aufgaben zuerst, wie auf Klassenarbeiten üblich.
  const chosen = Rng.fromSeed(seed, 'auswahl')
    .shuffle(templates)
    .slice(0, count)
    .sort((a, b) => (a.level ?? 1) - (b.level ?? 1));
  const labels = ['A', 'B'] as const;
  const out: ExamVersion[] = [];
  for (let v = 0; v < versions; v++) {
    const rng = Rng.fromSeed(seed, `fassung-${labels[v]}`);
    const tasks: ExamTask[] = [];
    for (const item of chosen) {
      const first = taskInstances(item, rng, 1)[0];
      if (!first) continue;
      const t = first.task;
      tasks.push({
        no: tasks.length + 1,
        prompt: t.prompt,
        ...(t.figure ? { figure: t.figure } : {}),
        answer: t.answer,
        points,
        scheme: examScheme(points),
        ...(item.info ? { note: item.info } : {}),
      });
    }
    out.push({ label: labels[v] as 'A' | 'B', tasks, total: tasks.length * points });
  }
  if (out.every((o) => o.tasks.length === 0)) return null;
  return { versions: out, available: templates.length };
}
