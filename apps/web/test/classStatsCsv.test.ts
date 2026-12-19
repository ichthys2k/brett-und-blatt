import { describe, expect, it } from 'vitest';
import { classProgressCsv, classTaskCsv, classTrapCsv, csvCell } from '../src/lib/classStatsCsv';
import type { ProgressPayload } from '../src/lib/classLearning';

const payload = (learned: number): ProgressPayload => ({ v: 1, at: 1, packs: [{ id: 'p1', cards: 20, learned, review: 2, due: 3, lapses: 4, answers7: 5, streak: 2, weak: [] }] });

describe('CSV der Klassenauswertung (#1902)', () => {
  it('eine Zeile je Kind und Paket, nach Namen sortiert, mit BOM und Semikolon', () => {
    const csv = classProgressCsv('6c', [{ name: 'Zoe', data: payload(10) }, { name: 'Anna', data: payload(5) }, { name: 'Ohne', data: null }], () => 'Brüche');
    const lines = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe('6c;Anna;Brüche;20;5;25;3;5;4;2');
    expect(lines[2]).toBe('6c;Zoe;Brüche;20;10;50;3;5;4;2');
  });
  it('schützt vor Formeln und maskiert Trennzeichen', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('-x')).toBe("'-x");
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('sag "hi"')).toBe('"sag ""hi"""');
    expect(csvCell(42)).toBe('42');
  });
  it('Kinder ohne lesbaren Stand (keine Zustimmung) kommen nicht vor', () => {
    expect(classProgressCsv('6c', [{ name: 'Ohne', data: null }], () => 'x').trim().split('\r\n')).toHaveLength(1);
  });
});

describe('CSV der Klassenaufgaben (#1902)', () => {
  it('eine Zeile je Kind und Aufgabe mit Ziel und Erreicht', () => {
    const data = (n: number): ProgressPayload => ({ v: 1, at: 1, packs: [], tasks: [['t1', n]] });
    const csv = classTaskCsv('6c', [{ name: 'Zoe', data: data(12) }, { name: 'Anna', data: data(3) }, { name: 'Ohne', data: null }], [{ id: 't1', title: 'Brüche', count: 10 }]);
    const lines = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(lines).toEqual(['Klasse;Kind;Aufgabe;Richtige Antworten;Ziel;Erreicht', '6c;Anna;Brüche;3;10;nein', '6c;Zoe;Brüche;12;10;ja']);
  });
});

describe('CSV der Fehlerarten (#1902)', () => {
  it('eine Zeile je Kind und Fehlerart mit Klartextnamen', () => {
    const data: ProgressPayload = { v: 1, at: 1, packs: [], traps: [['vorzeichen', 5]] };
    const csv = classTrapCsv('6c', [{ name: 'Zoe', data }, { name: 'Ohne', data: null }], (r) => `Name ${r}`);
    expect(csv.replace('\uFEFF', '').trim().split('\r\n')).toEqual(['Klasse;Kind;Fehlerart;Anzahl', '6c;Zoe;Name vorzeichen;5']);
  });
});
