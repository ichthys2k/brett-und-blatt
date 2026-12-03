import { describe, expect, it } from 'vitest';
import {
  addNote,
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

  it('der Bereiniger lässt weiterhin kein eingebettetes SVG durch', () => {
    const svg = figureSvg('figur:uhr(3; 0)')!;
    expect(sanitizeHtml(`<p>Uhr</p>${svg}`)).not.toContain('<svg');
  });
});
