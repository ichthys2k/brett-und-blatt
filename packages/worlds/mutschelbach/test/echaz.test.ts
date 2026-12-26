import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import type { CharacterMoveInput } from '@brett-und-blatt/physik3d/light';
import { hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { BRUECKE_DICKE, BRUECKE_OBEN, BRUECKE_Z, brueckenStuecke, kameraHoehe, standHoehe, tiefeKamera, wasserSensoren } from '../src/bruecke';
import { BRUECKEN } from '../src/brueckenOrte';
import { ACHALM, ECHAZ, echazDistance, neckarDistance } from '../src/geografie';
import { MUTSCHEL_HUD } from '../src/hud';
import { dauerColliders, weltAbschnitte, weltColliders } from '../src/physik';
import { BETT_Y, MAX_STEIGUNG, WASSER_Y, buildRelief } from '../src/relief';
import { WELT_ALT, WELT_SEED } from '../src/spec';
import { buildWelt } from '../src/welt';

const welt = buildWelt(WELT_SEED);
const colliders = weltColliders(welt);
const ruhe: CharacterMoveInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, climbAxis: 0 };
const DT = 1 / 60;

/** Bis hierher fließt die Echaz durchs Land; weiter außen mündet sie ins Meer. */
const FLUSS_ENDE = 1950;

/** Stellen auf der Flusslinie (alle `abstand` m) mit der Querrichtung, diesseits der Küste. */
function flussStellen(abstand: number): { x: number; z: number; nx: number; nz: number }[] {
  const out: { x: number; z: number; nx: number; nz: number }[] = [];
  for (let i = 0; i + 1 < ECHAZ.length; i += 1) {
    const [ax, az] = ECHAZ[i]!;
    const [bx, bz] = ECHAZ[i + 1]!;
    const len = Math.hypot(bx - ax, bz - az);
    for (let s = abstand / 2; s < len; s += abstand) {
      const x = ax + ((bx - ax) * s) / len;
      const z = az + ((bz - az) * s) / len;
      if (Math.hypot(x, z) < FLUSS_ENDE) out.push({ x, z, nx: -(bz - az) / len, nz: (bx - ax) / len });
    }
  }
  return out;
}

/** Weiter außen als das feste Höhenfeld kommt der Boden wie im Spiel aus den Abschnitten. */
async function figur(x: number, y: number, z: number) {
  const boden = Math.hypot(x, z) > WELT_ALT - 100 ? { colliders: dauerColliders(welt), sections: weltAbschnitte(welt) } : { colliders };
  const sim = await WorldPhysicsSimulation.create({ spawn: [x, y, z], ...boden, sensors: wasserSensoren(), character: { walkSpeed: 5.5, sprintSpeed: 9.5 } });
  let state = sim.getState();
  return {
    sim,
    lauf(input: Partial<CharacterMoveInput>, schritte: number) {
      for (let i = 0; i < schritte; i += 1) state = sim.step({ ...ruhe, ...input }, DT).state;
      return state;
    },
  };
}

describe('Schwimmbare Echaz (#2249)', () => {
  it('ist entlang der ganzen Flusslinie tief genug zum Tauchen und bleibt schmal', () => {
    const r = buildRelief(WELT_SEED);
    for (const { x, z, nx, nz } of flussStellen(20)) {
      expect(WASSER_Y - r.y(x, z)).toBeGreaterThan(2);
      // An der Mündung liegt neben der Echaz der Neckar.
      if (neckarDistance(x, z) < 25) continue;
      // In Betzingen zweigt der Mühlkanal ab (`ortschaften.ts`).
      if (Math.abs(x + 340) < 45 && Math.abs(z + 56) < 40) continue;
      // 12 m neben der Linie ist man an Land.
      for (const s of [-1, 1]) expect(r.y(x + nx * 12 * s, z + nz * 12 * s)).toBeGreaterThan(WASSER_Y);
    }
  });

  it('ändert das Gelände abseits des Flusses nicht (Stadt, Umland, Burgweg, Kuppe)', () => {
    const r = buildRelief(WELT_SEED);
    // Höhen abseits der Flüsse (Achalm seit dem Umzug nach Osten an ihrer neuen Stelle).
    for (const [x, z, y] of [[0, 0, 0], [0, 260, 4.6347], [0, 300, 3.7287], [300, 200, 1.1569], [-500, 400, 1.2051], [ACHALM.x, ACHALM.z, 49.6]] as const) expect(r.y(x, z)).toBeCloseTo(y, 3);
    expect(echazDistance(0, BRUECKE_Z)).toBeLessThan(1);
    expect(r.y(0, BRUECKE_Z)).toBeCloseTo(BETT_Y, 6);
  });

  it('hat unter der Brücke Platz für Schwimmer und flache Stufen', () => {
    expect(BRUECKE_OBEN - BRUECKE_DICKE).toBeGreaterThan(WASSER_Y - 1 + 1.4 + 0.3);
    const hoehen = [0, ...brueckenStuecke().map((s) => s.oben), 0];
    for (let i = 1; i < hoehen.length; i += 1) expect(Math.abs(hoehen[i]! - hoehen[i - 1]!)).toBeLessThan(0.35);
  });

  for (const richtung of [1, -1]) {
    it(`läuft mit Physik trocken über die Brücke nach ${richtung > 0 ? 'Süden' : 'Norden'}`, async () => {
      const start = BRUECKE_Z - 24 * richtung;
      const f = await figur(0, standHoehe(welt.relief, 0, start) + 0.1, start);
      let tiefste = Infinity;
      let hoechste = -Infinity;
      let s = f.lauf({}, 30);
      for (let i = 0; i < 1200 && (s.pos[2] - BRUECKE_Z) * richtung < 22; i += 1) {
        s = f.lauf({ moveZ: richtung }, 1);
        tiefste = Math.min(tiefste, s.pos[1]);
        hoechste = Math.max(hoechste, s.pos[1]);
        expect(s.swim?.mode ?? 'none', s.pos.map((v) => v.toFixed(2)).join(' ')).toBe('none');
      }
      expect((s.pos[2] - BRUECKE_Z) * richtung).toBeGreaterThanOrEqual(22);
      expect(tiefste).toBeGreaterThan(-0.2);
      expect(hoechste).toBeGreaterThan(BRUECKE_OBEN - 0.1);
      f.sim.dispose();
    });
  }

  it('geht auch mit dem einfachen Gehen (gehe) in echten Schrittweiten über die Brücke, von beiden Seiten', () => {
    // Gehen und Rennen bei 60 und 120 Bildern je Sekunde.
    for (const schritt of [5.5 / 120, 5.5 / 60, 9.5 / 60]) {
      for (const richtung of [1, -1]) {
        for (const x0 of [0, 2.5, -2.5]) {
          let [x, z] = [x0, BRUECKE_Z - 18 * richtung] as [number, number];
          let hoechste = -Infinity;
          for (let i = 0; i < 2000 && (z - BRUECKE_Z) * richtung < 17; i += 1) {
            [x, z] = welt.gehe(x, z, 0, schritt * richtung, 0.4);
            if (Math.abs(z - BRUECKE_Z) <= 15) hoechste = Math.max(hoechste, standHoehe(welt.relief, x, z));
            expect(standHoehe(welt.relief, x, z)).toBeGreaterThan(-0.2);
          }
          expect((z - BRUECKE_Z) * richtung, `${x0} ${schritt} ${richtung}`).toBeGreaterThanOrEqual(17);
          expect(hoechste).toBeCloseTo(BRUECKE_OBEN, 6);
        }
      }
    }
  });

  it('bleibt beim geraden Lauf nahe am Rand nicht am Geländer hängen', async () => {
    for (const x of [-2.9, -2.7, 2.7, 2.9]) {
      for (const richtung of [1, -1]) {
        const start = BRUECKE_Z - 18 * richtung;
        const f = await figur(x, standHoehe(welt.relief, x, start) + 0.1, start);
        f.lauf({}, 30);
        const s = f.lauf({ moveZ: richtung }, 60 * 9);
        expect((s.pos[2] - BRUECKE_Z) * richtung, `${x} ${richtung}: ${s.pos.join(' ')}`).toBeGreaterThan(18);
        f.sim.dispose();
      }
    }
  }, 60_000);

  it('schwimmt, taucht, taucht wieder auf und schwimmt unter der Brücke durch', async () => {
    const f = await figur(-20, WASSER_Y - 1, 278);
    let s = f.lauf({}, 120);
    expect(s.swim?.mode).toBe('swim');
    expect(WASSER_Y - s.pos[1]).toBeCloseTo(1, 1);
    // Duck-Taste: hinunter bis fast zur Sohle.
    s = f.lauf({ climbAxis: -1 }, 120);
    expect(s.swim?.mode).toBe('dive');
    expect(s.pos[1]).toBeLessThan(WASSER_Y - 1.6);
    expect(s.pos[1]).toBeGreaterThan(BETT_Y - 0.1);
    // Springen halten: wieder an die Oberfläche.
    s = f.lauf({ jumpHeld: true }, 90);
    s = f.lauf({}, 90);
    expect(s.swim?.mode).toBe('swim');
    // Dem Fluss entlang (leicht nach Süden) unter dem Steg hindurch.
    let unterDurch = false;
    for (let i = 0; i < 1500 && s.pos[0] < 20; i += 1) {
      const lenk = Math.max(-0.5, Math.min(0.5, (280 + 0.1 * s.pos[0] - s.pos[2]) * 0.2));
      s = f.lauf({ moveX: 1, moveZ: lenk }, 1);
      if (Math.abs(s.pos[0]) < 3) {
        unterDurch = true;
        expect(s.pos[1] + 1.4).toBeLessThan(BRUECKE_OBEN - BRUECKE_DICKE);
      }
    }
    expect(unterDurch).toBe(true);
    expect(s.pos[0]).toBeGreaterThanOrEqual(20);
    f.sim.dispose();
  });

  it('bleibt unter dem Steg am Ufer nicht stecken', async () => {
    for (const seite of [-1, 1]) {
      const f = await figur(0, WASSER_Y - 1, 280);
      f.lauf({}, 40);
      f.lauf({ moveZ: seite }, 240);
      f.lauf({ moveZ: -seite }, 60);
      const s = f.lauf({ moveX: 1 }, 600);
      expect(s.pos[0]).toBeGreaterThan(8);
      f.sim.dispose();
    }
  });

  it('leert unter Wasser nur den Luftvorrat, ohne Folgen', async () => {
    const f = await figur(-20, WASSER_Y - 1, 278);
    f.lauf({}, 60);
    const s = f.lauf({ climbAxis: -1 }, 60 * 30);
    expect(s.swim?.mode).toBe('dive');
    expect(s.swim?.airMs).toBe(0);
    expect(s.pos[1]).toBeGreaterThan(BETT_Y - 0.1);
    f.sim.dispose();
  });

  it('kommt an beiden Ufern wieder an Land, entlang des ganzen Flusses', async () => {
    const haengt: string[] = [];
    // Weiter außen läuft die Echaz ins Meer (`FLUSS_ENDE`).
    // Direkt unter dem Steg ist kein Platz zum Aussteigen; dort schwimmt man erst darunter hervor (Stellen daneben: x = ±8).
    const neben = [-8, 8].map((x) => ({ x, z: 280 + 0.1 * x, nx: -0.0995, nz: 0.995 }));
    // Ebenso bei den anderen Brücken.
    const frei = (p: { x: number; z: number }) => BRUECKEN.every((b) => b.id === 'echaz' || Math.hypot(p.x - b.x, p.z - b.z) >= 8);
    const stellen = [...flussStellen(45).filter((p) => Math.abs(p.x) >= 8 && frei(p)), ...neben];
    for (const { x, z, nx, nz } of stellen) {
      for (const seite of [-1, 1]) {
        const f = await figur(x, WASSER_Y - 1, z);
        f.lauf({}, 40);
        let s = f.lauf({}, 1);
        let draussen = false;
        for (let i = 0; i < 600 && !draussen; i += 1) {
          // Zum Ufer schwimmen und ab und zu springen, wie ein Kind es tut.
          s = f.lauf({ moveX: nx * seite, moveZ: nz * seite, jumpPressed: i % 45 === 0, jumpHeld: i % 45 < 10 }, 1);
          draussen = s.grounded && s.pos[1] > WASSER_Y && echazDistance(s.pos[0], s.pos[2]) > 8;
        }
        if (!draussen) haengt.push(`${x.toFixed(0)}/${z.toFixed(0)} Seite ${seite}: ${s.pos.map((v) => v.toFixed(1)).join(', ')}`);
        f.sim.dispose();
      }
    }
    expect(haengt).toEqual([]);
  }, 240_000);

  it('hält die Ufer flach genug auch für das einfache Gehen', () => {
    const r = buildRelief(WELT_SEED);
    let steilste = 0;
    for (const { x, z, nx, nz } of flussStellen(10)) {
      for (const seite of [-1, 1]) {
        for (let d = 0; d < 12; d += 0.5) {
          const a = r.y(x + nx * seite * d, z + nz * seite * d);
          const b = r.y(x + nx * seite * (d + 0.5), z + nz * seite * (d + 0.5));
          steilste = Math.max(steilste, (b - a) / 0.5);
        }
      }
    }
    expect(steilste).toBeLessThan(MAX_STEIGUNG);
  });

  it('holt die Kamera beim Tauchen und unter der Brücke tief genug, aber nicht ins Ufer', () => {
    for (const hoehe of [kameraHoehe(true, -20, 278)!, kameraHoehe(false, 3, 278)!]) {
      const k = tiefeKamera(welt.relief, [-20, 2, 270], [-20, -1, 278], hoehe);
      expect(k[1]).toBeLessThanOrEqual(hoehe);
      expect(welt.relief.y(k[0], k[2])).toBeLessThan(k[1]);
    }
    expect(kameraHoehe(false, -60, 274)).toBeNull();
  });
});

describe('HUD im Wasser', () => {
  it('bietet im Modus schwimmen Springen, Tauchen und Benutzen', () => {
    expect(MUTSCHEL_HUD.modes.find((m) => m.id === 'schwimmen')?.touchActions).toEqual(['jump', 'tauchen', 'benutzen']);
    for (const check of hudContractChecks(MUTSCHEL_HUD, { world: 'mutschelbach' })) check.run();
  });
});
