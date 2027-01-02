import type { ReactNode } from 'react';
import type { Level } from '../../lib/faltAufgaben';

export type Chapter = 'Körper' | 'Dezimalzahlen' | 'Prozente';

export interface LearnModule {
  /** Steht in geteilten Links und im gespeicherten Stand: nie ändern. Nur Kleinbuchstaben, Ziffern, Bindestrich. */
  id: string;
  chapter: Chapter;
  title: string;
  /** Ein Satz, was man dabei übt. */
  text: string;
  /** So viele richtige Lösungen, dann gilt das Modul als geschafft. */
  goal: number;
  /** Kurzer Merksatz oder Anleitung über der Aufgabe. */
  intro?: ReactNode;
  /** Die Aufgabe selbst. Nach jeder richtigen Lösung genau einmal `onSolved` rufen; die nächste Aufgabe stellt sie selbst. */
  render: (level: Level, onSolved: () => void) => ReactNode;
}
