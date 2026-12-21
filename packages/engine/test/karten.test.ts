import { beforeAll, describe, expect, it } from 'vitest';
import { answerToolError, FIGURE_HELP, figureAlt, figureCode, figureFileName, figureFromFileName, figureMediaSvg, figureSvg, loadAllMaps, MAP_BOARDS, MAP_VIEWS, mapIds, mapName, parseFigure, prepareFigure, zoneAnchors, zoneAt, zoneBoard, zoneBoardOfImage, zoneCount, zoneShapes } from '../src';
import { geoData } from '../src/geo/store';

/* Karten aus Natural Earth (#2006): `karte(…)` und die Bildzonen-Tafeln. */

const boards = Object.keys(MAP_BOARDS);
const views = Object.keys(MAP_VIEWS);

describe('Karten ohne geladene Daten', () => {
  it('prüft Code und Zonenzahl sofort, zeichnet aber erst nach dem Laden', async () => {
    expect(parseFigure('figur:karte(suedamerika; BR)')).not.toBeNull();
    expect(zoneCount('kartesuedamerika')).toBe(12);
    expect(answerToolError('zone(kartesuedamerika)')).toBeNull();
    expect(figureSvg('figur:karte(suedamerika; BR)')).toBeNull();
    const job = prepareFigure('figur:karte(suedamerika; BR)');
    expect(job).not.toBeNull();
    await job;
    expect(prepareFigure('figur:karte(suedamerika; BR)')).toBeNull();
    expect(figureSvg('figur:karte(suedamerika; BR)')).toContain('<svg');
    expect(prepareFigure('figur:uhr(3; 45)')).toBeNull();
    expect(prepareFigure('Unsinn')).toBeNull();
  });
});

describe('Karten', () => {
  beforeAll(loadAllMaps);

  it('karte(…): Kennungen in beliebiger Schreibweise, Dateiname und Rückweg', () => {
    const code = figureCode(parseFigure('figur:karte(Europa; fr; DE; rhein)')!);
    expect(code).toBe('figur:karte(europa; FR; DE; rhein)');
    expect(figureFileName(code)).toBe('figur-karte-europa-fr-de-rhein.svg');
    expect(figureFromFileName('figur-karte-europa-fr-de-rhein.svg')).toBe(code);
    expect(figureMediaSvg('figur-karte-europa-fr.svg')).toContain('<svg');
    for (const bad of ['karte()', 'karte(mond)', 'karte(europa; XX)', 'karte(europa; FR; FR)', 'karte(europa; 250)', 'karte(europa; XK)', 'karte(asien; TW)', 'karte(constructor)']) expect(parseFigure(`figur:${bad}`), bad).toBeNull();
    expect(figureFromFileName('figur-karte-europa-xx.svg')).toBeNull();
  });

  it('verrät die Lösung weder in Schrift noch in der Beschreibung', () => {
    expect(figureAlt('figur:karte(europa; FR)')).toBe('Karte Europa, eine Stelle hervorgehoben');
    expect(figureAlt('figur:karte(europa; FR; DE)')).toBe('Karte Europa, 2 Stellen hervorgehoben');
    expect(figureSvg('figur:karte(europa; FR)')).not.toMatch(/<text|Frankreich/);
  });

  it.each(views)('%s: jede Kennung hat einen Namen und lässt sich hervorheben', (view) => {
    const plain = figureSvg(`figur:karte(${view})`)!;
    const low = mapIds(view).map((id) => id.toLowerCase());
    expect(new Set(low).size).toBe(low.length);
    for (const id of mapIds(view)) {
      expect(id).toMatch(/^[A-Za-z]+$/);
      expect(mapName(view, id), id).toBeTruthy();
      expect(figureSvg(`figur:karte(${view}; ${id})`) !== plain, id).toBe(true);
    }
  });

  it.each(boards)('%s: 4 bis 16 Zonen, Nummern im Bild und mindestens 44 px auseinander (320 px Breite)', (name) => {
    const board = zoneBoard(name)!;
    const shapes = zoneShapes(name);
    const k = MAP_BOARDS[name]!.count;
    expect(k).toBeGreaterThanOrEqual(4);
    expect(k).toBeLessThanOrEqual(16);
    expect(shapes.map((s) => s.n)).toEqual(Array.from({ length: k }, (_, i) => i + 1));
    expect(name).toMatch(/^[a-z]+$/);
    expect(board.body).not.toContain('<text');
    const anchors = zoneAnchors(name);
    const px = Object.values(anchors).map(([x, y]) => [x * 320, (y * 320 * board.h) / board.w] as const);
    for (const [x, y] of Object.values(anchors)) expect(x > 0 && x < 1 && y > 0 && y < 1).toBe(true);
    px.forEach((p, i) => px.slice(i + 1).forEach((q, j) => expect(Math.hypot(p[0] - q[0], p[1] - q[1]), `${i + 1}–${i + j + 2}`).toBeGreaterThanOrEqual(44)));
    // Die Nummer steht in ihrer Zone, sonst führt eine Linie zu einem Punkt der Zone.
    for (const s of shapes) {
      const [x, y] = board.targets?.[s.n] ?? anchors[s.n]!;
      expect(zoneAt([s], x, y, 0.01), `Zone ${s.n}`).toBe(s.n);
    }
    expect(figureSvg(`figur:${name}(0)`)!.match(/<text/g)).toHaveLength(k);
    for (let n = 1; n <= k; n++) expect(figureSvg(`figur:${name}(${n})`)).not.toContain('<text');
    expect(parseFigure(`figur:${name}(${k + 1})`)).toBeNull();
    expect(figureFromFileName(`figur-${name}.svg`)).toBe(`figur:${name}()`);
    expect(zoneBoardOfImage(`figur:${name}(1)`)).toBe(name);
    expect(FIGURE_HELP.map((f) => f.name)).toContain(name);
  });

  /** Ringe eines Pfads „M12 34l5-6 7 8z“. */
  const rings = (path: string): [number, number][][] =>
    path.split('M').slice(1).map((part) => {
      const v = part.match(/-?\d+/g)!.map(Number);
      const out: [number, number][] = [[v[0]!, v[1]!]];
      for (let i = 2; i + 1 < v.length; i += 2) out.push([out[out.length - 1]![0] + v[i]!, out[out.length - 1]![1] + v[i + 1]!]);
      return out;
    });
  const within = (path: string, [x, y]: readonly number[]): boolean =>
    rings(path).reduce((hit, r) => {
      r.forEach(([xi, yi], i) => {
        const [xj, yj] = r[(i + r.length - 1) % r.length]!;
        if (yi > y! !== yj > y! && x! < ((xj - xi) * (y! - yi)) / (yj - yi) + xi) hit = !hit;
      });
      return hit;
    }, false);

  it('Städte liegen in der Fläche ihres Landes (keine vertauschten Kennungen)', () => {
    const pairs: Record<string, Record<string, string>> = {
      deutschland: { stuttgart: 'BW', muenchen: 'BY', berlin: 'BE', potsdam: 'BB', bremen: 'HB', hamburg: 'HH', wiesbaden: 'HE', schwerin: 'MV', hannover: 'NI', duesseldorf: 'NW', saarbruecken: 'SL', dresden: 'SN', magdeburg: 'ST', kiel: 'SH', erfurt: 'TH' },
      europa: { paris: 'FR', berlin: 'DE', rom: 'IT', madrid: 'ES', wien: 'AT', bern: 'CH', prag: 'CZ', bratislava: 'SK', budapest: 'HU', warschau: 'PL', ljubljana: 'SI', zagreb: 'HR', sarajevo: 'BA', belgrad: 'RS', podgorica: 'ME', tirana: 'AL', skopje: 'MK', sofia: 'BG', bukarest: 'RO', minsk: 'BY', kiew: 'UA', chisinau: 'MD', vilnius: 'LT', moskau: 'RU', bruessel: 'BE', luxemburg: 'LU', london: 'GB', oslo: 'NO' },
      britischeinseln: { london: 'ENG', edinburgh: 'SCT', cardiff: 'WLS', belfast: 'NIR', manchester: 'ENG' },
    };
    for (const [base, list] of Object.entries(pairs)) {
      const data = geoData(base)!;
      for (const [city, land] of Object.entries(list)) {
        const at = data.cities![city]!;
        // eine Rastereinheit Spielraum für Städte an der Grenze oder Küste
        const near = [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].some(([dx, dy]) => within(data.land[land]!, [at[0]! + dx!, at[1]! + dy!]));
        expect(near, `${city} in ${land}`).toBe(true);
      }
    }
  });
});
