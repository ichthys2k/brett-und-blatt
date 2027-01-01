/*
 * Nichts in der neuen Stadt hängt zusammenhanglos in der Luft (#2577): Jedes platzierte Teil steht auf dem Boden oder
 * berührt etwas, das seinerseits getragen wird (anderes Teil oder Hauskörper). Fahnentücher liegen mit ihrer Stange an
 * einer Wand oder einem Mast an. Eigene Netze der Bühne (`ui/`) sieht dieser Test nicht.
 */
import { describe, expect, it } from 'vitest';
import { placementBox, type KenneyBox } from '@brett-und-blatt/kenney3d/light';
import { markt } from '../src/markt';
import { muehle } from '../src/muehle';
import { BOXEN } from '../src/parcours';
import { parcoursTeile } from '../src/parcoursKenney';
import { skizzenKaesten } from '../src/parcoursSkizze';
import { marbachBlocker } from '../src/pferd/marbach';
import type { WeltTeil } from '../src/spec';
import { spielorteAn } from '../src/spielorte';
import { mitSpielorten } from '../src/spielorte/welt';
import { HAUS_TRAUFE } from '../src/stadtNeu/hausNetz';
import { abstandMauer } from '../src/stadtNeu/plan';
import { mitNeuerStadt } from '../src/stadtNeu/viertel';
import { holeSpielWelt, mitBlockern } from '../src/welt';

/** So viel Spalt gilt noch als Berührung (Meter). */
const FUGE = 0.08;

/** Bewusst frei Stehendes: Herkunft, Modell und warum. */
const AUSNAHMEN: readonly (readonly [RegExp, RegExp, string])[] = [
  [/^portal-schneeball-arena$/, /^snowman$/, 'steht auf der runden Platte, die `ui/Orte.tsx` als eigenes Netz zeichnet (`portalDeko.ts`)'],
];

const grund = holeSpielWelt();
const welt = mitNeuerStadt(mitSpielorten(mitBlockern(grund, [...grund.blocker, ...marbachBlocker(grund.relief.y)]), spielorteAn('', true)), true);
const teile: WeltTeil[] = [
  ...welt.teile,
  ...[muehle(welt), markt(welt)].flatMap((o) => (o && 'teile' in o ? (o.teile as WeltTeil[]).map((t) => ({ ...t, from: 'geschichte' })) : [])),
];
const haeuser: KenneyBox[] = (welt.zeilenHaeuser ?? []).map((h) => ({ min: [h.cx - h.w / 2, 0, h.cz - h.d / 2], max: [h.cx + h.w / 2, HAUS_TRAUFE + 1.2, h.cz + h.d / 2] }));

const beruehrt = (a: KenneyBox, b: KenneyBox): boolean => [0, 1, 2].every((i) => a.min[i]! - FUGE <= b.max[i]! && b.min[i]! - FUGE <= a.max[i]!);

/** Steht die Box irgendwo unter sich auf dem Boden? */
function amBoden({ min, max }: KenneyBox): boolean {
  let hoch = -Infinity;
  for (const x of [min[0], (min[0] + max[0]) / 2, max[0]]) for (const z of [min[2], (min[2] + max[2]) / 2, max[2]]) hoch = Math.max(hoch, welt.relief.y(x, z));
  return min[1] <= hoch + 0.15;
}

const boxen = [...teile.map((t) => placementBox(t)), ...haeuser];
const raster = new Map<string, number[]>();
const felder = (b: KenneyBox): string[] => {
  const out: string[] = [];
  for (let i = Math.floor((b.min[0] - FUGE) / 8); i <= Math.floor((b.max[0] + FUGE) / 8); i += 1) {
    for (let k = Math.floor((b.min[2] - FUGE) / 8); k <= Math.floor((b.max[2] + FUGE) / 8); k += 1) out.push(`${i},${k}`);
  }
  return out;
};
boxen.forEach((b, n) => {
  for (const f of felder(b)) (raster.get(f) ?? raster.set(f, []).get(f)!).push(n);
});
const nahe = (b: KenneyBox): number[] => felder(b).flatMap((f) => raster.get(f) ?? []);

/** In der neuen Stadt samt Vorland (Laufweg, Auslauf vor den Toren). */
const inDerStadt = (t: WeltTeil): boolean => abstandMauer(t.pos[0], t.pos[2]) <= 60;

describe('neue Stadt: nichts schwebt', () => {
  it('jedes Teil steht auf dem Boden oder hängt an etwas, das steht', () => {
    const getragen = new Set<number>();
    const offen: number[] = [];
    // Häuser und alles außerhalb der Stadt tragen ohne Prüfung.
    boxen.forEach((b, n) => {
      const t = teile[n];
      if (!t || !inDerStadt(t) || amBoden(b) || AUSNAHMEN.some(([f, m]) => f.test(t.from) && m.test(t.model))) {
        getragen.add(n);
        offen.push(n);
      }
    });
    while (offen.length) {
      const b = boxen[offen.pop()!]!;
      for (const m of nahe(b)) {
        if (getragen.has(m) || !beruehrt(b, boxen[m]!)) continue;
        getragen.add(m);
        offen.push(m);
      }
    }
    const schwebt = teile.flatMap((t, n) => (getragen.has(n) ? [] : [`${t.from} ${t.model} [${t.pos.map((v) => v.toFixed(2)).join(', ')}]`]));
    expect(schwebt).toEqual([]);
  });

  it('jedes Fahnentuch liegt mit seiner Stange an einer Wand oder einem Mast', () => {
    const lose: string[] = [];
    teile.forEach((t, n) => {
      if (!t.model.startsWith('banner-') || !inDerStadt(t)) return;
      const { min, max } = boxen[n]!;
      // Die Stange sitzt oben; hinter dem Tuch (entgegen der lokalen x-Achse) muss in ihrer Höhe etwas sein.
      const w = ((t.rotY ?? 0) * Math.PI) / 180;
      const [nx, nz] = [Math.round(Math.cos(w)), Math.round(-Math.sin(w))];
      const [cx, cz] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
      const dick = (nx ? max[0] - min[0] : max[2] - min[2]) / 2;
      const [px, pz] = [cx - nx * (dick + 0.04), cz - nz * (dick + 0.04)];
      const y = max[1] - 0.05;
      const traegt = nahe(boxen[n]!).some((m) => {
        const q = boxen[m]!;
        return m !== n && !teile[m]?.model.startsWith('banner-') && px >= q.min[0] && px <= q.max[0] && pz >= q.min[2] && pz <= q.max[2] && y >= q.min[1] && y <= q.max[1];
      });
      if (!traegt) lose.push(`${t.from} ${t.model} [${t.pos.map((v) => v.toFixed(2)).join(', ')}]`);
    });
    expect(lose).toEqual([]);
  });

  it('der Schmuck des Glockenlaufs steht auf der Strecke oder am Boden', () => {
    // Die Plattformen selbst schweben mit Absicht: Es ist ein Sprungparcours.
    const schmuck = /^(tree|tree-pine|flowers|flowers-tall|mushrooms|plant|rocks|hedge|flag|arrow|sign)$/;
    const lose = parcoursTeile()
      .filter((t) => typeof t.scale === 'number' && schmuck.test(t.model))
      .filter((t) => {
        const { min } = placementBox(t);
        return !(min[1] < 0.15 || BOXEN.some((b) => Math.abs(min[1] - b.y1) < 0.15 && t.pos[0] >= b.x0 - 0.1 && t.pos[0] <= b.x1 + 0.1 && t.pos[2] >= b.z0 - 0.1 && t.pos[2] <= b.z1 + 0.1));
      });
    expect(lose.map((t) => `${t.model} ${t.pos.map((v) => v.toFixed(1)).join(',')}`)).toEqual([]);
  });

});

describe('Skizze des Glockenlaufs (Blick vom Drachen)', () => {
  it('bleibt sparsam und deckt die ganze Strecke', () => {
    const kaesten = skizzenKaesten();
    expect(kaesten.length * 12).toBeLessThan(2000);
    for (const b of BOXEN) expect(kaesten.some((k) => k.min[0] === b.x0 && k.max[1] === b.y1 && k.min[2] === b.z0), b.id).toBe(true);
  });
});
