import { describe, expect, it } from 'vitest';
import {
  addNote,
  BUB_LEARN_NOTETYPES,
  BUB_TASK_NOTETYPE,
  compileTemplate,
  deriveItems,
  emptyCollection,
  figureAlt,
  figureCode,
  figureFileName,
  figureFromFileName,
  figureMediaSvg,
  figureSvg,
  FIGURE_HELP,
  instantiate,
  isMathFigure,
  learnItemsOf,
  parseFigure,
  Rng,
  sanitizeHtml,
  templateProblem,
} from '../src';
import { CUBE_NET_COUNT, cubeNetCells } from '../src/math/figures';

/* Erzeugte Bilder der Aufgabenvorlagen (#1190): Katalog, Code, Dateiname, Vorlage und Lernschicht. */

/** Je Bild ein gültiges Beispiel (jedes Bild im Katalog braucht eins). */
const SAMPLES: Record<string, string> = {
  zehnerfeld: 'figur:zehnerfeld(7)',
  zwanzigerfeld: 'figur:zwanzigerfeld(13)',
  hunderterfeld: 'figur:hunderterfeld(46)',
  wuerfel: 'figur:wuerfel(3; 6)',
  uhr: 'figur:uhr(15; 45)',
  geld: 'figur:geld(12.85)',
  zahlenstrahl: 'figur:zahlenstrahl(0; 100; 10; 70)',
  saeulen: 'figur:saeulen(4; 7; 2)',
  strichliste: 'figur:strichliste(17)',
  winkel: 'figur:winkel(135)',
  rechteck: 'figur:rechteck(5; 3)',
  bruchkreis: 'figur:bruchkreis(3; 8)',
  bruchstreifen: 'figur:bruchstreifen(2; 5)',
  stellenwerttafel: 'figur:stellenwerttafel(3052)',
  wuerfelbau: 'figur:wuerfelbau(2; 1; 2; 3; 0)',
  bauplan: 'figur:bauplan(2; 1; 2; 3; 0)',
  quaderbau: 'figur:quaderbau(3; 2; 4)',
  zweigruppen: 'figur:zweigruppen(4; 3)',
  // #1341
  koordinaten: 'figur:koordinaten(-2; 8; -2; 6; 3; 4; 6; 1; 0; 2.5)',
  spiegeln: 'figur:spiegeln(8; 6; 1; 2; 3; 10; 11; 19; 27)',
  dreieck: 'figur:dreieck(5; 4; 6)',
  dreieckwinkel: 'figur:dreieckwinkel(50; 70; 3)',
  parallelogramm: 'figur:parallelogramm(6; 3; 2)',
  trapez: 'figur:trapez(8; 4; 3)',
  kreis: 'figur:kreis(8; 1)',
  geradenkreuzung: 'figur:geradenkreuzung(60; 2)',
  parallelen: 'figur:parallelen(65; 6)',
  wuerfelnetz: 'figur:wuerfelnetz(5)',
  quadernetz: 'figur:quadernetz(4; 2; 3)',
  quader: 'figur:quader(5; 3; 2)',
  kreisdiagramm: 'figur:kreisdiagramm(40; 25; 20; 15)',
  streifendiagramm: 'figur:streifendiagramm(3; 5; 2)',
  liniendiagramm: 'figur:liniendiagramm(12; 15; 9; 20; 22; 18)',
  baum: 'figur:baum(3; 2; 2; 0)',
};

describe('Bilder der Aufgabenvorlagen (#1190)', () => {
  it('jedes Bild im Katalog hat ein Beispiel', () => {
    expect(FIGURE_HELP.map((f) => f.name).sort()).toEqual(Object.keys(SAMPLES).sort());
  });

  for (const [name, code] of Object.entries(SAMPLES)) {
    it(`${name}: zeichnet gültiges SVG mit Beschreibung`, () => {
      const svg = figureSvg(code)!;
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 [\d.]+ [\d.]+"/);
      expect(svg).toContain('role="img"');
      expect(svg).toContain('<title>');
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).not.toMatch(/NaN|undefined|Infinity|<script|on\w+=/);
      // Kein Attribut doppelt in einem Element (sonst ist das SVG ungültig und wird gar nicht gezeigt).
      for (const tag of svg.match(/<[a-z]+\b[^>]*>/g) ?? []) {
        const names = [...tag.matchAll(/\s([a-z-]+)=/g)].map((m) => m[1]);
        expect(new Set(names).size, tag).toBe(names.length);
      }
      expect(figureAlt(code).length).toBeGreaterThan(5);
      // Als eigene Datei mit Grund und fester Farbe.
      expect(figureSvg(code, { standalone: true })).toContain('fill="#ffffff"');
    });

    it(`${name}: Code und Dateiname lassen sich umkehren`, () => {
      const fig = parseFigure(code)!;
      expect(figureCode(fig)).toBe(code);
      const file = figureFileName(code)!;
      expect(file).toMatch(/^figur-[a-z]+(-m?\d+(p\d+)?)*\.svg$/);
      expect(figureFromFileName(file)).toBe(code);
      expect(figureMediaSvg(file)).toBe(figureSvg(code, { standalone: true }));
    });
  }

  it('Komma und Minus im Dateinamen', () => {
    expect(figureFileName('figur:geld(2.5)')).toBe('figur-geld-2p5.svg');
    expect(figureFromFileName('figur-geld-2p5.svg')).toBe('figur:geld(2.5)');
  });

  it('Würfelnetze: die ersten elf falten sich zu einem Würfel, die übrigen nicht, und keine zwei sind gleich', () => {
    /** Den Würfel über die Felder rollen: Ein Netz ist es, wenn jede Seite genau einmal unten liegt. */
    const folds = (cells: readonly (readonly [number, number])[]): boolean => {
      type Cube = { d: number; u: number; n: number; s: number; e: number; w: number };
      const at = new Map(cells.map(([x, y]) => [`${x},${y}`, [x, y] as const]));
      const seen = new Map<string, Cube>();
      const start = cells[0]!;
      const todo: [readonly [number, number], Cube][] = [[start, { d: 0, u: 1, n: 2, s: 3, e: 4, w: 5 }]];
      while (todo.length) {
        const [[x, y], c] = todo.pop()!;
        const key = `${x},${y}`;
        if (seen.has(key)) continue;
        seen.set(key, c);
        const go = (dx: number, dy: number, next: Cube) => {
          const k = `${x + dx},${y + dy}`;
          if (at.has(k) && !seen.has(k)) todo.push([at.get(k)!, next]);
        };
        go(1, 0, { d: c.e, e: c.u, u: c.w, w: c.d, n: c.n, s: c.s });
        go(-1, 0, { d: c.w, w: c.u, u: c.e, e: c.d, n: c.n, s: c.s });
        go(0, 1, { d: c.s, s: c.u, u: c.n, n: c.d, e: c.e, w: c.w });
        go(0, -1, { d: c.n, n: c.u, u: c.s, s: c.d, e: c.e, w: c.w });
      }
      return seen.size === 6 && new Set([...seen.values()].map((c) => c.d)).size === 6;
    };
    /** Gleiche Form unter Drehen und Spiegeln: kleinste Schreibweise aller acht Lagen. */
    const shape = (cells: readonly (readonly [number, number])[]) => {
      const forms: string[] = [];
      for (let k = 0; k < 8; k++) {
        const pts = cells.map(([x, y]) => {
          let [a, b] = k & 4 ? [-x, y] : [x, y];
          for (let r = 0; r < (k & 3); r++) [a, b] = [-b, a];
          return [a, b] as const;
        });
        const mx = Math.min(...pts.map((p) => p[0]));
        const my = Math.min(...pts.map((p) => p[1]));
        forms.push(pts.map(([a, b]) => `${a - mx},${b - my}`).sort().join(' '));
      }
      return forms.sort()[0];
    };
    const shapes = new Set<string>();
    for (let nr = 1; cubeNetCells(nr); nr++) {
      const cells = cubeNetCells(nr)!;
      expect(cells.length).toBe(6);
      expect(folds(cells), `Nr. ${nr}`).toBe(nr <= CUBE_NET_COUNT);
      shapes.add(shape(cells)!);
      expect(shapes.size, `Nr. ${nr} doppelt`).toBe(nr);
    }
    expect(shapes.size).toBeGreaterThan(CUBE_NET_COUNT);
  });

  it('Dreieck und Baumdiagramm prüfen ihre Werte', () => {
    expect(parseFigure('figur:dreieck(1; 2; 5)')).toBeNull();
    expect(parseFigure('figur:dreieckwinkel(100; 90)')).toBeNull();
    expect(parseFigure('figur:baum(1; 4; 2; 0)')).toBeNull();
    expect(parseFigure('figur:baum(2; 4; 2; 0)')).not.toBeNull();
    expect(parseFigure('figur:koordinaten(0; 5; 0; 5; 6; 1)')).toBeNull();
    expect(parseFigure('figur:koordinaten(0; 5; 0; 5; 1)')).toBeNull();
    expect(parseFigure('figur:spiegeln(4; 4; 1; 17)')).toBeNull();
    expect(parseFigure('figur:kreisdiagramm(0; 0)')).toBeNull();
    expect(figureAlt('figur:dreieckwinkel(50; 70)')).toBe('Dreieck ABC mit α = 50°, β = 70°, γ gesucht');
    expect(figureAlt('figur:koordinaten(0; 5; 0; 5; 1; 2; 3; 4.5)')).toContain('A(1|2), B(3|4,5)');
  });

  it('weist ungültige Bilder ab', () => {
    for (const bad of ['figur:uhr(25; 0)', 'figur:uhr(3)', 'figur:unbekannt(1)', 'figur:zehnerfeld(11)', 'figur:bruchkreis(5; 4)', 'figur:zahlenstrahl(0; 10; 3; 5)', 'figur:wuerfel(7)', 'figur:uhr(a; 3)', 'uhr(3; 0)', 'figur:uhr(3; 0) x']) {
      expect(parseFigure(bad), bad).toBeNull();
      expect(figureSvg(bad), bad).toBeNull();
    }
    expect(figureFromFileName('figur-uhr-99-0.svg')).toBeNull();
    expect(figureFromFileName('bild.svg')).toBeNull();
    expect(figureMediaSvg('foto.png')).toBeNull();
    expect(isMathFigure('🍎🍎')).toBe(false);
    expect(isMathFigure('figur:uhr(3; 0)')).toBe(true);
  });

  it('Vorlagen rechnen die Werte des Bildes aus und prüfen es', () => {
    const source = { prompt: 'Wie spät ist es?', variables: 'h: 1..12\nm: 0|15|30|45', solution: 'h', format: '', conditions: '', errors: '', figure: 'Uhr(h; m)' };
    expect(templateProblem(source, Rng.fromSeed('t', 'f'))).toBeNull();
    const task = instantiate(compileTemplate(source), Rng.fromSeed('t', 'g'))!;
    expect(task.figure).toMatch(/^figur:uhr\(\d+; (0|15|30|45)\)$/);
    expect(figureSvg(task.figure!)).toContain('<svg');
    expect(templateProblem({ ...source, figure: 'uhr(h)' }, Rng.fromSeed('t', 'f'))).toMatch(/Uhr braucht 2 Werte/);
    expect(templateProblem({ ...source, figure: 'uhr(h; x)' }, Rng.fromSeed('t', 'f'))).not.toBeNull();
    expect(templateProblem({ ...source, figure: 'mond(h)' }, Rng.fromSeed('t', 'f'))).toMatch(/Unbekanntes Bild/);
  });

  it('die Lernschicht gibt das Bild als Bild der Frage weiter', () => {
    const nt = BUB_TASK_NOTETYPE;
    const fields = nt.flds.map((f) =>
      ({ Vorlage: 'Welcher Bruch ist gefärbt?', Variablen: 'z: 1..4<br>n: 5..8', Lösung: 'z / n', Format: 'bruch', Bild: 'bruchstreifen(z; n)' })[f.name as 'Vorlage'] ?? '',
    );
    const col = addNote({ ...emptyCollection(), notetypes: [nt] }, { notetypeId: nt.id, deckId: 1, fields }).col;
    const items = learnItemsOf(col);
    expect(items[0]!.kind).toBe('task');
    const choices = deriveItems(items, 'choice', Rng.fromSeed('c', 'c'));
    expect(choices.length).toBeGreaterThan(0);
    for (const c of choices) expect(c.image).toMatch(/^figur:bruchstreifen\(\d; [5-8]\)$/);
  });

  it('feste Fragen tragen erzeugte Bilder als Medium (#1341)', () => {
    const nt = BUB_LEARN_NOTETYPES.find((x) => x.name === 'Brett & Blatt: Quizfrage')!;
    const fields = nt.flds.map((f) => ({ Frage: 'Ist das ein Würfelnetz?', Richtig: 'ja', 'Falsch 1': 'nein', Bild: '<img src="figur-wuerfelnetz-5.svg">' })[f.name as 'Frage'] ?? '');
    const col = addNote({ ...emptyCollection(), notetypes: [nt] }, { notetypeId: nt.id, deckId: 1, fields }).col;
    const [item] = learnItemsOf(col);
    expect(item).toMatchObject({ kind: 'choice', image: 'figur:wuerfelnetz(5)' });
    // Ein gewöhnliches Bild bleibt ein Dateiname.
    const other = addNote({ ...emptyCollection(), notetypes: [nt] }, { notetypeId: nt.id, deckId: 1, fields: fields.map((f) => f.replace('figur-wuerfelnetz-5.svg', 'apfel.png')) }).col;
    expect(learnItemsOf(other)[0]).toMatchObject({ image: 'apfel.png' });
  });

  /** Die Beispielvorlagen aus `docs/spiele/mathe-lernen.md`, Abschnitt 8 (#1341): Sie übersetzen sich und zeichnen ihr Bild. */
  const DOC_EXAMPLES: { prompt: string; variables: string; solution: string; format?: string; conditions?: string; errors?: string; figure: string }[] = [
    { prompt: 'Welche x-Koordinate hat der Punkt A?', variables: 'x: 1..8\ny: 1..6', solution: 'x', errors: 'koordinaten-vertauscht = y', conditions: 'x != y', figure: 'koordinaten(0; 8; 0; 6; x; y)' },
    { prompt: 'Wie groß ist der Winkel γ?', variables: 'al: 30..80 schritt 5\nbe: 30..80 schritt 5', solution: '180 - al - be', errors: 'winkelsumme-falsch = 360 - al - be', figure: 'dreieckwinkel(al; be; 3)' },
    { prompt: 'Wie groß ist der Flächeninhalt des Parallelogramms?', variables: 'g: 3..12\nh: 2..8', solution: 'g · h', errors: 'halb-vergessen = g · h / 2', figure: 'parallelogramm(g; h)' },
    { prompt: 'Wie groß ist der Flächeninhalt des Trapezes?', variables: 'a: 6..12\nc: 2..8\nh: 2..6', solution: '(a + c) / 2 · h', conditions: 'c < a', errors: 'halb-vergessen = (a + c) · h', figure: 'trapez(a; c; h)' },
    { prompt: 'Wie lang ist der Durchmesser des Kreises?', variables: 'r: 2..15', solution: '2 · r', errors: 'radius-durchmesser = r / 2', figure: 'kreis(r)' },
    { prompt: 'Wie groß ist der Winkel mit dem Fragezeichen?', variables: 'w: 20..160 schritt 5', solution: 'w', errors: 'neben-komplement = 180 - w', conditions: 'w != 90', figure: 'geradenkreuzung(w; 2)' },
    { prompt: 'Wie groß ist der Winkel mit dem Fragezeichen?', variables: 'w: 25..155 schritt 5', solution: '180 - w', errors: 'neben-komplement = w', conditions: 'w != 90', figure: 'parallelen(w; 5)' },
    { prompt: 'Wie groß ist das Volumen des Quaders?', variables: 'a: 2..9\nb: 2..6\nc: 2..6', solution: 'a · b · c', errors: 'flaeche-statt-volumen = a · b', figure: 'quader(a; b; c)' },
    { prompt: 'Wie groß ist der Oberflächeninhalt des Quaders?', variables: 'a: 2..8\nb: 2..6\nc: 2..6', solution: '2 · (a · b + a · c + b · c)', errors: 'flaeche-statt-volumen = a · b · c', figure: 'quadernetz(a; b; c)' },
    { prompt: 'Welchen Anteil hat A?', variables: 'a: 1..9', solution: 'a / 10', format: 'prozent', figure: 'kreisdiagramm(a; 10 - a)' },
    { prompt: 'Welchen Anteil hat B?', variables: 'a: 1..4\nb: 1..4', solution: 'b / 10', format: 'prozent', conditions: 'a + b < 10', figure: 'streifendiagramm(a; b; 10 - a - b)' },
    { prompt: 'Um wie viel ist der Wert von Woche 2 auf Woche 3 gestiegen?', variables: 'a: 5..20\nb: 5..20\nd: 1..10', solution: 'd', figure: 'liniendiagramm(a; b; b + d; b)' },
    { prompt: 'Wie groß ist die Wahrscheinlichkeit, zweimal Rot zu ziehen?', variables: 'r: 1..5\nb: 1..5', solution: 'r / (r + b) · r / (r + b)', format: 'bruch', errors: 'zaehler-und-nenner = 2 · r / (2 · (r + b))', figure: 'baum(r; b; 2)' },
  ];

  for (const ex of DOC_EXAMPLES) {
    it(`Beispielvorlage mit ${ex.figure.split('(')[0]} (Doku)`, () => {
      const source = { format: '', conditions: '', errors: '', ...ex };
      expect(templateProblem(source, Rng.fromSeed(ex.figure, 'f'))).toBeNull();
      for (let i = 0; i < 5; i++) {
        const task = instantiate(compileTemplate(source), Rng.fromSeed(ex.figure, `g${i}`))!;
        expect(figureSvg(task.figure!), task.figure).toContain('<svg');
      }
    });
  }

  it('der Bereiniger lässt weiterhin kein eingebettetes SVG durch', () => {
    const svg = figureSvg('figur:uhr(3; 0)')!;
    expect(sanitizeHtml(`<p>Uhr</p>${svg}`)).not.toContain('<svg');
  });
});
