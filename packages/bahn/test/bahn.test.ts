import { describe, expect, it } from 'vitest';
import { diagonalStep, materialOf, type HeightField } from '@brett-und-blatt/gelaende';
import { TRACK_FORMAT, TRACK_KINDS, TRACK_RULES, VEHICLES, alignment, surveyTrack, travelTicks, validTrack, type Site, type Track, type TrackKind, type TrackPoint } from '../src';

const field = (cm: (i: number, j: number) => number, material = 1, loose = false): Pick<HeightField, 'cm' | 'surface'> =>
  ({ cm, surface: () => ({ material, loose }) });
const flat: Site = { field: field(() => 1000) };
const track = (points: TrackPoint[], kind: TrackKind = 'rail'): Track => ({ format: TRACK_FORMAT, kind, points });
const p = (x: number, z: number, y = 1000, more: Partial<TrackPoint> = {}): TrackPoint => ({ x: x * 100, z: z * 100, y, ...more });
const kinds = (t: Track, site: Site = flat): string[] => surveyTrack(t, site).issues.map((i) => i.kind);
const line = (t: Track) => {
  const made = alignment(t);
  if (!made.ok) throw new Error(JSON.stringify(made.issues));
  return made.value;
};

describe('Verlauf', () => {
  it('teilt eine Gerade in Stücke von höchstens 2 m und verteilt die Höhe gleichmäßig', () => {
    const l = line(track([p(0, 0), p(101, 0, 1202)]));
    expect(l.length).toBeGreaterThanOrEqual(10090);
    expect(l.length).toBeLessThanOrEqual(10110);
    for (let k = 1; k < l.samples.length; k++) expect(l.samples[k]!.x - l.samples[k - 1]!.x).toBeLessThanOrEqual(200);
    expect(l.samples.at(-1)!.y).toBe(1202);
    expect(l.legs[0]!.grade).toBe(20);
  });

  it('legt in einen rechten Winkel einen Kreisbogen, ohne Winkelfunktionen und genau genug', () => {
    for (const [sz, turn] of [[1, 1], [-1, -1]] as const) {
      const l = line(track([p(0, 0), p(200, 0, 1000, { radius: 5000 }), p(200, 200 * sz)]));
      // zwei Geraden zu je 150 m und ein Viertelkreis mit 50 m Halbmesser
      expect(Math.abs(l.length - (30_000 + 5000 * (Math.PI / 2)))).toBeLessThan(40);
      const onArc = l.samples.filter((s) => s.x > 15_000 && s.z * turn < 5_000);
      expect(onArc.length).toBeGreaterThan(30);
      for (const s of onArc) expect(Math.abs(Math.hypot(s.x - 15_000, s.z - 5_000 * turn) - 5_000)).toBeLessThanOrEqual(1);
      expect(Math.abs(l.legs[0]!.length - l.legs[1]!.length)).toBeLessThan(5);
    }
  });

  it('verlangt den Halbmesser, der selbst gewählt wird, und prüft, ob der Bogen passt', () => {
    const corner = (radius?: number): Track => track([p(0, 0), p(100, 0, 1000, radius ? { radius } : {}), p(100, 100)]);
    expect(kinds(corner())).toEqual(['radius']);
    expect(kinds(corner(3999))).toEqual(['radius']);
    expect(kinds(corner(4000))).toEqual([]);
    expect(kinds(corner(10_100))).toEqual(['fit']);
    expect(kinds(track([p(0, 0), p(100, 0), p(200, 5)]))).toEqual([]);
    expect(kinds(track([p(0, 0), p(100, 0, 1000, { radius: 5000 }), p(0, 10)]))).toEqual(['turn']);
    expect(kinds(track([p(0, 0), p(3, 0)]))).toEqual(['too-close']);
    expect(kinds(track([p(0, 0)]))).toEqual(['too-few']);
    expect(kinds(track([p(0, 0), p(7000, 0)]))).toEqual(['too-long']);
  });

  it('meldet zu steile Abschnitte; die Zahnstange hilft nur der Eisenbahn', () => {
    const climb = (kind: TrackKind, rise: number, rack = false): string[] => kinds(track([p(0, 0, 1000, { rack }), p(100, 0, 1000 + rise)], kind));
    expect(climb('rail', 400)).toEqual([]);
    expect(climb('rail', 401)).toEqual(['grade']);
    expect(climb('rail', 1400, true)).toEqual([]);
    expect(climb('wood', 601, true)).toEqual(['grade']);
    expect(climb('path', 1200)).toEqual([]);
  });

  it('erkennt Kreuzungen, aber keine Kehre mit genügend Abstand', () => {
    const r = { radius: 4000 };
    const cross = track([p(0, 0), p(200, 0, 1000, r), p(200, 100, 1000, r), p(100, 100, 1000, r), p(100, -100)], 'rail');
    expect(kinds(cross)).toContain('crossing');
    const hairpin = track([p(0, 0), p(60, 0, 1000, { radius: 600 }), p(60, 14, 1000, { radius: 600 }), p(0, 14)], 'path');
    expect(kinds(hairpin)).toEqual([]);
  });
});

describe('Erdbau', () => {
  it('bewegt auf ebenem Grund in Gleishöhe nichts', () => {
    const s = surveyTrack(track([p(0, 0), p(100, 0)]), flat);
    expect(s.targets).toEqual([]);
    expect(s.earth).toEqual({ cut: 0, fill: 0, balance: 0, haul: 0 });
  });

  it('schüttet einen Damm, dessen Böschung nirgends rutscht, auch schräg zum Raster und in Steigung', () => {
    for (const [a, b] of [[p(0, 0, 1500), p(120, 0, 1500)], [p(3, 1, 1300), p(101, 77, 1750)]] as const) {
      const s = surveyTrack(track([a, b]), flat);
      expect(s.issues).toEqual([]);
      expect(s.earth.cut).toBe(0);
      expect(s.earth.balance).toBe(-s.earth.fill);
      const raised = new Map(s.targets.map((t) => [`${t.i},${t.j}`, t.cm]));
      const at = (i: number, j: number): number => raised.get(`${i},${j}`) ?? 1000;
      const step = materialOf(1).looseStep;
      // Fern vom Planum darf kein Nachbar höher liegen, als die Böschung trägt.
      for (const t of s.targets) {
        for (const [di, dj, max] of [[1, 0, step], [-1, 0, step], [0, 1, step], [0, -1, step], [1, 1, diagonalStep(step)], [1, -1, diagonalStep(step)], [-1, 1, diagonalStep(step)], [-1, -1, diagonalStep(step)]] as const) {
          expect(t.cm - at(t.i + di, t.j + dj)).toBeLessThanOrEqual(max);
        }
      }
    }
  });

  it('gräbt einen Einschnitt, in Fels steiler und damit schmaler als in Erde', () => {
    const t = track([p(0, 0, 500), p(100, 0, 500)]);
    const soil = surveyTrack(t, flat);
    const rock = surveyTrack(t, { field: field(() => 1000, 4) });
    const sand = surveyTrack(t, { field: field(() => 1000, 3, true) });
    expect(soil.earth.fill).toBe(0);
    expect(rock.earth.cut).toBeLessThan(soil.earth.cut);
    expect(sand.earth.cut).toBeGreaterThan(soil.earth.cut);
    // mindestens das Planum: 100 m × 6 m × 5 m
    expect(rock.earth.cut / 25).toBeGreaterThan(3000);
  });

  it('gleicht Einschnitt und Damm aus und rechnet den Förderweg', () => {
    // Gelände steigt nach Osten, das Gleis bleibt eben in der Mitte.
    const slope: Site = { field: field((i) => 500 + i * 20, 1, true) };
    const s = surveyTrack(track([p(0, 0), p(100, 0)]), slope);
    expect(s.earth.cut).toBeGreaterThan(0);
    expect(s.earth.fill).toBeGreaterThan(0);
    expect(Math.abs(s.earth.balance)).toBeLessThan(s.earth.cut / 5);
    expect(s.earth.haul).toBeGreaterThan(0);
  });

  it('meldet zu hohe Dämme, zu tiefe Einschnitte und Böschungen ohne Ende', () => {
    expect(kinds(track([p(0, 0, 2600), p(100, 0, 2600)]))).toContain('too-high');
    expect(kinds(track([p(0, 0, -700), p(100, 0, -700)]))).toContain('too-deep');
    // Quer zum Gleis fällt das Gelände steiler als jede Böschung.
    const steep: Site = { field: field((_, j) => 1000 - j * 160) };
    expect(kinds(track([p(0, 0, 1300), p(100, 0, 1300)]), steep)).toContain('endless-slope');
    expect(kinds(track([p(0, 0, 1300, { build: 'wall' }), p(100, 0, 1300)]), steep)).not.toContain('endless-slope');
  });

  it('ändert mit Stützmauern nur das Planum und rechnet ihre Fläche', () => {
    const wall = surveyTrack(track([p(0, 0, 1400, { build: 'wall' }), p(100, 0, 1400)]), flat);
    const earth = surveyTrack(track([p(0, 0, 1400), p(100, 0, 1400)]), flat);
    expect(wall.targets.every((t) => Math.abs(t.j) <= 1)).toBe(true);
    expect(wall.earth.fill).toBeLessThan(earth.earth.fill / 2);
    expect(wall.wallArea).toBeGreaterThanOrEqual(790);
    expect(wall.wallArea).toBeLessThanOrEqual(810);
    expect(wall.cost.find((c) => c.ware === 'ashlar')!.count).toBeGreaterThanOrEqual(395);
  });
});

describe('Nahtstellen und Kehren', () => {
  const hairpin = (w: number, lower: Partial<TrackPoint> = {}): Track =>
    track([p(0, 0, 1000, lower), p(60, 0, 1500, { radius: 600 }), p(60, w, 1600, { radius: 600 }), p(0, w, 2250)], 'path');

  it('meldet Kehren, deren Arme zu nah in verschiedener Höhe liegen', () => {
    expect(kinds(hairpin(12))).toContain('slide');
    expect(kinds(hairpin(20))).toContain('slide');
  });

  it('meldet eine zugeschüttete Brücke, auch wenn das alte Gelände darunter lag', () => {
    expect(kinds(hairpin(14, { build: 'bridge' }), { field: field(() => 900) })).toContain('bridge-low');
  });

  it('rechnet die Stirnmauer, wo Stützmauer und Damm aneinanderstoßen', () => {
    const s = surveyTrack(track([p(0, 0, 1600), p(50, 0, 1600, { build: 'wall' }), p(100, 0, 1600)]), flat);
    expect(s.issues).toEqual([]);
    expect(s.wallArea).toBeGreaterThan(630);
    expect(s.walled.length).toBeGreaterThan(50);
  });

  it('lässt hinter einer Brücke vor einer Mauer keine Lücke unter dem Gleis', () => {
    const s = surveyTrack(track([p(0, 0, 1600, { build: 'bridge' }), p(50, 0, 1600, { build: 'wall' }), p(100, 0, 1600)]), flat);
    expect(s.targets.find((t) => t.i === 25 && t.j === 0)?.cm).toBe(1600);
  });

  it('hält auch dort, wo im Einschnitt der Stoff wechselt', () => {
    const mixed: Site = { field: { cm: () => 2300, surface: (_, j) => ({ material: j >= 5 ? 3 : 1, loose: j >= 5 }) } };
    const s = surveyTrack(track([p(0, 0), p(100, 0)]), mixed);
    expect(s.issues.filter((i) => i.kind === 'slide')).toEqual([]);
  });

  it('meldet an einem gewöhnlichen Brückenende nichts, auch in Steigung', () => {
    expect(kinds(track([p(0, 1, 1600, { build: 'bridge' }), p(50, 1, 1600), p(100, 1, 1600)]))).toEqual([]);
    expect(kinds(track([p(0, 0, 2000), p(40, 0, 2000, { build: 'bridge' }), p(80, 0, 1520)], 'path'))).toEqual([]);
  });

  it('rechnet die Stirnmauer auch im Einschnitt', () => {
    // 6 m tiefer Einschnitt, 2 × 50 m Mauer = 600 m², dazu die Stirn, soweit die Erde sie nicht selbst hält.
    const s = surveyTrack(track([p(0, 0, 400), p(50, 0, 400, { build: 'wall' }), p(100, 0, 400)]), flat);
    expect(s.issues).toEqual([]);
    expect(s.wallArea).toBeGreaterThan(605);
  });

  it('zählt als Förderweg nur, was vom Einschnitt in den Damm fährt, egal aus welcher Richtung', () => {
    const hill: Site = { field: field((i) => (i < 20 ? 1400 : 1000)) };
    expect(surveyTrack(track([p(0, 0), p(1000, 0)]), hill).earth.haul).toBeLessThan(1000);
    const slope: Site = { field: field((i) => 500 + i * 20, 1, true) };
    const there = surveyTrack(track([p(0, 0), p(100, 0)]), slope).earth.haul;
    const back = surveyTrack(track([p(100, 0), p(0, 0)]), slope).earth.haul;
    expect(Math.abs(there - back)).toBeLessThan(there / 20);
  });

  it('nimmt genau 4 % an, auch über viele Stützpunkte', () => {
    expect(kinds(track([p(0, 0, 1000), p(101, 0, 1404)]))).toEqual([]);
    expect(validTrack({ format: 1, kind: 'path', points: new Array(3) })).toBe(false);
  });
});

describe('Brücken, Sperren, Preis', () => {
  const valley: Site = {
    field: field((i) => (i > 20 && i < 30 ? 200 : 1000)),
    blocked: (i) => (i >= 24 && i <= 26 ? 'water' : null),
  };

  it('führt über Wasser nur eine Brücke', () => {
    expect(kinds(track([p(0, 0), p(120, 0)]), valley)).toContain('water');
    // Die Widerlager sind Mauern, sonst schüttete sich der Damm unter der Brücke ins Wasser.
    const wall = { build: 'wall' } as const;
    const s = surveyTrack(track([p(0, 0, 1000, wall), p(40, 0, 1000, { build: 'bridge' }), p(62, 0, 1000, wall), p(120, 0)]), valley);
    expect(s.issues).toEqual([]);
    expect(s.bridgeLength).toBeGreaterThanOrEqual(2100);
    expect(s.earth.fill).toBe(0);
    expect(s.cost.find((c) => c.ware === 'ashlar')!.count).toBeGreaterThan(80);
  });

  it('füllt einen Graben neben der Strecke nicht mit auf', () => {
    const ditch: Site = { field: field((_, j) => (j === 6 ? 700 : 1000)) };
    expect(surveyTrack(track([p(0, 0), p(100, 0)]), ditch).targets).toEqual([]);
  });

  it('meldet Brücken unter Gelände, zu hohe Brücken und geschützte Orte', () => {
    expect(kinds(track([p(0, 0, 800, { build: 'bridge' }), p(100, 0, 800)]))).toEqual(['bridge-low']);
    expect(kinds(track([p(0, 0, 4200, { build: 'bridge' }), p(100, 0, 4200)]))).toEqual(['bridge-high']);
    const church: Site = { field: flat.field, blocked: (i, j) => (i === 25 && j === 0 ? 'protected' : null) };
    expect(kinds(track([p(0, 0), p(100, 0)]), church)).toEqual(['protected']);
    expect(kinds(track([p(0, 0, 1500, { build: 'bridge' }), p(100, 0, 1500)]), church)).toEqual(['protected']);
  });

  it('berechnet den Preis je 10 m Strecke und rundet erst am Ende auf', () => {
    const s = surveyTrack(track([p(0, 0), p(105, 0)]), flat);
    expect(Object.fromEntries(s.cost.map((c) => [c.ware, c.count]))).toEqual({ rail: 21, sleeper: 53, gravel: 84 });
    expect(Object.keys(TRACK_RULES)).toEqual([...TRACK_KINDS]);
  });

  it('liefert bei gleicher Eingabe dasselbe und nur ganze Zahlen', () => {
    const t = track([p(0, 0), p(137, 11, 1100, { radius: 4321 }), p(201, 140, 1210)]);
    const a = surveyTrack(t, flat);
    expect(surveyTrack(t, flat)).toEqual(a);
    const numbers = [a.earth.cut, a.earth.fill, a.earth.haul, a.wallArea, a.bridgeLength, ...a.ground, ...a.targets.flatMap((x) => [x.i, x.j, x.cm]), ...a.line!.samples.flatMap((x) => [x.x, x.z, x.y, x.s])];
    expect(numbers.every(Number.isInteger)).toBe(true);
  });

  it('prüft fremde Daten auf ihre Form', () => {
    expect(validTrack(track([p(0, 0), p(10, 0)]))).toBe(true);
    expect(validTrack({ format: 1, kind: 'rail', points: [{ x: 0.5, z: 0, y: 0 }] })).toBe(false);
    expect(validTrack({ format: 2, kind: 'rail', points: [] })).toBe(false);
    expect(validTrack({ format: 1, kind: 'maglev', points: [] })).toBe(false);
    expect(validTrack({ format: 1, kind: 'path', points: [{ x: 0, z: 0, y: 0, build: 'tunnel' }] })).toBe(false);
  });
});

describe('Planum und Laufzeit', () => {
  it('legt das Planum auch in Steigung auf die Höhe des Gleises', () => {
    const s = surveyTrack(track([p(0, 0, 1000), p(100, 0, 2200)], 'path'), flat);
    for (const t of s.targets.filter((q) => q.j === 0 && q.i <= 50)) expect(Math.abs(t.cm - (1000 + t.i * 24))).toBeLessThanOrEqual(3);
  });

  it('rechnet auch die längste Strecke mit vielen Bogen in vertretbarer Zeit', () => {
    const points = Array.from({ length: 64 }, (_, n) => p(n * 90, n % 2 ? 30 : 0, 1600, { radius: 4000 }));
    const s = surveyTrack(track(points), flat);
    expect(s.issues).toEqual([]);
    expect(s.targets.length).toBeGreaterThan(10_000);
  });
});

describe('Wegarten', () => {
  const ground = { build: 'ground' } as const;
  // Hang: je 2 m nach Osten 40 cm höher (20 %), darüber eben.
  const hillside: Site = { field: field((i) => 1000 + Math.min(Math.max(i, 0), 40) * 40) };

  it('lässt den Trampelpfad dem Gelände folgen, ohne zu graben und ohne Preis', () => {
    const s = surveyTrack(track([p(0, 0, 1000, ground), p(80, 0, 2600)], 'trail'), hillside);
    expect(s.issues).toEqual([]);
    expect(s.targets).toEqual([]);
    expect(s.cost).toEqual([]);
    expect(s.line!.samples.map((x) => x.y)).toEqual(s.ground);
    expect(s.line!.legs[0]!.grade).toBe(200);
  });

  it('misst die Steigung des Pfads am Gelände, nicht an den Punkten', () => {
    const cliff: Site = { field: field((i) => (i < 20 ? 1000 : 1400)) };
    expect(kinds(track([p(0, 0, 1000, ground), p(80, 0, 1400)], 'trail'), cliff)).toEqual(['grade']);
    const bump: Site = { field: field((i) => (i === 20 ? 1060 : 1000)) };
    expect(kinds(track([p(0, 0, 1000, ground), p(80, 0)], 'trail'), bump)).toEqual([]);
  });

  it('lässt sich durch kurze Abschnitte und krumme Längen nicht täuschen', () => {
    const steep: Site = { field: field((i) => 1000 + i * 160) };
    const points = Array.from({ length: 6 }, (_, n) => p(n * 3, n % 2 ? 3 : 0, 1000, { radius: 200, ...ground }));
    expect(kinds(track(points, 'trail'), steep)).toContain('grade');
    const ditch: Site = { field: field((i) => (i === 10 ? 0 : 1000)) };
    expect(kinds(track([p(0, 0, 1000, ground), p(18, 0, 1000, ground), p(22, 0, 1000, ground), p(40, 0)], 'trail'), ditch)).toContain('grade');
    const cliff: Site = { field: field((i) => (i < 20 ? 1000 : 1140)) };
    for (const end of [79, 80]) expect(kinds(track([p(0, 0, 1000, ground), p(end, 0, 1140)], 'trail'), cliff)).toEqual(['grade']);
  });

  it('schlüpft nicht zwischen schrägen Wasserpunkten durch', () => {
    const river: Site = { field: flat.field, blocked: (i, j) => (i === -j ? 'water' : null) };
    for (let off = 0; off < 200; off += 7) {
      const t = track([{ x: -1400 + off, z: -1600, y: 1000, build: 'ground' }, { x: 1600 + off, z: 1400, y: 1000 }], 'trail');
      expect(kinds(t, river)).toContain('water');
    }
  });

  it('meldet die Stufe unter einer Mauer und jede Stufe einzeln', () => {
    const wall = track([p(0, 0, 1090, { build: 'wall' }), p(40, 0, 1090, ground), p(120, 0)], 'trail');
    expect(kinds(wall)).toContain('step');
    const both = surveyTrack(track([p(0, 0, 1000, ground), p(40, 0, 1200, { build: 'bridge' }), p(60, 0, 1090, ground), p(100, 0)], 'trail'), flat);
    expect(both.issues.filter((i) => i.kind === 'step')).toHaveLength(2);
  });

  it('lässt Kehren eines Pfads eng nebeneinander zu', () => {
    const r = { radius: 200, ...ground };
    expect(kinds(track([p(0, 0, 1000, ground), p(40, 0, 1000, r), p(40, 4, 1000, r), p(0, 4)], 'trail'))).toEqual([]);
  });

  it('erlaubt das Folgen nur beim Trampelpfad', () => {
    expect(kinds(track([p(0, 0, 1000, ground), p(80, 0)], 'path'))).toEqual(['build']);
  });

  it('meldet Wasser und Tabuorte unter dem Pfad', () => {
    const river: Site = { field: flat.field, blocked: (i) => (i === 20 ? 'water' : null) };
    expect(kinds(track([p(0, 0, 1000, ground), p(80, 0)], 'trail'), river)).toEqual(['water']);
  });

  it('führt den Pfad mit einem Steg über den Graben und meldet Stufen am Anschluss', () => {
    const valley: Site = { field: field((i) => (i > 20 && i < 30 ? 600 : 1000)), blocked: (i) => (i >= 24 && i <= 26 ? 'water' : null) };
    const steg = (y: number): Track => track([p(0, 0, y, ground), p(40, 0, y, { build: 'bridge' }), p(60, 0, y, ground), p(100, 0, y)], 'trail');
    const s = surveyTrack(steg(1000), valley);
    expect(s.issues).toEqual([]);
    expect(s.targets).toEqual([]);
    expect(s.bridgeLength).toBeGreaterThanOrEqual(1900);
    expect(s.cost.map((c) => c.ware).sort()).toEqual(['board', 'wood']);
    expect(kinds(steg(1200), valley)).toEqual(['step', 'step']);
  });

  it('baut Damm und Pfad lückenlos aneinander', () => {
    const s = surveyTrack(track([p(0, 0, 1000, ground), p(40, 0), p(80, 0, 1200)], 'trail'), flat);
    expect(s.issues).toEqual([]);
    expect(s.targets.find((t) => t.i === 30 && t.j === 0)!.cm).toBeGreaterThan(1090);
  });

  it('begrenzt die Brückenhöhe je Wegart', () => {
    const high = (kind: TrackKind): string[] => kinds(track([p(0, 0, 1900, { build: 'bridge' }), p(100, 0, 1900)], kind));
    expect(high('trail')).toEqual(['bridge-high']);
    expect(high('road')).toEqual([]);
  });

  it('nimmt die neuen Wegarten in fremden Daten an', () => {
    for (const kind of TRACK_KINDS) expect(validTrack(track([p(0, 0), p(10, 0, 1000, ground)], kind))).toBe(true);
  });
});

describe('Fahrzeiten', () => {
  const times = (t: Track, kind: keyof typeof VEHICLES) => travelTicks(line(t), t.kind, kind);

  it('rechnet in der Ebene Strecke durch Tempo, in ganzen Takten', () => {
    expect(times(track([p(0, 0), p(100, 0)], 'road'), 'coach')).toEqual({ there: 241, back: 241 });
    expect(times(track([p(0, 0), p(100, 0)], 'path'), 'coach')).toEqual({ there: 360, back: 360 });
  });

  it('macht bergauf langsamer als bergab, den Wagen stärker als den Esel', () => {
    const up = track([p(0, 0), p(100, 0, 2000)], 'road');
    const flatRoad = track([p(0, 0), p(100, 0)], 'road');
    for (const v of ['donkey', 'coach'] as const) {
      const t = times(up, v)!;
      expect(t.there).toBeGreaterThan(t.back);
      expect(t.back).toBeGreaterThan(times(flatRoad, v)!.there);
    }
    expect(times(up, 'coach')!.there / times(flatRoad, 'coach')!.there).toBeGreaterThan(times(up, 'donkey')!.there / times(flatRoad, 'donkey')!.there);
  });

  it('lässt jedes Fahrzeug nur auf seine Wege', () => {
    const trail = track([p(0, 0), p(100, 0)], 'trail');
    expect(times(trail, 'donkey')).not.toBeNull();
    expect(times(trail, 'ox-cart')).toBeNull();
    for (const kind of TRACK_KINDS) expect(Object.values(VEHICLES).some((v) => v.speed[kind])).toBe(true);
  });

  it('fährt auf der Zahnstange langsamer', () => {
    const climb = (rack: boolean) => times(track([p(0, 0, 1000, { rack }), p(200, 0, 1600)]), 'train')!.there;
    expect(climb(true)).toBeGreaterThan(climb(false) * 3);
  });
});
