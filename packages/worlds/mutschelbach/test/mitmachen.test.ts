import { stempelBild } from '../src/stempelBilder';
import { WorldMotionTracker, MUTSCHELBACH_TRAVEL_TARGETS } from '@brett-und-blatt/online';
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import {
  BOOT_PLATZ,
  BOOT_SITZ_Y,
  GAESTE,
  GASTHOF_PLAETZE,
  HORST_REICHWEITE,
  ORTE,
  STEMPEL_LAENDER,
  STEMPEL_REICHWEITE,
  WASSER_Y,
  alleStempel,
  amBoot,
  bootsLage,
  bootsRunde,
  bootsSchritt,
  buildWelt,
  gasthof,
  gasthofAn,
  greifHorste,
  imBoot,
  standHoehe,
  stempelAn,
  stempelBuch,
  stempelStellen,
  stempelZahl,
  type Fahrt,
  type Welt,
} from '../src';
import { echazAuen } from '../src/auen';
import { sitzplaetze } from '../src/sitzen';
import { auenOrte } from '../src/auenOrte';
import { baueBiome } from '../src/biome';
import { ALLE_BIOME } from '../src/biome/index';
import { fernOrte } from '../src/fernKacheln';
import { Kollision } from '../src/kollision';
import { baueNebenTore } from '../src/nebenwelt';
import { LANDSCHAFTEN } from '../src/landschaften';

const welt = buildWelt();
const biome = baueBiome(welt, ALLE_BIOME);
const tore = baueNebenTore(welt);
const fern = fernOrte(welt);
const zier = new Kollision([...biome.blocker, ...tore.blocker, ...fern.blocker]);
const zierBoxen = [...biome.gross, ...tore.teile, ...fern.gross, ...echazAuen(welt).teile.filter((t) => !/grass|lily|flower|plant/.test(t.model)), ...auenOrte(welt).teile].map((t) => placementBox(t));
const steg = auenOrte(welt).orte.some((o) => o.id === 'entensteg');

/** Die Welt mit einem Bau der Baustelle: ein Haus von 6 × 6 m an dieser Stelle. */
function bebaut(x: number, z: number, basis: Welt = welt): Welt {
  const y = basis.relief.y(x, z);
  const blocker = [...basis.blocker, { x0: x - 3, z0: z - 3, x1: x + 3, z1: z + 3, from: 'editor', y0: y - 1, y1: y + 6 }];
  return { ...basis, blocker, kollision: new Kollision(blocker), teile: [...basis.teile, { kit: 'fantasy-town-kit', model: 'wall-block', pos: [x, y, z], scale: [6, 6, 6], from: 'editor' }] };
}

describe('Stempelrundgang', () => {
  const stellen = stempelStellen(welt);

  it('hat in jedem der neun Länder eine Stelle auf dem ersten Platz', () => {
    expect(STEMPEL_LAENDER.map((l) => l.id)).toEqual(['echaz-auen', 'buchenwald', 'sonnensteine', 'streuobstwiese', 'achalm', 'savanne', 'bambusberge', 'regenwald', 'wueste']);
    expect(stellen.map((s) => s.id)).toEqual(STEMPEL_LAENDER.map((l) => l.id));
    for (const l of STEMPEL_LAENDER) expect(LANDSCHAFTEN.find((e) => e.id === l.id)?.name).toBe(l.name);
  });

  it('steht frei: nicht in Pflanzen, Orten oder Horsten, neben dem Horst seines Landes', () => {
    const horste = greifHorste(welt);
    for (const s of stellen) {
      const l = STEMPEL_LAENDER.find((e) => e.id === s.id)!;
      for (const [x, z] of l.plaetze) {
        expect(zier.blocked(x, z, 1.2), `${s.id} ${x},${z}`).toBe(false);
        expect(zierBoxen.some((b) => x > b.min[0] - 0.8 && x < b.max[0] + 0.8 && z > b.min[2] - 0.8 && z < b.max[2] + 0.8), `${s.id} ${x},${z}`).toBe(false);
      }
      const h = horste.find((e) => e.id === s.id)!;
      const d = Math.hypot(h.x - s.x, h.z - s.z);
      expect(d, s.id).toBeGreaterThan(HORST_REICHWEITE + STEMPEL_REICHWEITE - 0.5);
      expect(d, s.id).toBeLessThan(16);
      expect(stempelAn(stellen, s.x + 1, s.z)?.id).toBe(s.id);
    }
  });

  it('weicht Gebautem aus und fehlt, wenn alles verbaut ist', () => {
    const l = STEMPEL_LAENDER[1]!;
    let w = bebaut(...l.plaetze[0]!);
    const neu = stempelStellen(w).find((s) => s.id === l.id)!;
    expect([neu.x, neu.z]).not.toEqual(l.plaetze[0]);
    for (const p of l.plaetze) w = bebaut(p[0], p[1], w);
    expect(stempelStellen(w).some((s) => s.id === l.id)).toBe(false);
  });

  it('zählt nur eigene Kennungen und zeigt sie im Stempelbuch', () => {
    expect(stempelZahl(new Set(['achalm', 'mond']))).toBe(1);
    expect(alleStempel(new Set(STEMPEL_LAENDER.map((l) => l.id)))).toBe(true);
    const buch = stempelBuch(new Set(['achalm']));
    expect(buch.sections[0]!.entries.filter((e) => e.found).map((e) => e.id)).toEqual(['achalm']);
  });
});

describe('Gasthof der fernen Tiere', () => {
  const g = gasthof(welt)!;

  it('steht im Gelehrtenviertel in der Stadt, abseits der anderen Orte', () => {
    expect([g.x, g.z]).toEqual(GASTHOF_PLAETZE[0]);
    for (const o of ORTE) for (const gast of g.gaeste) expect(Math.hypot(o.x - gast.x, o.z - gast.z)).toBeGreaterThan(3);
    expect(g.teile.length).toBeGreaterThan(20);
    expect(g.teile.every((t) => !welt.teile.includes(t))).toBe(true);
  });

  it('jeder Gast ist ansprechbar, ohne dass eine Bank ihm das Fenster nimmt', () => {
    expect(new Set(g.gaeste.map((x) => x.id)).size).toBe(GAESTE.length);
    for (const gast of g.gaeste) {
      expect(gasthofAn(g, gast.x, gast.z)).toBe(gast.id);
      expect(g.kollision.blockedAt(gast.x + 1, gast.z, 0.3, g.y) && g.kollision.blockedAt(gast.x - 1, gast.z, 0.3, g.y)).toBe(false);
      for (const p of sitzplaetze(g.teile)) expect(Math.hypot(p.x - gast.x, p.z - gast.z)).toBeGreaterThan(1.4);
    }
    expect(gasthofAn(g, g.tafel.x, g.tafel.z)).toBe('tafel');
    expect(gasthofAn(g, 0, 0)).toBe(null);
    // Die Tür ist von außen erreichbar.
    expect(welt.kollision.blockedAt(g.tafel.x, g.tafel.z, 0.35, g.y) || g.kollision.blockedAt(g.tafel.x, g.tafel.z, 0.35, g.y)).toBe(false);
  });

  it('weicht Bauten der Baustelle aus und fehlt, wenn alle Plätze verbaut sind', () => {
    let w = bebaut(...GASTHOF_PLAETZE[0]!);
    const neu = gasthof(w)!;
    expect([neu.x, neu.z]).toEqual(GASTHOF_PLAETZE[1]);
    for (const p of GASTHOF_PLAETZE) w = bebaut(p[0] + 3, p[1], w);
    expect(gasthof(w)).toBe(null);
  });
});

describe('Boot auf der Echaz', () => {
  const runde = bootsRunde(welt, steg)!;

  it('hat die ganze Runde: Wasser, ruhig, am Ende wieder am Steg', () => {
    expect(steg).toBe(true);
    expect(runde.laenge).toBeGreaterThan(140);
    for (const [x, z] of runde.punkte) {
      expect(welt.relief.y(x, z), `${x},${z}`).toBeLessThan(WASSER_Y - 0.35);
      // Am Steg und seinen Pfählen vorbei.
      expect(x > 37.6 && x < 42 && z < 284, `${x},${z}`).toBe(false);
    }
    const f: Fahrt = { runde, s: 0 };
    let t = 0;
    while (!bootsSchritt(f, 0.1) && t < 300) t += 0.1;
    expect(t).toBeGreaterThan(60);
    expect(t).toBeLessThan(140);
    const l = bootsLage(f);
    expect(Math.hypot(l.x - BOOT_PLATZ[0], l.z - BOOT_PLATZ[1])).toBeLessThan(0.2);
    expect(amBoot(runde, runde.steg[0], runde.steg[2])).toBe(true);
    expect(amBoot(runde, 0, 0)).toBe(false);
  });

  it('löst beim Server keine Rücksetzer aus: Einsteigen, Fahren, Aussteigen an beliebiger Stelle', () => {
    const tracker = new WorldMotionTracker();
    let t = 0;
    const check = (pos: [number, number, number], flags = 0) => expect(tracker.check(pos, flags, t, [], MUTSCHELBACH_TRAVEL_TARGETS).ok, `${pos} ${t}`).toBe(true);
    check([...runde.steg]);
    const f: Fahrt = { runde, s: 0 };
    let fertig = false;
    while (!fertig) {
      t += 100;
      fertig = bootsSchritt(f, 0.1);
      const l = bootsLage(f);
      check([l.x, BOOT_SITZ_Y, l.z], 1 << 6);
      // Aussteigen: Sprung zurück an den Steg mit Sprung-Merkmal (eine Kopie prüft, ohne die Fahrt zu stören).
      if (Math.round(f.s) % 40 === 0) {
        const probe = new WorldMotionTracker();
        probe.check([...runde.steg], 0, 0);
        probe.check([l.x, BOOT_SITZ_Y, l.z], 1 << 6, 120_000);
        expect(probe.check([...runde.steg], 1 << 5, 120_100).ok).toBe(true);
      }
    }
  });

  it('andere erkennen das Boot am Sitzen auf dem Wasser, nicht an Bänken oder Greifen', () => {
    const [x, z] = runde.punkte[40]!;
    expect(imBoot([x, BOOT_SITZ_Y, z], true)).toBe(true);
    expect(imBoot([x, BOOT_SITZ_Y, z], false)).toBe(false);
    expect(imBoot([x, 12, z], true)).toBe(false);
    expect(imBoot([0, BOOT_SITZ_Y, 0], true)).toBe(false);
  });

  it('fährt kürzer oder gar nicht, wenn etwas ins Wasser gebaut ist; ohne Steg steigt man am Ufer ein', () => {
    const kurz = bootsRunde(bebaut(72, 286.8), steg)!;
    expect(kurz.laenge).toBeLessThan(runde.laenge);
    let w = bebaut(72, 286.8);
    w = bebaut(20, 282, w);
    w = bebaut(44, 285, w);
    expect(bootsRunde(w, steg)).toBe(null);
    const ufer = bootsRunde(welt, false)!;
    expect(ufer.steg[1]).toBeGreaterThan(WASSER_Y + 0.2);
    expect(standHoehe(welt.relief, ufer.steg[0], ufer.steg[2])).toBeCloseTo(ufer.steg[1]);
  });
});

describe('Stempelbilder (#1802)', () => {
  it('jedes Land hat sein eigenes Bild, im Buch erst nach dem Stempeln', () => {
    const bilder = STEMPEL_LAENDER.map((l) => stempelBild(l.id, l.farbe));
    expect(bilder.every((b) => b?.startsWith('data:image/svg+xml;utf8,'))).toBe(true);
    expect(new Set(bilder).size).toBe(STEMPEL_LAENDER.length);
    const [eins, zwei] = stempelBuch(new Set(['achalm'])).sections[0]!.entries.filter((e) => e.id === 'achalm' || e.id === 'savanne');
    expect([eins!.icon?.kind, zwei!.icon]).toEqual(['image', null]);
  });
});
