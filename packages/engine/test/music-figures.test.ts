import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  answerToolError, answerToolResult, checkTypedAnswer, compileTemplate, deriveItems, figureAlt, figureFileName, figureFromFileName, figureMediaSvg, figureSvg, instantiate, isMusicFigure, keyName, MUSIC_FIGURES, fitToDisplay, parseAnswerTool, parseFigure, Rng, soundOf, templateProblem, trapAnswers,
  type ChoiceItem, type TaskItem, type TaskTemplateSource,
} from '../src';
import { MUSIC_FORMATS, musicText } from '../src/music/formats';

const rng = (s = 'm') => Rng.fromSeed(s, 'musik');
const seconds = (code: string) => soundOf(code)!.map((n) => [Math.round(n.frequency), Math.round(n.start * 100) / 100] as const);

describe('Musikfiguren (#2006): Aufrufe', () => {
  it('Wörter und Zahlen sind gleichwertig, im Code, im Dateinamen und bei hoeren(…)', () => {
    expect(parseFigure('figur:noten(violin; c1; fis1; b0)')).toEqual({ name: 'noten', args: [1, 0, 3.1, -1.1] });
    expect(figureFromFileName('figur-noten-violin-c1-fis1-b0.svg')).toBe('figur:noten(1; 0; 3.1; -1.1)');
    expect(figureFromFileName('figur-noten-1-0-3p1-m1p1.svg')).toBe('figur:noten(1; 0; 3.1; -1.1)');
    expect(figureFileName('figur:noten(violin; c1; b0)')).toBe('figur-noten-1-0-m1p1.svg');
    expect(parseFigure('figur:hoeren(intervall(c1; g1))')).toEqual({ name: 'hoeren', args: [5, 0, 4] });
    expect(figureFromFileName('figur-hoeren-intervall-c1-g1.svg')).toBe('figur:hoeren(5; 0; 4)');
    expect(figureMediaSvg('figur-hoeren-intervall-c1-g1.svg')).toContain('<svg');
    expect(parseFigure('figur:takt(3; 4; punktierteviertel; achtelpause; luecke)')!.args).toEqual([3, 4, 4.5, -8, 0]);
    // „f“ ist bei zeichen forte, sonst ein Ton
    expect(parseFigure('figur:zeichen(f)')!.args).toEqual([5]);
    expect(parseFigure('figur:klaviatur(f)')!.args).toEqual([3]);
    expect(parseFigure('figur:klaviatur()')!.args).toEqual([]);
  });
  it('weist Unsinn ab', () => {
    for (const bad of ['noten(violin)', 'noten(3; c1)', 'noten(violin; x1)', 'noten(violin; cm1)', 'noten(bass; c3)', 'noten(1; 0.5)', 'wert(3)', 'wert(luecke)', 'takt(3; 4; ganze)', 'takt(3; 5; viertel)', 'takt(4; 4; viertel; ganze)', 'tonleiter(c1; lydisch)', 'intervall(c1)', 'akkord(c1; dur; 3)', 'kadenz(c1; blues)', 'tonart(8)', 'tonart(1.5)', 'klaviatur(cm1; c3)', 'quintenzirkel(7)', 'quintenzirkel(ohne; durname)', 'zeichen(x)', 'tempo(20)', 'form(a)', 'form(a; x)', 'satz(4)', 'naturton(13)', 'hoeren(tonart(2))', 'hoeren(uhr(3; 0))', 'hoeren(hoeren(noten(violin; c1)))', 'hoeren(wert(viertelpause))', 'stumm(noten(violin))'])
      expect(parseFigure(`figur:${bad}`), bad).toBeNull();
  });
  it('kein Bild nutzt Musikzeichen aus Unicode oder fremden Text', () => {
    for (const code of ['noten(violin; fis1; b1)', 'takt(4; 4; ganze)', 'tonart(-7)', 'quintenzirkel()', 'zeichen(kreuz)', 'zeichen(violinschluessel)', 'tempo(90)', 'satz(polyfon)']) expect(figureSvg(`figur:${code}`), code).not.toMatch(/[\u2669-\u266f]|\ud834/);
  });
  it('der Alternativtext verrät die Lösung nicht', () => {
    expect(figureAlt('figur:noten(violin; g1; fis1)')).toBe('Notensystem mit Violinschlüssel, 2 Noten: auf der zweiten Linie; im ersten Zwischenraum mit Kreuz');
    expect(figureAlt('figur:noten(bass; c1; em1)')).toBe('Notensystem mit Bassschlüssel, 2 Noten: auf der ersten Hilfslinie oben; auf der ersten Hilfslinie unten');
    expect(figureAlt('figur:noten(violin; d1)')).toContain('direkt unter der ersten Linie');
    expect(figureAlt('figur:hoeren(akkord(c1; moll))')).toBe('Hörbeispiel');
    expect(figureAlt('figur:takt(-3; 4; halbe; viertel)')).not.toContain('3/4');
    for (const c of ['akkord(c1; moll)', 'tonleiter(c1; dur)', 'kadenz(c1)', 'intervall(c1; e1)', 'wert(viertel)', 'zeichen(crescendo)', 'quintenzirkel(2; durname)', 'satz(homofon)']) expect(figureAlt(`figur:${c}`), c).not.toMatch(/\bmoll\b|\bdur\b|D-Dur|Terz|Viertel|crescendo|homofon/i);
  });
});

describe('Musikfiguren: Notensatz', () => {
  const stems = (code: string) => [...figureSvg(code)!.matchAll(/<line x1="([\d.-]+)" y1="([\d.-]+)" x2="\1" y2="([\d.-]+)"[^>]*stroke-width="1.2"/g)].map((m) => Math.sign(Number(m[3]) - Number(m[2])));
  it('Hälse: unter der Mittellinie nach oben, ab der Mittellinie nach unten', () => {
    expect(stems('figur:noten(violin; f1; a1; h1; d2)')).toEqual([-1, -1, 1, 1]);
    expect(stems('figur:noten(bass; c0; d0; f0)')).toEqual([-1, 1, 1]);
  });
  const ledgers = (code: string) => (figureSvg(code)!.match(/stroke-width="1.1"/g) ?? []).length;
  it('Hilfslinien', () => {
    expect(ledgers('figur:noten(violin; d1)')).toBe(0);
    expect(ledgers('figur:noten(violin; c1)')).toBe(1);
    expect(ledgers('figur:noten(violin; h0)')).toBe(1);
    expect(ledgers('figur:noten(violin; a0)')).toBe(2);
    expect(ledgers('figur:noten(violin; g2)')).toBe(0);
    expect(ledgers('figur:noten(violin; c3)')).toBe(2);
    expect(ledgers('figur:noten(bass; c1)')).toBe(1);
  });
  it('Balken nur innerhalb der Schlagzeit, einzelne Achtel mit Fähnchen', () => {
    const beams = (code: string) => (figureSvg(code)!.match(/<polygon/g) ?? []).length;
    expect(beams('figur:takt(2; 4; achtel; achtel; achtel; achtel)')).toBe(2);
    expect(beams('figur:takt(6; 8; achtel; achtel; achtel; achtel; achtel; achtel)')).toBe(2);
    expect(beams('figur:takt(2; 4; achtel; viertel; achtel)')).toBe(0);
    expect(beams('figur:takt(1; 4; sechzehntel; sechzehntel; sechzehntel; sechzehntel)')).toBe(1 + 3);
    expect(figureSvg('figur:takt(1; 4; triole; triole; triole)')).toContain('>3</text>');
  });
});

describe('Musikfiguren: Ton', () => {
  it('spielt denselben Inhalt wie das Bild', () => {
    expect(seconds('figur:noten(violin; a1; a2)')).toEqual([[440, 0], [880, 0.55]]);
    expect(soundOf('figur:hoeren(akkord(c1; dur))')).toEqual(soundOf('figur:akkord(c1; dur)'));
    expect(soundOf('figur:intervall(c1; g1; zusammen)')!.map((n) => n.start)).toEqual([0, 0]);
    // Rhythmus: vier Schläge Metronom, drei Töne; die Lücke ist still
    const r = soundOf('figur:takt(4; 4; viertel; halbe; luecke)')!;
    expect(r.filter((n) => n.click)).toHaveLength(4);
    expect(r.filter((n) => !n.click)).toHaveLength(2);
    // crescendo wird lauter
    const c = soundOf('figur:zeichen(crescendo)')!.map((n) => n.strength);
    expect(c).toEqual([...c].sort((a, b) => a - b));
    expect(soundOf('figur:naturton(3)')!.map((n) => n.frequency / soundOf('figur:naturton(3)')![0]!.frequency)).toEqual([1, 2, 3]);
  });
  it('kein Ton: stumm(…), Vorzeichen, Pausen, andere Bilder', () => {
    for (const c of ['stumm(akkord(c1; dur))', 'tonart(2)', 'wert(viertelpause)', 'klaviatur()', 'uhr(3; 0)', 'unsinn(1)']) expect(soundOf(`figur:${c}`), c).toBeNull();
  });
  it('alle Klänge sind hörbar und endlich', () => {
    const calls = ['noten(violin; g0; c3)', 'noten(bass; em1; c1)', 'tonleiter(a0; melodisch)', 'kadenz(a1; moll)', 'form(a; b; a)', 'satz(1)', 'satz(2)', 'satz(3)', 'tempo(200)', 'quintenzirkel(5)', 'klaviatur(c1; e1; g1)'];
    for (const c of calls)
      for (const n of soundOf(`figur:${c}`)!) {
        expect(n.frequency, c).toBeGreaterThan(60);
        expect(n.frequency, c).toBeLessThan(2500);
        expect(n.duration, c).toBeGreaterThan(0);
        expect(n.strength, c).toBeLessThanOrEqual(1);
      }
  });
  it('jede Figur nennt in der Hilfe ihren Aufruf', () => {
    for (const [name, def] of Object.entries(MUSIC_FIGURES)) expect(def.usage.startsWith(`${name}(`), name).toBe(true);
  });
});

/** Dieselben Vorlagen stehen in `docs/spiele/werkzeuge-musik.md`. */
const TEMPLATES: Record<string, TaskTemplateSource> = {
  'Note im Violinschlüssel': { prompt: 'Wie heißt diese Note?', variables: 't: 0..11', solution: 't', format: 'musik:ton', errors: 'schluessel-verwechselt = andererschluessel(t; 1)\nterz-daneben = t + 2\nnote-daneben = t - 1', figure: 'noten(violin; t)' },
  'Note im Bassschlüssel': { prompt: 'Wie heißt diese Note?', variables: 't: -12..0', solution: 't', format: 'musik:ton', errors: 'schluessel-verwechselt = andererschluessel(t; 2)', figure: 'noten(bass; t)' },
  Versetzungszeichen: { prompt: 'Wie heißt diese Note?', variables: 's: 1..9\nv: -1|1\nt = versetzt(s; v)', solution: 't', format: 'musik:ton', errors: 'vorzeichen-uebersehen = s\nkreuz-be-vertauscht = versetzt(s; -v)', figure: 'noten(violin; t)' },
  'H oder B': { prompt: 'Wie heißt diese Note?', variables: 't: 5,9|6|12,9|13', solution: 't', format: 'musik:ton', errors: 'h-b-verwechselt = versetzt(t; -1 - versatz(t))', figure: 'noten(violin; t)' },
  Intervall: { prompt: 'Welches Intervall ist das?', variables: 't: 0..5\ni: 0,9|1|1,9|2|3|4|4,9|5|5,9|6|7\no = tonplus(t; i)', solution: 'i', format: 'musik:intervall', conditions: 'abs(versatz(o)) < 2', errors: 'grundton-nicht-mitgezaehlt = i - 1', figure: 'intervall(t; tonplus(t; i))' },
  'Intervall hören': { prompt: 'Welches Intervall hörst du?', variables: 't: 0..4\ni: 1,9|2|3|4|7', solution: 'i', format: 'musik:intervall', errors: 'gross-klein-vertauscht = versetzt(i; -1 - versatz(i))', figure: 'hoeren(intervall(t; tonplus(t; i)))' },
  'Takt füllen': { prompt: 'Welcher Notenwert fehlt im {taktart(z; 4):musik:takt}?', variables: 'z: 3|4\na: 2|4|8\nb: 4|8|4,5', solution: 'z/4 - dauer(a) - dauer(b)', format: 'musik:notenwert', conditions: 'z/4 - dauer(a) - dauer(b) > 0', errors: 'notenwert-daneben = 2*(z/4 - dauer(a) - dauer(b))', figure: 'takt(z; 4; a; b; luecke)' },
  'Werte addieren': { prompt: 'Wie viele Viertel dauern diese Noten zusammen?', variables: 'a: 1|2|4\nb: 2|4\nc: 4', solution: '4*(dauer(a) + dauer(b) + dauer(c))', format: '', errors: 'zaehlfehler = 4*(dauer(a) + dauer(b) + dauer(c)) + 1', figure: 'takt(0; 4; a; b; c)' },
  'Tonart aus Vorzeichen': { prompt: 'Welche Durtonart hat diese Vorzeichen?', variables: 'n: -4..4', solution: 'klang(grundton(n; 1); 1)', format: 'musik:akkord', errors: 'paralleltonart = klang(grundton(n; 2); 2)\nvorzeichen = klang(grundton(-n; 1); 1)', figure: 'tonart(n)' },
  'Akkord bestimmen': { prompt: 'Welcher Dreiklang ist das?', variables: 'n: -3..3\nk: 1|2', solution: 'klang(grundton(n; 1); k)', format: 'musik:akkord', errors: 'dur-moll-vertauscht = klang(grundton(n; 1); 3 - k)', figure: 'akkord(grundton(n; 1); k)' },
  'Dur oder Moll hören': { prompt: 'Hörst du Dur oder Moll? Grundton ist c.', variables: 'k: 1|2', solution: 'klang(0; k)', format: 'musik:akkord', errors: 'dur-moll-vertauscht = klang(0; 3 - k)', figure: 'hoeren(akkord(c1; k))' },
  'Taste antippen': { prompt: 'Tippe die Taste zu dieser Note an.', variables: 's: 0..6\nv: -1|0|1\nt = versetzt(s; v)', solution: 't', format: 'musik:ton', errors: '', figure: 'noten(violin; t)', tool: 'taste(t)' },
  Halbtonschritte: { prompt: 'Wie viele Halbtonschritte liegen zwischen den Tasten?', variables: 'a: 0..3\nb: 4..7', solution: 'halbtoene(a; b)', format: '', errors: 'halbtoene-statt-stufen = b - a', figure: 'klaviatur(a; b)' },
};

describe('Musik in Aufgabenvorlagen', () => {
  for (const [name, source] of Object.entries(TEMPLATES))
    it(`${name}: liefert Aufgaben mit Bild, Lösung und Falschantworten`, () => {
      expect(templateProblem(source, rng())).toBeNull();
      const item: TaskItem = { kind: 'task', id: 'x', ...source };
      const choices = deriveItems([item], 'choice', rng(name)) as ChoiceItem[];
      expect(choices.length).toBeGreaterThanOrEqual(2);
      for (const c of choices) {
        expect(figureSvg(c.image!), c.image).not.toBeNull();
        expect(isMusicFigure(c.image)).toBe(true);
        expect(fitToDisplay([c])).toEqual([]);
        expect(c.wrong, c.correct).toHaveLength(3);
        expect(new Set([c.correct, ...c.wrong]).size).toBe(4);
        expect(checkTypedAnswer(c.correct, c.correct, c.strict)).toBe(true);
        for (const w of c.wrong) expect(checkTypedAnswer(w, c.correct, c.strict), `${w} für ${c.correct}`).toBe(false);
        if (c.tool) expect(answerToolResult(parseAnswerTool(c.tool)!)).toBe(c.correct);
      }
    });
  it('typische Fehler treffen: Schlüssel verwechselt, H/B', () => {
    const at = (source: TaskTemplateSource) => {
      const compiled = compileTemplate(source);
      const task = instantiate(compiled, rng())!;
      return [task.answer, trapAnswers(compiled, task).map((x) => x.text)] as const;
    };
    // g' auf der zweiten Linie heißt im Bassschlüssel H (große Oktave)
    expect(at({ ...TEMPLATES['Note im Violinschlüssel']!, variables: 't: 4' })).toEqual(['g', ['h', 'f']]);
    expect(at({ ...TEMPLATES['H oder B']!, variables: 't: 5,9' })).toEqual(['b', ['h']]);
    expect(at({ ...TEMPLATES['H oder B']!, variables: 't: 6' })).toEqual(['h', ['b']]);
  });
  it('Variablen gehen vor Wörtern, unbekannte Wörter melden einen Fehler', () => {
    const source = { ...TEMPLATES['Note im Violinschlüssel']!, variables: 'c1: 4', solution: 'c1', errors: '', figure: 'noten(violin; c1)' };
    expect(instantiate(compileTemplate(source), rng())!.figure).toBe('figur:noten(1; 4)');
    expect(templateProblem({ ...source, figure: 'noten(geige; c1)' }, rng())).toMatch(/geige/);
  });
  it('getippt: Kurzformen zählen, andere Tonarten nicht', () => {
    expect(checkTypedAnswer('3/4', '3/4-Takt', true)).toBe(true);
    expect(checkTypedAnswer('6/8', '3/4-Takt', true)).toBe(false);
    expect(checkTypedAnswer('Viertel', 'Viertelnote', true)).toBe(true);
    expect(checkTypedAnswer('Achtel', 'Viertelnote', true)).toBe(false);
    expect(checkTypedAnswer('fis-moll', 'fis-Moll')).toBe(true);
    expect(checkTypedAnswer('cis-moll', 'fis-Moll')).toBe(false);
    expect(checkTypedAnswer('D-Dur', 'C-Dur')).toBe(false);
  });
  it('Werkzeug taste: Name in der Schreibweise der Aufgabe', () => {
    const ges = parseAnswerTool('taste(ges1)')!;
    expect(ges.kind === 'taste' && [keyName(ges.task, 6), keyName(ges.task, 1), keyName(ges.task, 12)]).toEqual(['ges', 'des', 'c']);
    const his = parseAnswerTool('taste(his1)')!;
    expect(his.kind === 'taste' && [keyName(his.task, 0), keyName(his.task, 12), keyName(his.task, 11)]).toEqual(['his', 'his', 'h']);
    expect(answerToolError('taste(5.9)')).toBeNull();
    expect(answerToolError('taste(x)')).toMatch(/kein Ton/);
  });
});

describe('Anleitung docs/spiele/werkzeuge-musik.md', () => {
  const doc = readFileSync(new URL('../../../docs/spiele/werkzeuge-musik.md', import.meta.url), 'utf8');
  it('enthält jede Vorlage von oben Wort für Wort', () => {
    for (const [name, t] of Object.entries(TEMPLATES)) {
      const section = doc.split('\n### ').find((s) => s.split('\n')[0]!.endsWith(`. ${name}`)) ?? '';
      for (const [field, value] of [['Vorlage', t.prompt], ['Variablen', t.variables], ['Lösung', t.solution], ['Format', t.format], ['Bedingungen', t.conditions], ['Fehler', t.errors], ['Bild', t.figure], ['Werkzeug', t.tool]] as const)
        if (value) expect(section, `${name}: ${field}`).toContain(`- ${field}: \`${value.replaceAll('\n', '<br>')}\``);
    }
  });
  it('jeder genannte Dateiname ergibt ein Bild, jedes hoeren(…) einen Ton', () => {
    const files = [...doc.matchAll(/figur-[a-z0-9-]+\.svg/g)].map((m) => m[0]);
    expect(files.length).toBeGreaterThan(15);
    for (const file of files) {
      expect(figureMediaSvg(file), file).toContain('<svg');
      if (file.includes('-hoeren-')) expect(soundOf(figureFromFileName(file)!), file).not.toBeNull();
    }
  });
  it('nennt jede Figur und jedes Format', () => {
    for (const name of Object.keys(MUSIC_FIGURES)) expect(doc, name).toContain(`\`${name}(`);
    for (const format of MUSIC_FORMATS) expect(doc, format).toContain(`\`${format}\``);
  });
  it('die genannten Lesebereiche und Ausgaben stimmen', () => {
    for (const code of ['noten(violin; g0; c3)', 'noten(bass; cm1; f1)', 'tonleiter(c1; pentatonik)', 'quintenzirkel(ohne)', 'takt(-3; 4; halbe; viertel)']) expect(figureSvg(`figur:${code}`), code).not.toBeNull();
    const out = (value: number, format: (typeof MUSIC_FORMATS)[number]) => musicText(value, format);
    expect([out(0, 'musik:lage'), out(-14, 'musik:lage'), out(7, 'musik:lage'), out(1.9, 'musik:intervallzahl'), out(504, 'musik:symbol'), out(205, 'musik:symbol'), out(4, 'musik:funktion'), out(-1, 'musik:vorzeichen'), out(0, 'musik:vorzeichen'), out(0.25, 'musik:pause')])
      .toEqual(["c'", 'C', "c''", 'Terz', 'G7', 'Am', 'Subdominante', '1 Be', 'keine Vorzeichen', 'Viertelpause']);
  });
});
