import { describe, expect, it } from 'vitest';
import {
  GOLF_BALL_RADIUS,
  GOLF_LEVELS,
  GOLF_MAX_STROKES,
  aimFromDrag,
  createBall,
  holeScore,
  loadBestTotal,
  moverRect,
  playShot,
  saveBestTotal,
  scoreWord,
  shoot,
  stepBall,
  surfaceAt,
  type GolfBall,
  type GolfLevel,
} from '../src/console/minigolf/golfCourse';
import { parseRoute, paths } from '../src/lib/router';

function copy(b: GolfBall): GolfBall {
  return { ...b };
}

/** Strahlsuche: wie viele Schläge braucht ein einfacher Spieler höchstens? Gibt null zurück, wenn keine Lösung gefunden wird. */
function solve(level: GolfLevel, maxDepth: number): number | null {
  let beam: GolfBall[] = [createBall(level)];
  for (let depth = 1; depth <= maxDepth; depth++) {
    const next: GolfBall[] = [];
    for (const start of beam) {
      for (let a = 0; a < 360; a += 4) {
        for (const p of [0.25, 0.5, 0.8, 1]) {
          const b = copy(start);
          playShot(level, b, (a * Math.PI) / 180, p);
          if (b.phase === 'sunk' && b.strokes < GOLF_MAX_STROKES) return depth;
          if (b.phase === 'aim' && !b.splashed) next.push(b);
        }
      }
    }
    next.sort((a, b) => Math.hypot(a.x - level.hole.x, a.z - level.hole.z) - Math.hypot(b.x - level.hole.x, b.z - level.hole.z));
    // Je Meterfeld nur der Beste, sonst drängen sich alle Kugeln vor dem Hindernis.
    const cells = new Map<string, GolfBall>();
    for (const b of next) {
      const key = `${Math.round(b.x)}:${Math.round(b.z)}`;
      if (!cells.has(key)) cells.set(key, b);
    }
    beam = [...cells.values()].slice(0, 40);
  }
  return null;
}

describe('Minigolf: Bahnen', () => {
  it('hat sechs Bahnen mit eindeutigen Kennungen', () => {
    expect(GOLF_LEVELS).toHaveLength(6);
    expect(new Set(GOLF_LEVELS.map((l) => l.id)).size).toBe(6);
  });

  for (const level of GOLF_LEVELS) {
    it(`${level.id}: Abschlag und Loch liegen frei auf Gras innerhalb der Fläche`, () => {
      for (const p of [level.tee, level.hole]) {
        expect(p.x).toBeGreaterThan(GOLF_BALL_RADIUS);
        expect(p.x).toBeLessThan(level.w - GOLF_BALL_RADIUS);
        expect(p.z).toBeGreaterThan(GOLF_BALL_RADIUS);
        expect(p.z).toBeLessThan(level.d - GOLF_BALL_RADIUS);
        expect(surfaceAt(level, p.x, p.z)).toBe('grass');
        for (const w of level.walls) {
          const inside = p.x > w.x - 0.5 && p.x < w.x + w.w + 0.5 && p.z > w.z - 0.5 && p.z < w.z + w.d + 0.5;
          expect(inside).toBe(false);
        }
      }
    });

    it(`${level.id}: ist in höchstens ${level.par + 2} Schlägen lösbar`, () => {
      const n = solve(level, level.par + 2);
      expect(n).not.toBeNull();
    }, 60_000);
  }
});

describe('Minigolf: Physik', () => {
  const wiese = GOLF_LEVELS[0]!;

  it('ist deterministisch', () => {
    const a = createBall(wiese);
    const b = createBall(wiese);
    playShot(wiese, a, 0.1, 0.7);
    playShot(wiese, b, 0.1, 0.7);
    expect(a).toEqual(b);
  });

  it('bleibt nach dem Schlag liegen und zählt den Schlag', () => {
    const b = createBall(wiese);
    expect(playShot(wiese, b, 0.3, 0.4)).toBeGreaterThan(0);
    expect(b.phase).toBe('aim');
    expect(b.strokes).toBe(1);
    expect(Math.hypot(b.vx, b.vz)).toBe(0);
  });

  it('verlässt die Fläche nie', () => {
    const b = createBall(wiese);
    shoot(b, 0.9, 1);
    for (let i = 0; i < 3000 && b.phase === 'rolling'; i++) {
      stepBall(wiese, b);
      expect(b.x).toBeGreaterThanOrEqual(GOLF_BALL_RADIUS - 1e-9);
      expect(b.x).toBeLessThanOrEqual(wiese.w - GOLF_BALL_RADIUS + 1e-9);
      expect(b.z).toBeGreaterThanOrEqual(GOLF_BALL_RADIUS - 1e-9);
      expect(b.z).toBeLessThanOrEqual(wiese.d - GOLF_BALL_RADIUS + 1e-9);
    }
  });

  it('ein sanfter Schlag zum Loch fällt hinein', () => {
    const b = createBall(wiese);
    playShot(wiese, b, 0, 0.62);
    // Sanft zu kurz oder lang ist möglich; mit Nachschlag auf der Linie fällt er.
    for (let i = 0; i < 4 && b.phase === 'aim'; i++) {
      const dx = wiese.hole.x - b.x;
      const dz = wiese.hole.z - b.z;
      playShot(wiese, b, Math.atan2(dz, dx), Math.min(1, Math.hypot(dx, dz) / 12));
    }
    expect(b.phase).toBe('sunk');
  });

  it('ein sehr harter Schlag fliegt über das Loch', () => {
    const b = createBall(wiese);
    shoot(b, 0, 1);
    let sunkAt = -1;
    for (let i = 0; i < 400 && stepBall(wiese, b) !== 'sunk'; i++) {
      if (b.phase !== 'rolling') break;
    }
    if ((b.phase as string) === 'sunk') sunkAt = 1;
    expect(sunkAt).toBe(-1);
  });

  it('Sand bremst stärker als Gras, Eis weniger', () => {
    const distance = (surface: 'sand' | 'ice' | 'grass'): number => {
      const level: GolfLevel = {
        ...wiese,
        w: 60,
        hole: { x: 59, z: 3 },
        zones: surface === 'grass' ? [] : [{ surface, x: 0, z: 0, w: 60, d: 4 }],
      };
      const b = createBall(level);
      playShot(level, b, 0, 0.5);
      return b.x - level.tee.x;
    };
    expect(distance('sand')).toBeLessThan(distance('grass'));
    expect(distance('ice')).toBeGreaterThan(distance('grass'));
  });

  it('Wasser setzt den Ball ohne Strafschlag zurück', () => {
    const teich = GOLF_LEVELS.find((l) => l.id === 'teich')!;
    const b = createBall(teich);
    playShot(teich, b, 0, 0.5);
    expect(b.splashed).toBe(true);
    expect(b.x).toBe(teich.tee.x);
    expect(b.strokes).toBe(1);
    expect(b.phase).toBe('aim');
  });

  it('prallt an der Bande ab statt hindurchzufliegen', () => {
    const knick = GOLF_LEVELS.find((l) => l.id === 'knick')!;
    const b = createBall(knick);
    b.x = 4.5;
    b.z = 5;
    b.restX = b.x;
    b.restZ = b.z;
    playShot(knick, b, 0, 0.6);
    const wall = knick.walls[0]!;
    expect(b.x).toBeLessThan(wall.x);
  });

  it('Klopfer schwingen hin und her und schieben den Ball nicht ins Innere', () => {
    const klopfer = GOLF_LEVELS.find((l) => l.id === 'klopfer')!;
    const m = klopfer.movers[0]!;
    const zs = new Set<number>();
    for (let t = 0; t < 1000; t += 50) zs.add(Math.round(moverRect(m, t).z * 100));
    expect(zs.size).toBeGreaterThan(3);
    const b = createBall(klopfer);
    b.x = 6.6;
    b.z = 2;
    for (let i = 0; i < 2000; i++) {
      stepBall(klopfer, b);
      const r = moverRect(m, b.clock);
      const inside = b.x > r.x + 0.05 && b.x < r.x + r.w - 0.05 && b.z > r.z + 0.05 && b.z < r.z + r.d - 0.05;
      expect(inside).toBe(false);
    }
  });

  it('nach dem letzten erlaubten Schlag zählt die Bahn trotzdem', () => {
    const b = createBall(wiese);
    b.strokes = GOLF_MAX_STROKES - 1;
    playShot(wiese, b, Math.PI / 2, 0.2);
    expect(b.phase as string).toBe('sunk');
    expect(holeScore(b)).toBe(GOLF_MAX_STROKES);
  });
});

describe('Minigolf: Eingabe und Ergebnis', () => {
  it('zieht entgegen der Schlagrichtung wie eine Schleuder', () => {
    const a = aimFromDrag(-2, 0)!;
    expect(a.angle).toBeCloseTo(0);
    expect(a.power).toBeCloseTo(2 / 3);
    expect(aimFromDrag(0.01, 0)).toBeNull();
    expect(aimFromDrag(10, 0)!.power).toBe(1);
  });

  it('benennt Ergebnisse freundlich', () => {
    expect(scoreWord(1, 3)).toBe('Ass!');
    expect(scoreWord(3, 3)).toBe('Par!');
    expect(scoreWord(7, 3)).toBe('Geschafft');
  });

  it('merkt sich nur den besten Wert auf dem Gerät', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(loadBestTotal(store)).toBeNull();
    expect(saveBestTotal(20, store)).toBe(20);
    expect(saveBestTotal(25, store)).toBe(20);
    expect(saveBestTotal(18, store)).toBe(18);
    expect(loadBestTotal(store)).toBe(18);
  });

  it('hat eine Adresse', () => {
    expect(parseRoute('#/minigolf')).toEqual({ name: 'minigolf' });
    expect(parseRoute(paths.minigolf)).toEqual({ name: 'minigolf' });
  });
});
