import { describe, expect, it } from 'vitest';
import { classTaskLocked, classTaskText } from '../src/lib/classTaskText';

describe('Text der Klassenaufgabe (#1901)', () => {
  const now = new Date(2026, 11, 1, 8, 0).getTime();
  const due = new Date(2026, 11, 8, 0, 0).getTime();
  it('zeigt Freischaltung, Anzahl, Niveau und Hinweissperre', () => {
    const text = classTaskText({ due, from: new Date(2026, 11, 3).getTime(), count: 20, level: 'm', hints: false, note: 'Brüche' }, now);
    expect(text).toContain('ab ');
    expect(text).toContain('20 Aufgaben');
    expect(text).toContain('Niveau mittel');
    expect(text).toContain('ohne Hinweise');
    expect(text.endsWith('Brüche')).toBe(true);
  });
  it('einfache Aufgabe bleibt wie bisher', () => {
    expect(classTaskText({ due }, now)).toMatch(/^bis /);
    expect(classTaskText({ due: now - 1 }, now)).toMatch(/^Abgelaufen/);
  });
  it('gesperrt nur vor der Freischaltung', () => {
    expect(classTaskLocked({}, now)).toBe(false);
    expect(classTaskLocked({ from: now + 1 }, now)).toBe(true);
    expect(classTaskLocked({ from: now - 1 }, now)).toBe(false);
  });
});
