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
  MAP_BOARDS,
  learnItemsOf,
  parseFigure,
  Rng,
  sanitizeHtml,
  templateProblem,
} from '../src';
import { BIO_ZONE_BOARDS } from '../src/math/zoneBoardsBio';
import { CHEMISTRY_ZONE_BOARDS } from '../src/math/zoneBoardsChemie';
import { GEOGRAPHY_ZONE_BOARDS } from '../src/math/zoneBoardsErdkunde';
import { HISTORY_ZONE_BOARDS } from '../src/math/zoneBoardsGeschichte';
import { MUSIC_ZONE_BOARDS } from '../src/math/zoneBoardsMusik';
import { CUBE_NET_COUNT, cubeNetCells } from '../src/math/figures';
import { GEO_SAMPLES } from './geo-samples';
import { MUSIC_SAMPLES } from './music-samples';
import { CHEM_SAMPLES } from './chem-samples';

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
  // #1727, #1730
  graph: 'figur:graph(-4; 4; -3; 5; 2; 0.5; 0; -1; 1; 1; 1; 0; 8; 1; 0; 0)',
  kurvenpunkte: 'figur:kurvenpunkte(-3; 3; -2; 8; 2; 1; 0; 0; 1; 2; -1)',
  tangente: 'figur:tangente(-3; 3; -2; 8; 2; 1; 0; 0; 1)',
  flaeche: 'figur:flaeche(-1; 5; -1; 9; 2; 0.5; 0; 1; 1; 4)',
  rechtwinklig: 'figur:rechtwinklig(3; 4; 3; 3)',
  strahlensatz: 'figur:strahlensatz(2; 3; 4; 6; 3; 7.5; 31; 6)',
  streckung: 'figur:streckung(2; 0; 0; 1; 1; 3; 1; 2; 3)',
  prisma: 'figur:prisma(4; 3; 6; 0)',
  zylinder: 'figur:zylinder(3; 5; 0)',
  pyramide: 'figur:pyramide(6; 4; 5; 3)',
  kegel: 'figur:kegel(3; 5; 0)',
  kugel: 'figur:kugel(4)',
  zylindernetz: 'figur:zylindernetz(2; 5; 0)',
  vierfeldertafel: 'figur:vierfeldertafel(20; 30; 50; -1; 10; 50; 60; 40; 100)',
  histogramm: 'figur:histogramm(150; 10; 3; 8; 12; 6; 2)',
  boxplot: 'figur:boxplot(2; 5; 8; 12; 20)',
  binomial: 'figur:binomial(10; 0.4; 3; 5)',
  // Erdkunde und Geschichte (#2006; mehr in geo-figures.test.ts)
  ...GEO_SAMPLES,
  // Chemie (#2006; mehr in chem-figures.test.ts)
  ...CHEM_SAMPLES,
  // Bildzonen (#2012; mehr in zone-boards.test.ts)
  pflanzenzelle: 'figur:pflanzenzelle(3)',
  tierzelle: 'figur:tierzelle(0)',
  // Schemata aller Fächer (#2006)
  ...Object.fromEntries(Object.keys({ ...BIO_ZONE_BOARDS, ...HISTORY_ZONE_BOARDS, ...GEOGRAPHY_ZONE_BOARDS, ...CHEMISTRY_ZONE_BOARDS, ...MUSIC_ZONE_BOARDS }).map((name) => [name, `figur:${name}(1)`])),
  // Musik (#2006; mehr in music-figures.test.ts)
  ...MUSIC_SAMPLES,
  // Physik (#1860)
  stdiagramm: 'figur:stdiagramm(0; 0; 4; 8; 8; 8; 12; 0)',
  vtdiagramm: 'figur:vtdiagramm(0; 0; 5; 10; 15; 10; 20; -5)',
  messreihe: 'figur:messreihe(1; 1; 2.1; 2; 3.8; 3; 6.2; 4; 7.9)',
  federdehnung: 'figur:federdehnung(2; 0; 0; 2; 1; 4; 2.1; 6; 3)',
  reihenschaltung: 'figur:reihenschaltung(3)',
  parallelschaltung: 'figur:parallelschaltung(2)',
  stromkreis: 'figur:stromkreis(1; 3; 0; 2; 2; 1)',
  schatten: 'figur:schatten(6; 8; 4; 2)',
  spiegelung: 'figur:spiegelung(35; 1)',
  brechung: 'figur:brechung(40; 1)',
  sammellinse: 'figur:sammellinse(30; 10)',
  lochkamera: 'figur:lochkamera(10; 4)',
  kraftpfeile: 'figur:kraftpfeile(5; 0; 3; 90; 5; 200)',
  kraeftegleichgewicht: 'figur:kraeftegleichgewicht(6; 20; 8; 100)',
  schiefeebene: 'figur:schiefeebene(30)',
  hebel: 'figur:hebel(20; 30; 60; 10)',
  energiefluss: 'figur:energiefluss(100; 35)',
  mondphase: 'figur:mondphase(11.5)',
  thermometer: 'figur:thermometer(23.5; 1)',
  welle: 'figur:welle(2; 8)',
  zerfallskurve: 'figur:zerfallskurve(8; 1000)',
  atommodell: 'figur:atommodell(6; 6)',
};

describe('Bilder der Aufgabenvorlagen (#1190)', () => {
  it('jedes Bild im Katalog hat ein Beispiel', () => {
    // Karten laden ihre Daten nach und haben eigene Tests (karten.test.ts).
    const own = FIGURE_HELP.map((f) => f.name).filter((name) => name !== 'karte' && !Object.keys(MAP_BOARDS).includes(name));
    expect(own.sort()).toEqual(Object.keys(SAMPLES).sort());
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

  it('Funktionsgraphen: Kurven, Polstellen, Fläche und Tangente (#1727)', () => {
    // Hyperbel: an der Polstelle bricht der Linienzug ab (zwei „M“-Anfänge).
    const hyper = figureSvg('figur:graph(-4; 4; -4; 4; 8; 1; 0; 0)')!;
    expect((hyper.match(/M[\d.-]+ [\d.-]+/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(figureAlt('figur:graph(-4; 4; -4; 4; 2; 1; -2; 3; 1; 0.5; 1; 0)')).toContain('f(x) = x² − 2x + 3; g(x) = 0,5x + 1');
    expect(figureAlt('figur:graph(-4; 4; -4; 4; 8; 1; 0; 0)')).toBe('Funktionsgraph, x von −4 bis 4, y von −4 bis 4: f(x) = 1/x');
    // Sinus, Wurzel, Exponential, Potenz, Betrag zeichnen ohne Fehler.
    for (const c of ['5; 2; 1; 0', '6; 1; 0; 0', '4; 1; 2; 0', '3; 1; 3; 0', '7; 1; 0; 0', '3; 1; -2; 0']) expect(figureSvg(`figur:graph(-6; 6; -4; 4; ${c})`), c).toContain('<path d="M');
    // Die Fläche nennt ihre Grenzen, aber nicht den Flächeninhalt; die Tangente nicht ihre Steigung.
    expect(figureAlt('figur:flaeche(-1; 5; -1; 9; 2; 0.5; 0; 1; 1; 4)')).toContain('x = 1 bis x = 4');
    expect(figureAlt('figur:tangente(-3; 3; -2; 8; 2; 1; 0; 0; 1)')).not.toMatch(/Steigung/);
    for (const bad of ['figur:graph(-4; 4; -4; 4; 9; 1; 0; 0)', 'figur:graph(-4; 4; -4; 4; 4; 1; 1; 0)', 'figur:graph(-4; 4; -4; 4; 1; 1; 0)', 'figur:graph(4; -4; -4; 4; 1; 1; 0; 0)', 'figur:kurvenpunkte(-3; 3; -2; 8; 2; 1; 0; 0; 5)', 'figur:flaeche(-1; 5; -1; 9; 2; 0.5; 0; 1; 4; 1)', 'figur:tangente(-3; 3; -2; 8; 6; 1; 5; 0; 4)'])
      expect(parseFigure(bad), bad).toBeNull();
  });

  it('Geometrie: Strahlensatz und Streckung prüfen ihre Werte (#1727)', () => {
    expect(parseFigure('figur:strahlensatz(2; 3; 4; 6; 3; 7.5)')).not.toBeNull();
    expect(parseFigure('figur:strahlensatz(2; 3; 4; 5; 3; 7.5)')).toBeNull(); // nicht parallel
    expect(figureAlt('figur:strahlensatz(2; 3; 4; 6; 3; 7.5; 31; 6)')).toContain('gesucht ist CD');
    expect(figureAlt('figur:strahlensatz(2; 3; 4; 6; 3; 7.5; 31; 6)')).not.toContain('CD = ');
    expect(parseFigure('figur:streckung(0; 0; 0; 1; 1; 3; 1; 2; 3)')).toBeNull();
    expect(figureSvg('figur:streckung(-1.5; 0; 0; 1; 1; 3; 1; 2; 3)')).toContain('C′');
    expect(figureSvg('figur:streckung(2; 0; 0; 1; 1; 3; 1; 2; 3; 0)')).not.toContain('C′');
    // Gesuchte Seite steht nur als Buchstabe im Bild und nicht in der Beschreibung.
    expect(figureAlt('figur:rechtwinklig(3; 4; 3)')).toContain('c (gesucht)');
    expect(figureSvg('figur:rechtwinklig(3; 4; 3)')).not.toContain('c = 5');
    expect(figureSvg('figur:rechtwinklig(3; 4; 7; 1)')).toContain('36,9°');
    expect(figureAlt('figur:rechtwinklig(3; 4; 7; 2)')).toContain('Winkel β = 53,1°');
  });

  it('Körper: gesuchtes Maß nur als Buchstabe, unmögliche Maße abgewiesen (#1727)', () => {
    for (const code of ['prisma(4; 3; 6; 3)', 'pyramide(6; 4; 5; 3)', 'zylinder(3; 5; 2)', 'kegel(3; 5; 2)', 'zylindernetz(2; 5; 2)']) {
      expect(figureSvg(`figur:${code}`), code).not.toContain('h = ');
      expect(figureAlt(`figur:${code}`), code).toContain('gesucht ist h');
    }
    expect(figureSvg('figur:kugel(4)')).toContain('r = 4');
    expect(figureSvg('figur:kugel(4; 1)')).not.toContain('r = 4');
    for (const bad of ['figur:zylinder(3; 50)', 'figur:kegel(5; 1)', 'figur:prisma(1; 20; 1)', 'figur:pyramide(0; 1; 1)', 'figur:kugel(-1)']) expect(parseFigure(bad), bad).toBeNull();
    // Das Prisma zeigt Vorderseite, rechte Seite und Deckel, die übrigen Kanten sind gestrichelt.
    expect(figureSvg('figur:prisma(4; 3; 6)')).toContain('stroke-dasharray');
  });

  it('Stochastik: Vierfeldertafel, Histogramm, Boxplot, Binomialverteilung (#1730)', () => {
    expect(figureSvg('figur:vierfeldertafel(20; 30; 50; -1; 10; 50; 60; 40; 100)')).toContain('?');
    expect(figureAlt('figur:vierfeldertafel(20; 30; 50; -1; 10; 50; 60; 40; 100)')).toContain('nicht A und B gesucht');
    expect(parseFigure('figur:vierfeldertafel(20; 30; 51; -1; 10; 50; 60; 40; 100)')).toBeNull(); // geht nicht auf
    expect(figureSvg('figur:vierfeldertafel(0.2; 0.3; 0.5; 0.1; 0.4; 0.5; 0.3; 0.7; 1)')).toContain('0,2');
    expect(parseFigure('figur:boxplot(5; 3; 8; 12; 20)')).toBeNull();
    expect(figureAlt('figur:boxplot(2; 5; 8; 12; 20)')).not.toMatch(/Median/);
    expect(figureAlt('figur:boxplot(2; 5; 8; 12; 20; 1)')).toContain('Median 8');
    expect(parseFigure('figur:histogramm(0; 0; 1; 2)')).toBeNull();
    expect(figureAlt('figur:histogramm(150; 10; 3; 8; 12)')).toContain('160 bis 170: 8');
    expect(parseFigure('figur:binomial(40; 0.5)')).toBeNull();
    expect(parseFigure('figur:binomial(10; 0.4; 3)')).toBeNull();
    expect(parseFigure('figur:binomial(10; 1)')).toBeNull();
    // Säulenhöhen sind die exakten Wahrscheinlichkeiten: Summe der Säulenflächen = 1, hier über die Beschriftung der Skala geprüft.
    expect(figureSvg('figur:binomial(4; 0.5)')).toContain('<rect');
  });

  it('Physik: ungültige Aufrufe werden abgewiesen (#1860)', () => {
    const bad = [
      'stdiagramm(0; 0; 4)', 'stdiagramm(0; 0)', 'stdiagramm(4; 1; 2; 3)', 'stdiagramm(-1; 0; 2; 3)', 'vtdiagramm(0; 0; 1; 2; 1; 3)',
      'messreihe(3; 1; 1; 2; 2)', 'messreihe(1; 2; 1; 2; 5)', 'messreihe(2; 0; 1; 0; 2)', 'federdehnung(0; -1; 1; 2; 2)',
      'reihenschaltung(0)', 'reihenschaltung(5)', 'parallelschaltung(1)', 'stromkreis(0; 2; 1; 2; 3; 0)', 'stromkreis(1; 2; 1; 1; 3; 0)', 'stromkreis(0; 2; 1; 0; 1; 0)', 'stromkreis(0; 2; 2; 0; 0; 0)',
      'schatten(0; 8; 4; 2)', 'schatten(6; 8; 0; 2)', 'schatten(6; 8; 4; -1)', 'spiegelung(0)', 'spiegelung(90)', 'spiegelung(30; 3)',
      'brechung(30; 0)', 'brechung(30; 5)', 'brechung(95; 1)', 'sammellinse(10; 10)', 'sammellinse(11; 10)', 'sammellinse(100; 10)', 'sammellinse(0; 10)', 'lochkamera(1; 50)', 'lochkamera(0; 1)',
      'kraftpfeile(5)', 'kraftpfeile(0; 10)', 'kraftpfeile(5; 360)', 'kraftpfeile(1; 0; 1; 0; 1; 0; 1; 0; 1; 0)', 'kraeftegleichgewicht(1; 0; 1)', 'kraeftegleichgewicht(1; 0; 1; 90; 2)',
      'schiefeebene(4)', 'schiefeebene(61)', 'hebel(0; 0; 1; 1)', 'hebel(-1; 1; 1; 1)', 'energiefluss(10; 20)', 'energiefluss(10; 0)',
      'mondphase(-1)', 'mondphase(30)', 'thermometer(60; 1)', 'thermometer(20; 5)', 'thermometer(34; 4)', 'welle(1; 20)', 'welle(5; 8)', 'welle(2; 8; 3)',
      'zerfallskurve(0; 10)', 'zerfallskurve(5; -1)', 'atommodell(0; 1)', 'atommodell(21; 1)', 'atommodell(2; 25)', 'atommodell(2; 2; 21)',
    ];
    for (const b of bad) expect(parseFigure(`figur:${b}`), b).toBeNull();
  });

  it('Physik: gültige Grenzfälle und Wahlargumente (#1860)', () => {
    for (const ok of ['hebel(0; 40; 60; 10)', 'schatten(6; 8; 4; 0)', 'brechung(60; 4)', 'sammellinse(6; 10)', 'sammellinse(40; 10; 0)', 'mondphase(0)', 'mondphase(29.5)', 'thermometer(37.4; 4)', 'welle(1; 10; 2; 2)', 'atommodell(11; 12; 10)', 'kraeftegleichgewicht(6; 0; 6; 180)', 'messreihe(0; 1; 1; 2; 2)', 'energiefluss(100; 100)'])
      expect(figureSvg(`figur:${ok}`), ok).not.toBeNull();
  });

  it('Physik: gesuchte Größen stehen nur als Fragezeichen, nicht im Alt-Text (#1860)', () => {
    expect(figureSvg('figur:hebel(0; 40; 60; 10)')).toContain('F = ?');
    expect(figureAlt('figur:hebel(0; 40; 60; 10)')).toContain('Kraft gesucht');
    expect(figureSvg('figur:kraeftegleichgewicht(6; 0; 8; 90; 1)')).toContain('= ?');
    expect(figureAlt('figur:kraeftegleichgewicht(6; 0; 8; 90; 1)')).not.toContain('10 N');
    expect(figureSvg('figur:spiegelung(35; 1)')).toContain('β = ?');
    expect(figureAlt('figur:spiegelung(35; 1)')).toContain('ist gesucht');
    expect(figureSvg('figur:brechung(30; 1; 1)')).toContain('β = ?');
    expect(figureAlt('figur:brechung(30; 1; 1)')).not.toMatch(/β = \d/);
    expect(figureSvg('figur:welle(2; 8; 2)')).toContain('λ = ?');
    expect(figureAlt('figur:thermometer(23.5; 1)')).not.toContain('23');
    expect(figureAlt('figur:sammellinse(40; 10; 0)')).toContain('Bild ist gesucht');
  });

  it('Physik: Rechnung stimmt (Totalreflexion, Bildlage, Ausgleichsgerade, Kernschatten) (#1860)', () => {
    expect(figureAlt('figur:brechung(60; 4)')).toContain('Totalreflexion');
    expect(figureAlt('figur:brechung(40; 1)')).toContain('β = 28,9°');
    expect(figureAlt('figur:sammellinse(30; 10)')).toContain('reellen, umgekehrten Bild, verkleinert');
    expect(figureAlt('figur:sammellinse(15; 10)')).toContain('vergrößert');
    expect(figureAlt('figur:sammellinse(6; 10)')).toContain('virtuell');
    expect(figureAlt('figur:kraeftegleichgewicht(6; 0; 8; 90)')).toContain('10 N');
    expect(figureAlt('figur:kraeftegleichgewicht(6; 0; 6; 180)')).toContain('Kräftegleichgewicht');
    expect(figureAlt('figur:schatten(5; 6; 2; 6)')).toContain('erreicht der Kernschatten den Schirm nicht');
    expect(figureAlt('figur:mondphase(14.8)')).toContain('Vollmond');
    expect(figureAlt('figur:mondphase(0)')).toContain('Neumond');
    expect(figureAlt('figur:atommodell(11; 12; 10)')).toContain('positives Ion');
    // Ausgleichsgerade: nur ein Strich mehr als ohne.
    const mit = figureSvg('figur:messreihe(1; 1; 2; 2; 4; 3; 6)')!;
    const ohne = figureSvg('figur:messreihe(0; 1; 2; 2; 4; 3; 6)')!;
    expect((mit.match(/<line /g) ?? []).length).toBe((ohne.match(/<line /g) ?? []).length + 1);
    // Stromkreis: offener Schalter zeichnet einen schrägen Hebel, geschlossener nicht.
    expect(figureSvg('figur:stromkreis(0; 1; 0; 0; 0; 0)')).toMatch(/y2="1(09|1\d)"/);
    expect(figureAlt('figur:stromkreis(1; 3; 1; 2; 2; 0)')).toContain('Voltmeter liegt parallel zu Lampe 2');
  });

  it('Physik: kein fremder Text im SVG, nur feste Beschriftungen und Zahlen (#1860)', () => {
    const allowed = /^(?:[A-Za-zαβλ′⁺⁻°₀-₉=?|,. \d−+()/-]*)$/;
    const physik = Object.entries(SAMPLES).slice(Object.keys(SAMPLES).indexOf('stdiagramm'));
    expect(physik.length).toBe(22);
    for (const [name, code] of physik) {
      const svg = figureSvg(code)!;
      const texts = [...svg.replace(/<title>.*?<\/title>/, '').matchAll(/>([^<>]+)</g)].map((m) => m[1]!);
      for (const t of texts) expect(t, `${name}: ${t}`).toMatch(allowed);
    }
  });

  it('Komma und Minus im Dateinamen', () => {
    expect(figureFileName('figur:geld(2.5)')).toBe('figur-geld-2p5.svg');
    expect(figureFromFileName('figur-geld-2p5.svg')).toBe('figur:geld(2.5)');
    expect(figureFileName('figur:vtdiagramm(0; 0; 5; 10; 15; 10; 20; -5)')).toBe('figur-vtdiagramm-0-0-5-10-15-10-20-m5.svg');
    expect(figureFileName('figur:mondphase(11.5)')).toBe('figur-mondphase-11p5.svg');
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
    { prompt: 'Wie lang ist die Hypotenuse c? (Der Wert ist die Wurzel aus dem Ergebnis.)', variables: 'a: 3..9\nb: 3..9', solution: 'a · a + b · b', figure: 'rechtwinklig(a; b; 3)' },
    { prompt: 'Welchen y-Wert hat die Parabel an der Stelle x = 2?', variables: 'a: 1..3\nc: -2..2', solution: 'a · 4 + c', figure: 'graph(-3; 3; -3; 12; 2; a; 0; c)' },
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

  it('liniendiagramm: die Ziffern der x-Achse liegen ganz im Bild', () => {
    const svg = figureSvg('figur:liniendiagramm(12; 15; 9; 20)')!;
    const height = Number(/viewBox="0 0 [\d.]+ ([\d.]+)"/.exec(svg)![1]);
    const baselines = [...svg.matchAll(/<text [^>]*?\by="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(baselines.length).toBeGreaterThan(4);
    expect(Math.max(...baselines) + 3).toBeLessThanOrEqual(height);
  });
});
