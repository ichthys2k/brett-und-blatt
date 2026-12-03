import { describe, expect, it } from 'vitest';
import { classTaskText } from '../src/lib/classTasks';

describe('Aufgaben der Klasse (#798)', () => {
  const due = new Date(2026, 11, 11, 8, 30).getTime();
  it('zeigt Frist mit Uhrzeit und Hinweis', () => {
    expect(classTaskText({ due, note: 'Stufe 10' }, due - 1000)).toMatch(/^bis .*8:30 Uhr · Stufe 10$/);
  });
  it('Frist um 0 Uhr zählt als ganzer Vortag', () => {
    const midnight = new Date(2026, 11, 12, 0, 0).getTime();
    expect(classTaskText({ due: midnight }, midnight - 1000)).toMatch(/^bis .*11\.12\.$/);
  });
  it('abgelaufene Aufgaben sind so gekennzeichnet', () => {
    expect(classTaskText({ due }, due + 1)).toMatch(/^Abgelaufen \(bis /);
  });
});

import { startClassTask } from '../src/lib/classTasks';

describe('Aufgabe starten (#1178)', () => {
  it('ohne sichtbares Paket gibt es eine Meldung statt eines leeren Spiels', async () => {
    expect(await startClassTask('🍎🍌🍇🍊🍓🥝', undefined, 'treasure-ladder')).toMatch(/nicht in der Klasse/);
  });
});
