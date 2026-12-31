import { MUTSCHELBACH_SCENE_MAX_X, MUTSCHELBACH_TRAVEL_TARGETS, WORLD_NET_RADIUS, WorldMotionTracker, WORLD_POSE_FLAG_TELEPORT } from '@brett-und-blatt/online';
import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { tierInfo } from '@brett-und-blatt/weltbau';
import { describe, expect, it } from 'vitest';
import { gesperrt } from '../src/biome';
import { albwegDistance, begrenze } from '../src/ferne';
import { Kollision } from '../src/kollision';
import { nebenAnkunft, nebenweltAn, nebenwelten, spielAnkunft } from '../src/nebenwelt/index';
import type { TorWeltId } from '../src/nebenwelt/typen';
import { TOR_PLAETZE, baueNebenTore, torFront } from '../src/nebenwelt/tore';
import { ORTE } from '../src/orte';
import { blattFuer, karteBauen } from '../src/schnellreise';
import { buildWelt } from '../src/welt';

const welt = buildWelt('mutschelbach-1');
const szenen = Object.values(nebenwelten());

/** Alle Punkte (Raster 0,5 m), die man von der Ankunft aus zu Fuß erreicht. */
function erreichbar(n: (typeof szenen)[number]): Set<string> {
  const k = new Kollision(n.blocker);
  const start = [Math.round(n.ankunft[0] * 2), Math.round(n.ankunft[1] * 2)] as const;
  const gesehen = new Set<string>([start.join()]);
  const offen: (readonly [number, number])[] = [start];
  while (offen.length) {
    const [i, j] = offen.pop()!;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      if (gesehen.has(`${a},${b}`) || k.blocked(a / 2, b / 2, 0.4)) continue;
      // Raus darf es nicht gehen.
      expect(Math.abs(a / 2 - n.mitte[0])).toBeLessThan(n.halb);
      expect(Math.abs(b / 2 - n.mitte[1])).toBeLessThan(n.halb);
      gesehen.add(`${a},${b}`);
      offen.push([a, b]);
    }
  }
  return gesehen;
}

describe('Tore in der Stadt (#2258)', () => {
  const { tore, blocker } = baueNebenTore(welt);

  it('stehen an ihrem ersten Platz, abseits von Wegen und Orten', () => {
    expect(tore.map((t) => [t.welt, t.x, t.z])).toEqual([
      ['hoehlen', TOR_PLAETZE.hoehlen[0]![0], TOR_PLAETZE.hoehlen[0]![1]],
      ['miniatur', TOR_PLAETZE.miniatur[0]![0], TOR_PLAETZE.miniatur[0]![1]],
    ]);
    for (const t of tore) {
      expect(gesperrt(t.x, t.z)).toBe(false);
      expect(albwegDistance(t.x, t.z)).toBeGreaterThan(12);
      for (const o of ORTE) expect(Math.hypot(o.x - t.x, o.z - t.z)).toBeGreaterThan(20);
    }
  });

  it('lassen den Platz davor frei', () => {
    const k = new Kollision([...welt.blocker, ...blocker]);
    for (const t of tore) expect(k.blocked(t.front[0], t.front[1], 0.5)).toBe(false);
  });

  it('weichen Gebautem aus; das Gebaute bleibt, wie es war', () => {
    const [x, z] = TOR_PLAETZE.miniatur[0]!;
    const haus = { kit: 'fantasy-town-kit', model: 'planks', pos: [x, 0, z] as [number, number, number], rotY: 0 as const, scale: 2, from: 'bau' };
    const teile = [...welt.teile, haus];
    const kopie = JSON.stringify(haus);
    const gebaut = baueNebenTore({ ...welt, teile }).tore.find((t) => t.welt === 'miniatur')!;
    expect([gebaut.x, gebaut.z]).not.toEqual([x, z]);
    expect(JSON.stringify(haus)).toBe(kopie);
  });
});

describe('Nebenwelten', () => {
  it('liegen jenseits dessen, was alte Stände annehmen, und vor der neuen Grenze', () => {
    for (const n of szenen) {
      expect(n.mitte[0] - n.halb).toBeGreaterThan(WORLD_NET_RADIUS);
      expect(n.mitte[0] + n.halb).toBeLessThan(MUTSCHELBACH_SCENE_MAX_X);
      expect(nebenweltAn(n.ankunft[0], n.ankunft[1])?.id).toBe(n.id);
      // `begrenze` zieht niemanden in die Stadt zurück.
      expect(begrenze(n.ankunft[0], n.ankunft[1])).toEqual([n.ankunft[0], n.ankunft[1]]);
    }
    expect(nebenweltAn(0, 0)).toBeNull();
  });

  it('sind von Wänden umschlossen; Rücktor und alle Plätze sind erreichbar', () => {
    for (const n of szenen) {
      const da = erreichbar(n);
      const nah = (x: number, z: number, r: number) => [...da].some((p) => Math.hypot(Number(p.split(',')[0]) / 2 - x, Number(p.split(',')[1]) / 2 - z) <= r);
      expect(nah(n.ausgang[0], n.ausgang[1], 2), `${n.id}: Rücktor`).toBe(true);
      for (const o of n.orte) expect(nah(o.x, o.z, o.r * 0.6), `${n.id}: ${o.name}`).toBe(true);
    }
  });

  it('führen am Ameisenhügel in das Spiel und stellen Zurückkommende daneben ab', () => {
    const n = nebenwelten().miniatur;
    const s = n.spiel!;
    expect(s.id).toBe('ameisenbau');
    const an = nebenAnkunft(spielAnkunft(s.id))!;
    expect(new Kollision(n.blocker).blocked(an.x, an.z, 0.4)).toBe(false);
    expect(erreichbar(n).has(`${Math.round(an.x * 2)},${Math.round(an.z * 2)}`)).toBe(true);
    expect(Math.hypot(an.x - s.x, an.z - s.z)).toBeLessThan(s.r);
    // Weit weg vom Rücktor, damit sich die beiden Fenster nie überdecken.
    expect(Math.hypot(n.ausgang[0] - s.x, n.ausgang[1] - s.z)).toBeGreaterThan(s.r + 5);
    expect(nebenAnkunft('portal-minigolf')).toBeNull();
  });

  it('nutzen nur Modelle aus dem Manifest', () => {
    for (const n of szenen) {
      for (const t of n.teile) expect(hasKenneyModel(t), `${t.kit}/${t.model}`).toBe(true);
      for (const w of n.wesen) if (w.a !== 'bewohner') expect(hasKenneyModel(tierInfo(w.a))).toBe(true);
    }
    for (const t of baueNebenTore(welt).teile) expect(hasKenneyModel(t), `${t.kit}/${t.model}`).toBe(true);
  });

  it('haben eigene Karten; Leute aus anderen Szenen stehen nicht darauf', () => {
    const [h, m] = szenen as [(typeof szenen)[number], (typeof szenen)[number]];
    const drin = karteBauen([h.ankunft[0], h.ankunft[1]], [[0, 0], [m.ankunft[0], m.ankunft[1]], [h.mitte[0], h.mitte[1]]]);
    expect(drin.filter((p) => p.kind === 'player')).toHaveLength(1);
    expect(blattFuer(h.ankunft[0], h.ankunft[1]).titel).toBe(h.name);
    expect(karteBauen([0, 0], [[h.ankunft[0], h.ankunft[1]]]).filter((p) => p.kind === 'player')).toHaveLength(0);
  });
});

describe('Sprünge durch die Tore im Netz', () => {
  it('Raum und Empfänger lassen hinein und zurück zu, auch ohne den Ort je besucht zu haben', () => {
    for (const n of szenen) {
      for (const platz of TOR_PLAETZE[n.id as TorWeltId]) {
        const [fx, fz] = torFront(platz);
        const draussen = [fx, welt.relief.y(fx, fz), fz] as const;
        const drinnen = [n.ankunft[0], 0, n.ankunft[1]] as const;
        const hin = new WorldMotionTracker();
        hin.check(draussen, 0, 0, [], MUTSCHELBACH_TRAVEL_TARGETS);
        expect(hin.check(drinnen, WORLD_POSE_FLAG_TELEPORT, 3000, [], MUTSCHELBACH_TRAVEL_TARGETS).ok).toBe(true);
        // Wer erst drinnen dazukam, kennt das Tor noch nicht.
        const zurueck = new WorldMotionTracker();
        zurueck.check(drinnen, 0, 0, [], MUTSCHELBACH_TRAVEL_TARGETS);
        expect(zurueck.check(draussen, WORLD_POSE_FLAG_TELEPORT, 3000, [], MUTSCHELBACH_TRAVEL_TARGETS).ok).toBe(true);
      }
    }
  });
});
