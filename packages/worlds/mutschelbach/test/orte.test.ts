import { describe, expect, it } from 'vitest';
import { ankunftVon, buildWelt, naechsterOrt, ORTE, SPAWN, STADT_R, stadtteilAt, STADTTEILE, tischSpiel } from '../src';

const PORTALE = [
  'kloetzchenland', 'schneeball', 'rumpelpfad', 'sammelfieber', 'gipfelhuepfer',
  'farbenland', 'schneeball-arena',
  'brezelbach-3d', 'dorf', 'spielwiese', 'bewegungslabor', 'vr-app', 'bibliothek', 'pairs', 'whisper-wood', 'color-and-shape',
  'marketplace', 'treasure-ladder', 'color-sorter', 'grafschaft', 'black-peter', 'monastery-garden', 'mill', 'duck-rally', 'figurenzauber', 'figurenzauber-altstadt', 'figurenzauber-schule', 'knowledge-wheel',
  'kniffel', 'chess', 'dominoes', 'turnip-patch', 'market-stalls', 'who-has', 'fruit-bell',
];

describe('Orte der Stadt', () => {
  const welt = buildWelt();
  it('hat alle vierunddreißig Portal-Kennungen genau einmal, in den richtigen Gruppen', () => {
    const portale = ORTE.filter((o) => o.art === 'portal');
    expect(portale.map((o) => (o.art === 'portal' ? o.ziel : '')).sort()).toEqual([...PORTALE].sort());
    const gruppe = (g: string) => portale.filter((o) => o.art === 'portal' && o.gruppe === g).length;
    expect([gruppe('abenteuer'), gruppe('experiment'), gruppe('lernen'), gruppe('ortschaft')]).toEqual([7, 5, 1, 22]);
    // In der neuen Stadt liegt der Minigolf-Park vor dem Tor: Schneeball Royale steht an der Stelle des früheren Golftors.
    expect(ORTE.find((o) => o.id === 'portal-schneeball')).toMatchObject({ x: 21.6, z: 36.6 });
  });

  it('hat eindeutige Kennungen und zwölf Tische, vier je Rubrik', () => {
    expect(new Set(ORTE.map((o) => o.id)).size).toBe(ORTE.length);
    const tische = ORTE.filter((o) => o.art === 'tisch');
    expect(tische.length).toBe(12);
    for (const r of ['brett', 'karten', 'familie']) expect(tische.filter((o) => o.art === 'tisch' && o.rubrik === r).length).toBe(4);
    for (const o of ORTE) {
      if (o.art === 'tisch') expect(o.id).toMatch(/^tisch-(brett|karten|familie)-[1-4]$/);
      if (o.art === 'portal') expect(o.id).toBe(`portal-${o.ziel}`);
      if (o.art === 'ort') expect(o.id).toBe(`ort-${o.ort}`);
    }
  });

  it('liegt jeder Ort in einem Stadtteil innerhalb der Mauer', () => {
    for (const o of ORTE.filter((x) => x.art !== 'portal' || x.gruppe !== 'ortschaft')) {
      expect(Math.abs(o.x) < STADT_R && Math.abs(o.z) < STADT_R, o.id).toBe(true);
      expect(stadtteilAt(o.x, o.z), o.id).not.toBeNull();
    }
    expect(stadtteilAt(0, 0)?.id).toBe('markt');
    expect(stadtteilAt(500, 0)).toBeNull();
    for (const s of STADTTEILE) expect(stadtteilAt(s.ankunft[0], s.ankunft[1])?.id, s.id).toBe(s.id);
  });

  it('hat Ankunftspunkte ohne Blocker, die den Ort selbst als nächsten finden', () => {
    for (const o of ORTE) {
      const a = ankunftVon(o.id)!;
      expect(welt.kollision.blocked(a[0], a[1], 0.4), `${o.id} Ankunft`).toBe(false);
      expect(naechsterOrt(a[0], a[1])?.id, o.id).toBe(o.id);
    }
    expect(ankunftVon('gibt-es-nicht')).toBeNull();
    expect(welt.kollision.blocked(SPAWN[0], SPAWN[1], 0.4)).toBe(false);
  });

  it('liefert für jeden Tisch ein Spiel, das täglich wechselt', () => {
    const jetzt = Date.UTC(2026, 11, 21);
    for (const o of ORTE.filter((x) => x.art === 'tisch')) {
      expect(tischSpiel(o, jetzt).length, o.id).toBeGreaterThan(0);
    }
    const spiele = ORTE.filter((x) => x.art === 'tisch' && x.rubrik === 'brett').map((x) => tischSpiel(x, jetzt));
    expect(new Set(spiele).size).toBe(4);
  });

  it('bleibt deterministisch', () => {
    const b = buildWelt();
    expect(b.teile).toEqual(welt.teile);
  });
});

describe('Wege und Schilder (Feinschliff)', () => {
  const welt = buildWelt();
  /** Flächenfüllung auf einem 1,2-m-Raster ab dem Spawn; `r` ist der Platzbedarf der Figur. */
  function erreichbar(r: number): (x: number, z: number) => boolean {
    const S = 1.2;
    const key = (i: number, j: number) => `${i},${j}`;
    const gesehen = new Set<string>();
    const start: [number, number] = [Math.round(SPAWN[0] / S), Math.round(SPAWN[1] / S)];
    const todo = [start];
    gesehen.add(key(...start));
    while (todo.length) {
      const [i, j] = todo.pop()!;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const a = i + di;
        const b = j + dj;
        if (gesehen.has(key(a, b)) || Math.abs(a * S) > STADT_R + 6 || Math.abs(b * S) > STADT_R + 6) continue;
        if (welt.kollision.blocked(a * S, b * S, r)) continue;
        gesehen.add(key(a, b));
        todo.push([a, b]);
      }
    }
    return (x, z) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => gesehen.has(key(Math.round(x / S) + di!, Math.round(z / S) + dj!)));
  }

  it('erreicht jeden Ort vom Spawn aus', () => {
    const da = erreichbar(0.4);
    for (const o of ORTE.filter((x) => x.art !== 'portal' || x.gruppe !== 'ortschaft')) expect(da(o.ankunft[0], o.ankunft[1]), o.id).toBe(true);
  });

  it('hält die Wege zu den Vierteln mindestens 3 m breit', () => {
    const da = erreichbar(1.5);
    for (const s of STADTTEILE) expect(da(s.ankunft[0], s.ankunft[1]), s.id).toBe(true);
    // Mitte der Plätze: Portalplatz, Laborhalle, Brettgasse.
    for (const [x, z] of [[33.6, 36], [-33.6, 34], [-30, -27.6]] as const) expect(da(x, z), `${x},${z}`).toBe(true);
  });
});

describe('Schilderatlas', () => {
  it('passt mit allen Schildern und Tischschildern in 2048 × 4096 Pixel', async () => {
    const { SCHILDER, packeRegale, zellGroesse } = await import('../src');
    const { schildPpm } = await import('../src/atlas');
    const zellen = new Map<string, { w: number; h: number }>();
    for (const s of SCHILDER) {
      for (const t of [s.text, s.textRueck ?? s.text]) zellen.set(`${s.stil}|${t}|${s.sub}|${s.breite}|${s.hoehe}`, zellGroesse(s.breite, s.hoehe, schildPpm(s)));
    }
    for (let i = 0; i < 12; i += 1) zellen.set(`tisch${i}`, zellGroesse(3.2, 0.85));
    const { hoehe } = packeRegale([...zellen.values()], 2048);
    expect(hoehe).toBeLessThanOrEqual(2048);
  });
});
