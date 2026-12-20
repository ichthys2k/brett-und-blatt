import { BLOCK_AIR, BLOCK_LANTERN, BLOCK_TABLE, BLOCK_WATER, VOXEL_TABLE_SITES, getVoxelBlockDef } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  BRUECKE,
  DORF_TABLE_SITES,
  GROUND_Y,
  KARTE,
  MAUER,
  MAUERTREPPEN,
  MUEHLE,
  PORTALE,
  DORF_PORTAL_SITES,
  SCHWARZES_BRETT,
  SPAWN,
  STAENDE,
  TORE,
  ZONEN,
  dorfBlockAt,
  generateDorfChunk,
  reachableFrom,
  standableAt,
  zoneAt,
} from '../src/index';
import { DORF_ORTE, PODEST_OBEN_Y, RATHAUS, SPIEGEL, STAND_KATEGORIEN, TAVERNE, TURNIERBUEHNE, SPIELHAEUSER } from '../src/karte';
import { nearestPlace } from '../../kloetzchenland/src/dorfTische';

const solid = (id: number): boolean => getVoxelBlockDef(id).solid;
const spawnCell = { x: SPAWN[0], y: GROUND_Y + 1, z: SPAWN[1] };
const reached = reachableFrom(spawnCell);
const canStand = (x: number, z: number): boolean => [...Array(32).keys()].some((y) => reached.has(`${x},${y},${z}`));
const canStandAt = (x: number, y: number, z: number): boolean => reached.has(`${x},${y},${z}`);

describe('Dorfkarte: Aufbau (#1836)', () => {
  it('ist fest und deterministisch: gleiche Chunks bei jedem Aufruf', () => {
    const a = generateDorfChunk([0, 0, 0]);
    const b = generateDorfChunk([0, 0, 0]);
    expect(Array.from(a.blocks)).toEqual(Array.from(b.blocks));
    expect(a.blocks.length).toBe(4096);
  });

  it('liefert außerhalb der Karte ebene Wiese und innerhalb der Karte dieselben Blöcke wie generateDorfChunk', () => {
    expect(dorfBlockAt(KARTE.maxX + 40, GROUND_Y, 0)).not.toBe(BLOCK_AIR);
    expect(dorfBlockAt(KARTE.maxX + 40, GROUND_Y + 1, 0)).toBe(BLOCK_AIR);
    const chunk = generateDorfChunk([0, 0, 0]);
    expect(chunk.blocks[(GROUND_Y << 8) | (3 << 4) | 5]).toBe(dorfBlockAt(5, GROUND_Y, 3));
  });

  it('hat den Startpunkt auf festem Boden, frei über dem Kopf', () => {
    expect(standableAt(dorfBlockAt, SPAWN[0], GROUND_Y + 1, SPAWN[1])).toBe(true);
  });

  it('hat den Brunnen in der Mitte des Marktplatzes (Wasser, Säule, Laterne)', () => {
    expect(dorfBlockAt(6, GROUND_Y, 8)).toBe(BLOCK_WATER);
    expect(solid(dorfBlockAt(8, GROUND_Y + 2, 8))).toBe(true);
    expect(dorfBlockAt(8, 14, 8)).toBe(BLOCK_LANTERN);
  });

  it('stellt zwölf Spieltische, die ersten drei auf die Plätze der Engine', () => {
    expect(DORF_TABLE_SITES.length).toBe(12);
    expect(DORF_TABLE_SITES.slice(0, VOXEL_TABLE_SITES.length)).toEqual(VOXEL_TABLE_SITES);
    for (const [x, z] of DORF_TABLE_SITES) {
      expect(dorfBlockAt(x, GROUND_Y + 1, z)).toBe(BLOCK_TABLE);
      expect(dorfBlockAt(x, GROUND_Y + 2, z)).toBe(BLOCK_AIR);
    }
  });

  it('hat sechs Stände mit Namen, ein Schwarzes Brett, ein Podest, Rathaus, Taverne und Portalbögen', () => {
    expect(STAENDE.length).toBeGreaterThanOrEqual(4);
    expect(STAENDE.length).toBeLessThanOrEqual(6);
    for (const s of STAENDE) expect(solid(dorfBlockAt(s.box[0], GROUND_Y + 1, s.box[1]))).toBe(true);
    expect(solid(dorfBlockAt(SCHWARZES_BRETT.box[0] + 1, SCHWARZES_BRETT.unten, SCHWARZES_BRETT.box[1]))).toBe(true);
    expect(PORTALE.length).toBe(3);
    expect(DORF_PORTAL_SITES.length).toBe(PORTALE.length);
    // das Wahrzeichen überragt alles andere
    let highest = 0;
    for (let y = 31; y >= 0 && highest === 0; y -= 1) if (dorfBlockAt(8, y, -18) !== BLOCK_AIR) highest = y;
    expect(highest).toBeGreaterThanOrEqual(28);
  });

  it('benennt Orte', () => {
    expect(zoneAt(8, 8)).toBe('Brunnen');
    expect(zoneAt(8, -25)).toBe('Rathaus');
    expect(zoneAt(-23, 20)).toBe('Taverne');
    expect(zoneAt(44, 36)).toBe('Abenteuerplatz');
    expect(zoneAt(70, 105)).toBe('Mutschelbacher Land');
    expect(zoneAt(98, 86)).toBe('Achalm');
    expect(new Set(ZONEN.map((z) => z.id)).size).toBe(ZONEN.length);
  });
});

describe('Dorfkarte: begehbar (#1836)', () => {
  it('erreicht vom Spawn aus alle drei Tore und die Wege dahinter bis zum Kartenrand', () => {
    for (const tor of TORE) {
      const [x0, z0, x1, z1] = MAUER.box;
      const outside =
        tor.seite === 'n' ? [tor.mitte, z0 - 5] : tor.seite === 's' ? [tor.mitte, z1 + 5] : tor.seite === 'w' ? [x0 - 5, tor.mitte] : [x1 + 5, tor.mitte];
      expect(canStand(outside[0]!, outside[1]!), tor.id).toBe(true);
    }
    expect(canStand(-29, KARTE.minZ + 2)).toBe(true);
    expect(canStand(8, KARTE.maxZ - 3)).toBe(true);
  });

  it('erreicht jeden Tisch, jeden Stand, das Schwarze Brett und die Bühne', () => {
    for (const [x, z] of DORF_TABLE_SITES) {
      const near = [[x - 1, z], [x + 1, z]].some(([nx, nz]) => canStand(nx!, nz!));
      expect(near, `Tisch ${x},${z}`).toBe(true);
    }
    for (const s of STAENDE) {
      const frontZ = s.front === 's' ? s.box[3] + 1 : s.box[1] - 1;
      expect(canStand(Math.floor((s.box[0] + s.box[2]) / 2), frontZ), s.id).toBe(true);
    }
    expect(canStand(SCHWARZES_BRETT.box[0] + 1, SCHWARZES_BRETT.box[1] + 1)).toBe(true);
    // Podest: 2 Blöcke hoch, Treppe führt hinauf
    expect(canStandAt(-5, GROUND_Y + 3, 15)).toBe(true);
  });

  it('erreicht vor jedem Portalbogen einen Standplatz in Reichweite des Schilds (D3 #1897)', () => {
    for (const [x, z] of DORF_PORTAL_SITES) {
      // Die Bühne zeigt das Schild bis 3,4 Blöcke um die Mitte (x + 0,5, z + 0,5); südlich wie nördlich muss man dort stehen können.
      const reach = (nz: number) => [x - 1, x, x + 1].some((nx) => canStand(nx, nz) && (nx + 0.5 - (x + 0.5)) ** 2 + (nz + 0.5 - (z + 0.5)) ** 2 <= 3.4 ** 2);
      expect(reach(z + 2), `Portal ${x},${z} Südseite`).toBe(true);
      expect(reach(z - 1), `Portal ${x},${z} Nordseite`).toBe(true);
    }
  });

  it('erreicht die Eingänge von Rathaus, Taverne und Spielhäusern und steht dort im Innenraum', () => {
    expect(canStandAt(8, GROUND_Y + 1, -24)).toBe(true);
    expect(canStandAt(-23, GROUND_Y + 1, 20)).toBe(true);
    for (const g of SPIELHAEUSER) {
      const cx = Math.floor((g.box[0] + g.box[2]) / 2) - 1;
      const cz = g.tuer.mitte;
      expect(canStandAt(cx, GROUND_Y + 1, cz), g.id).toBe(true);
    }
    void RATHAUS;
    void TAVERNE;
  });

  it('erreicht Fluss, Brücke, Felder und Windmühle von den Toren aus', () => {
    const mid = Math.floor((BRUECKE.box[0] + BRUECKE.box[2]) / 2);
    expect(canStandAt(mid, GROUND_Y + 1, 8)).toBe(true);
    expect(canStand(-90, 8)).toBe(true);
    expect(canStand(MUEHLE.box[0] - 3, 21)).toBe(true);
    expect(canStand(70, -30)).toBe(true);
    expect(canStand(-30, 74)).toBe(true);
  });

  it('erreicht auf Treppen den Wehrgang an jeder der vier Mauerseiten', () => {
    const topY = GROUND_Y + MAUER.hoehe + 1;
    const [x0, z0, x1, z1] = MAUER.box;
    expect(canStandAt(0, topY, z0 + 1)).toBe(true);
    expect(canStandAt(0, topY, z1 - 1)).toBe(true);
    expect(canStandAt(x0 + 1, topY, 0)).toBe(true);
    expect(canStandAt(x1 - 1, topY, 0)).toBe(true);
    expect(MAUERTREPPEN.length).toBe(4);
  });

  it('hat eine geschlossene Mauer: ohne die Tore kommt niemand hinaus (auch nicht vom Wehrgang)', () => {
    const [x0, z0, x1, z1] = MAUER.box;
    const inPassage = (x: number, y: number, z: number): boolean =>
      y <= GROUND_Y + 1 &&
      TORE.some((t) => {
        const half = Math.floor((t.breite - 1) / 2);
        if (t.seite === 'n') return z >= z0 && z < z0 + MAUER.dicke && Math.abs(x - t.mitte) <= half;
        if (t.seite === 's') return z <= z1 && z > z1 - MAUER.dicke && Math.abs(x - t.mitte) <= half;
        if (t.seite === 'w') return x >= x0 && x < x0 + MAUER.dicke && Math.abs(z - t.mitte) <= half;
        return x <= x1 && x > x1 - MAUER.dicke && Math.abs(z - t.mitte) <= half;
      });
    const sealed = reachableFrom(spawnCell, { blocked: inPassage, area: [x0 - 6, z0 - 6, x1 + 6, z1 + 6] });
    const leaks = [...sealed].filter((k) => {
      const [x, , z] = k.split(',').map(Number) as [number, number, number];
      return x < x0 || x > x1 || z < z0 || z > z1;
    });
    expect(leaks.slice(0, 5)).toEqual([]);
    // Die Ostmauer hat kein Tor
    expect(TORE.some((t) => t.seite === 'o')).toBe(false);
  });

  it('hält die Mittelspuren der Tore und die Wege vom Spawn zu den Toren frei von Blöcken', () => {
    const clear = (x: number, z: number): boolean => dorfBlockAt(x, GROUND_Y + 1, z) === BLOCK_AIR && dorfBlockAt(x, GROUND_Y + 2, z) === BLOCK_AIR;
    for (let z = KARTE.minZ; z <= 7; z += 1) if (!clear(-29, z)) throw new Error(`Nordweg blockiert bei z=${z}`);
    for (let z = 14; z < KARTE.maxZ; z += 1) if (!clear(8, z)) throw new Error(`Südweg blockiert bei z=${z}`);
    for (let x = KARTE.minX; x <= -13; x += 1) if (!clear(x, 8)) throw new Error(`Westweg blockiert bei x=${x}`);
    expect(clear(SPAWN[0], SPAWN[1])).toBe(true);
    // Torpassagen sind 5 breit und 5 hoch frei
    for (const t of TORE) {
      for (let off = -2; off <= 2; off += 1) {
        for (let dy = 1; dy <= t.hoehe; dy += 1) {
          const x = t.seite === 'n' || t.seite === 's' ? t.mitte + off : t.seite === 'w' ? MAUER.box[0] + 1 : MAUER.box[2] - 1;
          const z = t.seite === 'w' || t.seite === 'o' ? t.mitte + off : t.seite === 'n' ? MAUER.box[1] + 1 : MAUER.box[3] - 1;
          expect(dorfBlockAt(x, GROUND_Y + dy, z), `${t.id} ${off}/${dy}`).toBe(BLOCK_AIR);
        }
      }
    }
  });

  it('lässt auf dem Marktplatz außerhalb der Aufbauten Platz (40 × 40, Mitte 8/8)', () => {
    let free = 0;
    for (let z = -12; z <= 27; z += 1) for (let x = -12; x <= 27; x += 1) if (canStand(x, z)) free += 1;
    expect(free).toBeGreaterThan(900);
  });
});

describe('Dorfkarte: Orte des Marktplatzes (D4 #1905)', () => {
  it('hat eindeutige Orte; jeder Stand hat Ort und Kategorie', () => {
    expect(new Set(DORF_ORTE.map((o) => o.id)).size).toBe(DORF_ORTE.length);
    for (const s of STAENDE) {
      expect(DORF_ORTE.some((o) => o.id === `stand-${s.id}`), s.id).toBe(true);
      expect(STAND_KATEGORIEN[s.id], s.id).toBeTruthy();
    }
  });

  it('erreicht zu Fuß den Standplatz an jedem Ort und liegt dort in Reichweite von dessen Schild', () => {
    for (const o of DORF_ORTE) {
      const fuss = o.minY !== undefined ? GROUND_Y + 3 : GROUND_Y + 1;
      const cands: [number, number][] = [];
      for (let dx = -3; dx <= 3; dx += 1) for (let dz = -3; dz <= 3; dz += 1) cands.push([o.at[0] + dx, o.at[1] + dz]);
      const ok = cands.some(([x, z]) => canStandAt(x, fuss, z) && nearestPlace(DORF_ORTE, x + 0.5, fuss, z + 0.5)?.id === o.id);
      expect(ok, o.id).toBe(true);
    }
  });

  it('trennt Podest oben und unten über die Höhe der Füße', () => {
    expect(PODEST_OBEN_Y).toBe(GROUND_Y + 3);
    expect(nearestPlace(DORF_ORTE, -5.5, PODEST_OBEN_Y, 15.5)?.id).toBe('buehne-auf');
    expect(nearestPlace(DORF_ORTE, -1.5, GROUND_Y + 1, 15.5)?.id).toBe('buehne');
    expect(nearestPlace(DORF_ORTE, 60, GROUND_Y + 1, 60)).toBeNull();
  });

  it('nutzt für die Bühne nur feste Emotes', async () => {
    const { EMOTE_IDS } = await import('../../kloetzchenland/src/emotes');
    for (const o of DORF_ORTE) for (const e of o.emotes ?? []) expect(EMOTE_IDS, e.id).toContain(e.id);
  });

  it('stellt den Spiegel als Rahmen mit Glas auf und erreicht ihn von Süden', () => {
    const [x0, , x2] = SPIEGEL.box;
    expect(solid(dorfBlockAt(x0, GROUND_Y + 1, SPIEGEL.box[1]))).toBe(true);
    expect(dorfBlockAt((x0 + x2) / 2, SPIEGEL.unten, SPIEGEL.box[1])).not.toBe(BLOCK_AIR);
    expect(canStand((x0 + x2) / 2, SPIEGEL.box[1] + 2)).toBe(true);
  });
});

describe('Dorfkarte: Turnierbühne (D5 #1906)', () => {
  it('steht frei auf dem Pflaster, ist begehbar und hat ein Pult', () => {
    const [x0, z0, x1, z1] = TURNIERBUEHNE.box;
    for (let x = x0; x <= x1; x += 1) for (let z = z0; z <= z1; z += 1) expect(solid(dorfBlockAt(x, GROUND_Y + TURNIERBUEHNE.hoehe, z)), `${x},${z}`).toBe(true);
    expect(dorfBlockAt(TURNIERBUEHNE.pult[0], GROUND_Y + TURNIERBUEHNE.hoehe + 1, TURNIERBUEHNE.pult[1])).not.toBe(BLOCK_AIR);
    expect(canStand(x0 + 1, z1 + 1)).toBe(true); // von Süden erreichbar
    expect(DORF_ORTE.find((o) => o.id === 'turnierbuehne')?.text).toBeUndefined(); // Text kommt von der Web-App
  });
});
