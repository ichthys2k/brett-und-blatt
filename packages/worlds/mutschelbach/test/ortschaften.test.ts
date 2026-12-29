import { aufKartenOrt } from '../src/kartenSperren';
import { BRUECKEN } from '../src/brueckenOrte';
import { KARTEN_ORTE } from '../src/kartenorte';
import { EBEN_OBEN, FLUSSBRUECKE_HERKUNFT, brueckenHoehe, standHoehe } from '../src/bruecke';
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { ALBTRAUF_HOEHE, AUFSTIEG, ZAHNSTANGE_STEIGUNG, felsKante } from '../src/albtrauf';
import { dorfHausFlaechen } from '../src/doerferBau';
import { BAUFLAECHEN, ORTSCHAFTEN, inOrtschaft, ortschaft, ortschaftAn, type DorfId, type WeilerId } from '../src/ortschaften';
import { HAEUSER_JE_ORT, hausFlaechen } from '../src/ortschaftenBau';
import { ORTE, ankunftVon, naechsterOrt } from '../src/orte';
import { flussDistance } from '../src/geografie';
import { linienAbstand } from '../src/linie';
import { WASSER_Y, buildRelief } from '../src/relief';
import { TRASSEN, ZAHNSTANGE } from '../src/trassen';
import { buildWelt } from '../src/welt';

const STAEDTE = ['betzingen', 'pfullingen', 'metzingen'] as const;
const DOERFER = ORTSCHAFTEN.filter((o) => o.dorf && !o.weiler);
const WEILER = ORTSCHAFTEN.filter((o) => o.weiler);
const GROSS = ['betzingen', 'pfullingen', 'eningen', 'mittelstadt', 'lichtenstein'];
const relief = buildRelief();
const welt = buildWelt();

describe('Kleinstädte', () => {
  it('haben je etwa 15 Häuser, die sich nicht überschneiden und trocken stehen', () => {
    for (const id of STAEDTE) {
      const o = ortschaft(id);
      expect(HAEUSER_JE_ORT(id), id).toBe(15);
      const h = hausFlaechen(id);
      for (let i = 0; i < h.length; i += 1) {
        for (let j = i + 1; j < h.length; j += 1) {
          const [a, b] = [h[i]!, h[j]!];
          expect(a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0, `${o.id} ${i}/${j}`).toBe(false);
        }
        for (const [x, z] of [[h[i]!.x0, h[i]!.z0], [h[i]!.x1, h[i]!.z1], [h[i]!.x1, h[i]!.z0], [h[i]!.x0, h[i]!.z1]] as const) expect(relief.y(x, z), `${o.id} ${i}`).toBeCloseTo(0, 6);
      }
    }
  });

  it('gibt jedem der zehn Dörfer 6 bis 10 Häuser auf ebenem Grund, ohne Überschneidung', () => {
    expect(DOERFER).toHaveLength(10);
    for (const o of DOERFER) {
      const h = dorfHausFlaechen(o.id as DorfId);
      expect(h.length, o.id).toBeGreaterThanOrEqual(6);
      expect(h.length, o.id).toBeLessThanOrEqual(10);
      for (let i = 0; i < h.length; i += 1) {
        const a = h[i]!;
        for (const b of h.slice(i + 1)) expect(a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0, o.id).toBe(false);
        for (const [x, z] of [[a.x0, a.z0], [a.x1, a.z1], [a.x1, a.z0], [a.x0, a.z1]] as const) expect(relief.y(x, z), o.id).toBeCloseTo(0, 6);
      }
    }
  });

  it('gibt jedem der sieben Weiler 3 bis 5 Häuser auf ebenem Grund', () => {
    expect(WEILER).toHaveLength(7);
    for (const o of WEILER) {
      const h = dorfHausFlaechen(o.id as WeilerId);
      expect(h.length, o.id).toBeGreaterThanOrEqual(3);
      expect(h.length, o.id).toBeLessThanOrEqual(5);
      for (const a of h) for (const [x, z] of [[a.x0, a.z0], [a.x1, a.z1], [a.x1, a.z0], [a.x0, a.z1]] as const) expect(relief.y(x, z), o.id).toBeCloseTo(0, 6);
      expect(welt.teile.some((t) => t.from === `${o.id}-wahrzeichen`), o.id).toBe(true);
    }
  });

  it('halten die Bauflächen eben und frei', () => {
    for (const [name, f] of Object.entries(BAUFLAECHEN)) {
      const seite = GROSS.includes(name) ? 128 : 24;
      expect([f.x1 - f.x0, f.z1 - f.z0], name).toEqual([seite, seite]);
      for (let x = f.x0; x <= f.x1; x += 4) for (let z = f.z0; z <= f.z1; z += 4) expect(relief.y(x, z), `${name} ${x}/${z}`).toBeCloseTo(0, 6);
      for (const t of welt.teile) {
        const [x, , z] = t.pos;
        // In Betzingen steht dort die Figurenzauber-Schule samt Portal (`kartenorte.ts`).
        if (aufKartenOrt(x, z)) continue;
        expect(x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1, `${name}: ${t.model} ${x}/${z}`).toBe(false);
      }
    }
  });

  it('halten die Wege eben (Gütertrasse höchstens 5 %), bis auf die Brücke in Betzingen', () => {
    for (const o of ORTSCHAFTEN) {
      for (let i = o.ebenAb; i + 1 < o.weg.length; i += 1) {
        const [ax, az] = o.weg[i]!;
        const [bx, bz] = o.weg[i + 1]!;
        const lang = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t < lang; t += 2) {
          const [x, z] = [ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang];
          if (Math.abs(x + 362.5) < 22 && Math.abs(z + 105) < 4) continue;
          expect(relief.y(x, z), `${o.id} ${Math.round(x)}/${Math.round(z)}`).toBeCloseTo(0, 6);
        }
      }
    }
  });

  it('lassen sich vom Wegende bis zum Platz und zum Portal begehen', () => {
    for (const o of ORTSCHAFTEN) {
      for (let i = 0; i + 1 < o.weg.length; i += 1) {
        const [ax, az] = o.weg[i]!;
        const [bx, bz] = o.weg[i + 1]!;
        const lang = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t < lang - 3; t += 1) {
          const [x, z] = [ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang];
          // Auf dem Platz steht der Brunnen in der Mitte.
          if (!o.dorf && Math.hypot(x - o.x, z - o.z) < 3) continue;
          expect(welt.kollision.blockedAt(x, z, 0.4, 0.8), `${o.id} ${Math.round(x)}/${Math.round(z)}`).toBe(false);
        }
      }
      // In Lichtenstein steht das Portal oben an der Burg (`kartenorte.ts`, eigene Prüfung dort).
      if (o.id === 'lichtenstein') continue;
      const portal = ORTE.find((p) => p.art === 'portal' && p.gruppe === 'ortschaft' && Math.hypot(p.x - o.x, p.z - o.z) < 20)!;
      const a = ankunftVon(portal.id)!;
      expect(welt.kollision.blocked(a[0], a[1], 0.4), o.id).toBe(false);
      expect(naechsterOrt(a[0], a[1])?.id).toBe(portal.id);
    }
  });

  it('lassen keine Bäume in Orten wachsen und führen Wasser im Mühlkanal', () => {
    for (const t of welt.teile) if (t.from === 'wald') expect(inOrtschaft(t.pos[0], t.pos[2]), `${t.pos[0]}/${t.pos[2]}`).toBe(false);
    expect(relief.y(-372, -50)).toBeLessThan(WASSER_Y - 0.5);
    const rad = welt.teile.find((t) => t.from === 'betzingen-muehle' && t.model === 'watermill')!;
    expect(placementBox(rad).min[1]).toBeLessThan(WASSER_Y);
    expect(ortschaft('betzingen').name).toBe('Betzingen');
  });

  it('hält die Trassen frei von Bäumen und, bis auf die Flussquerungen und den Aufstieg, eben', () => {
    for (const t of TRASSEN) {
      for (let i = 0; i + 1 < t.punkte.length; i += 1) {
        const [ax, az] = t.punkte[i]!;
        const [bx, bz] = t.punkte[i + 1]!;
        const lang = Math.hypot(bx - ax, bz - az);
        for (let d = 0; d < lang; d += 3) {
          const [x, z] = [ax + ((bx - ax) * d) / lang, az + ((bz - az) * d) / lang];
          expect(inOrtschaft(x, z), t.id).toBe(true);
          if (flussDistance(x, z) < 45) continue;
          expect(Math.abs(relief.y(x, z)), `${t.id} ${Math.round(x)}/${Math.round(z)}`).toBeLessThan(0.3);
        }
      }
    }
    for (const t of welt.teile) if (t.from === 'wald' || t.from === 'streu') for (const s of TRASSEN) expect(linienAbstand(t.pos[0], t.pos[2], s.punkte), `${s.id} ${t.model} ${t.pos[0]}/${t.pos[2]}`).toBeGreaterThan(5);
  });
});

describe('Albtrauf beim Schlösschen Lichtenstein', () => {
  it('fällt an der Kante steil ab, oben liegt eine Hochfläche', () => {
    for (const x of [270, 290, 310, 330]) {
      const kante = felsKante(x);
      expect(relief.y(x, kante - 8), `${x}`).toBeLessThan(10);
      expect(relief.y(x, kante + 4), `${x}`).toBeCloseTo(ALBTRAUF_HOEHE, 0);
      expect(relief.steigung(x, kante - 2), `${x}`).toBeGreaterThan(2);
    }
    expect(KARTEN_ORTE.find((k) => k.id === 'burg')!.lage[1]).toBeGreaterThan(ALBTRAUF_HOEHE);
  });

  it('lässt sich über den Aufstieg zu Fuß ersteigen', () => {
    let [x, z] = AUFSTIEG[0]!;
    for (const [zx, zz] of AUFSTIEG.slice(1)) {
      for (let n = 0; n < 2000 && Math.hypot(zx - x, zz - z) > 1; n += 1) {
        const d = Math.hypot(zx - x, zz - z);
        [x, z] = welt.gehe(x, z, ((zx - x) / d) * 0.4, ((zz - z) / d) * 0.4, 0.4);
      }
      expect(Math.hypot(zx - x, zz - z), `${zx}/${zz}: ${x.toFixed(1)}/${z.toFixed(1)} ${relief.y(x, z).toFixed(1)}`).toBeLessThanOrEqual(1);
    }
    expect(relief.y(x, z)).toBeCloseTo(ALBTRAUF_HOEHE, 0);
  });
});

describe('Bahnbrücken', () => {
  const bahn = BRUECKEN.filter((b) => b.eben);

  it('tragen jeden Flussübergang der Bahnstreifen', () => {
    for (const t of TRASSEN) {
      for (let i = 0; i + 1 < t.punkte.length; i += 1) {
        const [ax, az] = t.punkte[i]!;
        const [bx, bz] = t.punkte[i + 1]!;
        const lang = Math.hypot(bx - ax, bz - az);
        for (let d = 0; d < lang; d += 1) {
          const [x, z] = [ax + ((bx - ax) * d) / lang, az + ((bz - az) * d) / lang];
          if (relief.y(x, z) < -0.3) expect(brueckenHoehe(x, z), `${t.id} ${Math.round(x)}/${Math.round(z)}`).toBe(EBEN_OBEN);
        }
      }
    }
  });

  it('sind eben, ohne Gleise, zu Fuß zu überqueren und im Editor fest', () => {
    expect(bahn).toHaveLength(5);
    for (const b of bahn) {
      const ort = (l: number): [number, number] => (b.achse === 'z' ? [b.x, l] : [l, b.z]);
      const mitte = b.achse === 'z' ? b.z : b.x;
      for (const s of [-1, 1]) expect(relief.y(...ort(mitte + s * b.mitteHalb)), b.id).toBeCloseTo(0, 1);
      let [x, z] = ort(mitte - b.mitteHalb - 3);
      const [zx, zz] = ort(mitte + b.mitteHalb + 3);
      for (let n = 0; n < 400 && Math.hypot(zx - x, zz - z) > 0.5; n += 1) {
        const d = Math.hypot(zx - x, zz - z);
        [x, z] = welt.gehe(x, z, ((zx - x) / d) * 0.4, ((zz - z) / d) * 0.4, 0.4);
        expect(standHoehe(relief, x, z), b.id).toBeGreaterThan(-0.15);
      }
      expect(Math.hypot(zx - x, zz - z), b.id).toBeLessThanOrEqual(0.5);
    }
    const teile = welt.teile.filter((t) => t.from === FLUSSBRUECKE_HERKUNFT);
    expect(teile.length).toBeGreaterThan(20);
  });
});

describe('Zahnstange der Echazbahn', () => {
  /** Punkte alle 2 m entlang der Zahnstange mit ihrer Weglänge. */
  const punkte = ZAHNSTANGE.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = ZAHNSTANGE[i]!;
    const lang = Math.hypot(bx - ax, bz - az);
    return Array.from({ length: Math.ceil(lang / 2) }, (_, k) => [ax + ((bx - ax) * k * 2) / lang, az + ((bz - az) * k * 2) / lang] as const);
  });

  it('schließt an den ebenen Streifen an und endet oben am Schloss', () => {
    expect(TRASSEN.find((t) => t.id === 'echazbahn')!.punkte.at(-1)).toEqual(ZAHNSTANGE[0]);
    expect(relief.y(...ZAHNSTANGE[0]!)).toBeCloseTo(0, 6);
    expect(relief.y(...ZAHNSTANGE.at(-1)!)).toBeCloseTo(ALBTRAUF_HOEHE, 6);
  });

  it('steigt gleichmäßig, ist quer eben und baumfrei', () => {
    expect(ZAHNSTANGE_STEIGUNG).toBeLessThan(0.18);
    let vorher = 0;
    for (const [i, [x, z]] of punkte.entries()) {
      const h = relief.y(x, z);
      // In den Kehren mittelt die Weglänge: kleine Abweichungen von der Geraden sind erlaubt, nie bergab oder steiler als 24 %.
      expect(h - vorher, `${i}: ${Math.round(x)}/${Math.round(z)}`).toBeGreaterThanOrEqual(-0.05);
      expect(h - vorher, `${i}: ${Math.round(x)}/${Math.round(z)}`).toBeLessThan(0.48);
      vorher = h;
      expect(inOrtschaft(x, z), `${x}/${z}`).toBe(true);
    }
    for (const t of welt.teile) if (t.from === 'wald' || t.from === 'streu') expect(linienAbstand(t.pos[0], t.pos[2], ZAHNSTANGE), `${t.model} ${t.pos[0]}/${t.pos[2]}`).toBeGreaterThan(5);
    for (let i = 0; i + 1 < ZAHNSTANGE.length; i += 1) {
      const [[ax, az], [bx, bz]] = [ZAHNSTANGE[i]!, ZAHNSTANGE[i + 1]!];
      const lang = Math.hypot(bx - ax, bz - az);
      const [mx, mz, qx, qz] = [(ax + bx) / 2, (az + bz) / 2, -(bz - az) / lang, (bx - ax) / lang];
      expect(Math.abs(relief.y(mx + qx * 4, mz + qz * 4) - relief.y(mx - qx * 4, mz - qz * 4)), `${mx}/${mz}`).toBeLessThan(0.4);
    }
  });

  it('lässt sich zu Fuß befahren wie begehen', () => {
    let [x, z] = ZAHNSTANGE[0]!;
    for (const [zx, zz] of ZAHNSTANGE.slice(1)) {
      for (let n = 0; n < 2000 && Math.hypot(zx - x, zz - z) > 1; n += 1) {
        const d = Math.hypot(zx - x, zz - z);
        [x, z] = welt.gehe(x, z, ((zx - x) / d) * 0.4, ((zz - z) / d) * 0.4, 0.4);
      }
      expect(Math.hypot(zx - x, zz - z), `${zx}/${zz}: ${x.toFixed(1)}/${z.toFixed(1)}`).toBeLessThanOrEqual(1);
    }
  });
});

describe('Ortsanzeige', () => {
  it('nennt auf jedem Platz den Namen des Orts', () => {
    for (const o of ORTSCHAFTEN) expect(ortschaftAn(o.x, o.z)?.name).toBe(o.name);
  });
  it('nennt auf freiem Feld keinen Ort', () => {
    expect(ortschaftAn(0, 0)).toBeNull();
  });
});
