import {
  BLOCK_AIR,
  BLOCK_BRICK,
  BLOCK_COBBLE,
  BLOCK_DIRT,
  BLOCK_DUNKELHOLZ,
  BLOCK_GLASS,
  BLOCK_GRASS,
  BLOCK_LANTERN,
  BLOCK_LEAF,
  BLOCK_LEHM,
  BLOCK_MARMOR,
  BLOCK_PLANKS,
  BLOCK_SAND,
  BLOCK_SIGN,
  BLOCK_STONE,
  BLOCK_TABLE,
  BLOCK_WATER,
  BLOCK_WOLLE_WEISS,
  BLOCK_WOOD,
  CHUNK_SIZE,
  CHUNK_VOLUME,
  VOXEL_MAX_Y,
  chunkIndex,
  registerVoxelTerrain,
  type ChunkCoord,
  type ChunkData,
  type VoxelTerrain,
} from '@brett-und-blatt/welt3d/light';
import {
  BAENKE,
  BRETTGASSE_LAUBEN,
  DORF_TABLE_SITES,
  BRUECKE,
  BRUNNEN,
  DORF_SEED_PREFIX,
  FELDER,
  FLUSS,
  GROUND_Y,
  KARTE,
  LATERNEN,
  MARKTPLATZ,
  MARKT_MITTE,
  MAUER,
  MAUERTREPPEN,
  MUEHLE,
  PARK,
  PODEST,
  PORTALE,
  ACHALM,
  MARIENKIRCHE,
  RATHAUS,
  SCHWARZES_BRETT,
  SPIEGEL,
  TURNIERBUEHNE,
  SPAWN,
  SPIELHAEUSER,
  STAENDE,
  TAVERNE,
  TORE,
  WALD,
  WEGE,
  WIESE,
  type Box,
  type Gebaeude,
  type Seite,
} from './karte';

/*
 * Malt die feste Karte aus `karte.ts` in ein dichtes Voxelfeld (einmal, bei Bedarf) und liefert daraus Chunks.
 * Außerhalb der Karte ist die Welt ebene Wiese. Deterministisch: kein `Math.random`, nur Ortsprüfsummen.
 */

const W = KARTE.maxX - KARTE.minX;
const D = KARTE.maxZ - KARTE.minZ;
const H = VOXEL_MAX_Y;

/** Stein bis y = 5, Erde y = 6 bis 8, Gras auf `GROUND_Y`. */
function groundBlockAt(y: number): number {
  if (y < 0) return BLOCK_STONE;
  if (y === 0) return BLOCK_STONE;
  if (y < 6) return BLOCK_STONE;
  if (y < GROUND_Y) return BLOCK_DIRT;
  if (y === GROUND_Y) return BLOCK_GRASS;
  return BLOCK_AIR;
}

/** Kleine, feste Ortsprüfsumme in [0, 1). */
function hash2(x: number, z: number, salt: number): number {
  let h = salt ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

class Malbrett {
  readonly data = new Uint8Array(W * D * H);

  private index(x: number, y: number, z: number): number {
    return (y * D + (z - KARTE.minZ)) * W + (x - KARTE.minX);
  }

  inside(x: number, y: number, z: number): boolean {
    return x >= KARTE.minX && x < KARTE.maxX && z >= KARTE.minZ && z < KARTE.maxZ && y >= 0 && y < H;
  }

  get(x: number, y: number, z: number): number {
    return this.inside(x, y, z) ? this.data[this.index(x, y, z)]! : BLOCK_AIR;
  }

  set(x: number, y: number, z: number, id: number): void {
    if (this.inside(x, y, z)) this.data[this.index(x, y, z)] = id;
  }

  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number): void {
    for (let y = y0; y <= y1; y += 1) for (let z = z0; z <= z1; z += 1) for (let x = x0; x <= x1; x += 1) this.set(x, y, z, id);
  }

  fillBox(box: Box, y0: number, y1: number, id: number): void {
    this.fill(box[0], y0, box[1], box[2], y1, box[3], id);
  }

  /** Walmdach: Lagen werden je Block um einen Block kleiner, bis eine Seite aufgebraucht ist. */
  roof(box: Box, y: number, id: number, overhang = 1): void {
    let [x0, z0, x1, z1] = box;
    x0 -= overhang;
    z0 -= overhang;
    x1 += overhang;
    z1 += overhang;
    let level = y;
    while (x0 <= x1 && z0 <= z1 && level < H) {
      this.fill(x0, level, z0, x1, level, z1, id);
      x0 += 1;
      z0 += 1;
      x1 -= 1;
      z1 -= 1;
      level += 1;
    }
  }
}

const half = (width: number): number => Math.floor((width - 1) / 2);

/** Öffnung einer Tür in der Wand einer Seite: Spalten- und Zeilenbereich. */
function doorCells(box: Box, seite: Seite, mitte: number, breite: number): Box {
  const a = mitte - half(breite);
  const b = a + breite - 1;
  if (seite === 'n') return [a, box[1], b, box[1]];
  if (seite === 's') return [a, box[3], b, box[3]];
  if (seite === 'w') return [box[0], a, box[0], b];
  return [box[2], a, box[2], b];
}

function paintBuilding(m: Malbrett, g: Gebaeude): void {
  const [x0, z0, x1, z1] = g.box;
  const top = GROUND_Y + g.hoehe;
  m.fillBox(g.box, GROUND_Y, GROUND_Y, BLOCK_PLANKS);
  m.fillBox(g.box, GROUND_Y + 1, top, g.wand);
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) m.fill(cx, GROUND_Y + 1, cz, cx, top, cz, g.ecke);
  if (g.hoehe >= 5) {
    // Fenster aus Glas in zwei Reihen, nie an den Ecken
    for (let x = x0 + 2; x <= x1 - 2; x += 3) {
      for (const z of [z0, z1]) m.fill(x, GROUND_Y + 3, z, x, GROUND_Y + 4, z, BLOCK_GLASS);
    }
    for (let z = z0 + 2; z <= z1 - 2; z += 3) {
      for (const x of [x0, x1]) m.fill(x, GROUND_Y + 3, z, x, GROUND_Y + 4, z, BLOCK_GLASS);
    }
  }
  m.roof(g.box, top + 1, g.dach);
  if (g.turm) {
    const t = g.turm;
    const tTop = GROUND_Y + t.hoehe;
    m.fillBox(t.box, GROUND_Y + 1, tTop, t.stein);
    // Spitze: vierstufiges Walmdach, Mast und Laterne darauf
    m.roof(t.box, tTop + 1, g.dach);
    const cx = Math.floor((t.box[0] + t.box[2]) / 2);
    const cz = Math.floor((t.box[1] + t.box[3]) / 2);
    m.set(cx, VOXEL_MAX_Y - 2, cz, BLOCK_LANTERN);
  }
  // Innenraum aushöhlen (Decke = unterste Dachlage)
  m.fill(x0 + 1, GROUND_Y + 1, z0 + 1, x1 - 1, top, z1 - 1, BLOCK_AIR);
  if (g.turm) {
    const t = g.turm;
    m.fill(t.box[0] + 1, GROUND_Y + 1, t.box[1] + 1, t.box[2] - 1, GROUND_Y + 7, t.box[3] - 1, BLOCK_AIR);
    m.fillBox([t.box[0] + 1, t.box[1] + 1, t.box[2] - 1, t.box[3] - 1], GROUND_Y, GROUND_Y, BLOCK_PLANKS);
    const [dx0, dz0, dx1, dz1] = doorCells(t.box, 's', g.tuer.mitte, g.tuer.breite);
    m.fill(dx0, GROUND_Y + 1, dz0, dx1, GROUND_Y + 3, dz1, BLOCK_AIR);
  } else {
    const [dx0, dz0, dx1, dz1] = doorCells(g.box, g.tuer.seite, g.tuer.mitte, g.tuer.breite);
    m.fill(dx0, GROUND_Y + 1, dz0, dx1, GROUND_Y + 3, dz1, BLOCK_AIR);
  }
  for (const item of g.innen ?? []) {
    const [ix, iz] = item.at;
    if (item.typ === 'tisch') m.set(ix, GROUND_Y + 1, iz, BLOCK_TABLE);
    else if (item.typ === 'theke') m.set(ix, GROUND_Y + 1, iz, BLOCK_PLANKS);
    else {
      m.fill(ix, GROUND_Y + 1, iz, ix, GROUND_Y + 2, iz, BLOCK_DUNKELHOLZ);
      m.set(ix, GROUND_Y + 3, iz, BLOCK_LANTERN);
    }
  }
}

function paintWall(m: Malbrett): void {
  const [x0, z0, x1, z1] = MAUER.box;
  const t = MAUER.dicke;
  const top = GROUND_Y + MAUER.hoehe;
  const rings: Box[] = [
    [x0, z0, x1, z0 + t - 1],
    [x0, z1 - t + 1, x1, z1],
    [x0, z0, x0 + t - 1, z1],
    [x1 - t + 1, z0, x1, z1],
  ];
  for (const r of rings) {
    m.fillBox(r, GROUND_Y + 1, top - 1, BLOCK_STONE);
    m.fillBox(r, top, top, BLOCK_COBBLE);
  }
  // Brüstung nur außen: durchgehend zwei Blöcke hoch, damit niemand vom Wehrgang nach draußen hüpft
  m.fill(x0, top + 1, z0, x1, top + MAUER.bruestung, z0, BLOCK_STONE);
  m.fill(x0, top + 1, z1, x1, top + MAUER.bruestung, z1, BLOCK_STONE);
  m.fill(x0, top + 1, z0, x0, top + MAUER.bruestung, z1, BLOCK_STONE);
  m.fill(x1, top + 1, z0, x1, top + MAUER.bruestung, z1, BLOCK_STONE);
  // Fackeln auf der Brüstung alle acht Blöcke
  const lampY = top + MAUER.bruestung + 1;
  for (let x = x0 + 4; x <= x1 - 4; x += 8) {
    m.set(x, lampY, z0, BLOCK_LANTERN);
    m.set(x, lampY, z1, BLOCK_LANTERN);
  }
  for (let z = z0 + 4; z <= z1 - 4; z += 8) {
    m.set(x0, lampY, z, BLOCK_LANTERN);
    m.set(x1, lampY, z, BLOCK_LANTERN);
  }
  // Tore: Öffnung durch die ganze Mauerdicke, darüber bleibt der Sturz (Wehrgang läuft durch)
  for (const tor of TORE) {
    const a = tor.mitte - half(tor.breite);
    const b = a + tor.breite - 1;
    if (tor.seite === 'n') m.fill(a, GROUND_Y + 1, z0, b, GROUND_Y + tor.hoehe, z0 + t - 1, BLOCK_AIR);
    else if (tor.seite === 's') m.fill(a, GROUND_Y + 1, z1 - t + 1, b, GROUND_Y + tor.hoehe, z1, BLOCK_AIR);
    else if (tor.seite === 'w') m.fill(x0, GROUND_Y + 1, a, x0 + t - 1, GROUND_Y + tor.hoehe, b, BLOCK_AIR);
    else m.fill(x1 - t + 1, GROUND_Y + 1, a, x1, GROUND_Y + tor.hoehe, b, BLOCK_AIR);
    // Torpfeiler außen auf der Brüstungsspalte, mit Fackel
    for (const side of [a - 2, b + 2]) {
      const pillar = (px: number, pz: number): void => {
        m.fill(px, top + MAUER.bruestung + 1, pz, px, top + MAUER.bruestung + 3, pz, BLOCK_MARMOR);
        m.set(px, top + MAUER.bruestung + 4, pz, BLOCK_LANTERN);
      };
      if (tor.seite === 'n') pillar(side, z0);
      else if (tor.seite === 's') pillar(side, z1);
      else if (tor.seite === 'w') pillar(x0, side);
      else pillar(x1, side);
    }
  }
  paintTuebingerTor(m);
  // Treppen auf den Wehrgang, innen an der Mauer; Stufe i ist i Blöcke hoch
  for (const s of MAUERTREPPEN) {
    for (let i = 1; i <= MAUER.hoehe; i += 1) {
      const along = s.ab + (i - 1) * s.richtung;
      if (s.an === 'n') m.fill(along, GROUND_Y + 1, z0 + t, along, GROUND_Y + i, z0 + t, BLOCK_PLANKS);
      else if (s.an === 's') m.fill(along, GROUND_Y + 1, z1 - t, along, GROUND_Y + i, z1 - t, BLOCK_PLANKS);
      else if (s.an === 'w') m.fill(x0 + t, GROUND_Y + 1, along, x0 + t, GROUND_Y + i, along, BLOCK_PLANKS);
      else m.fill(x1 - t, GROUND_Y + 1, along, x1 - t, GROUND_Y + i, along, BLOCK_PLANKS);
    }
  }
}

/** Tübinger Tor: Torturm über dem Westtor – ockerfarbener Putz, graue Eckquader, vorkragendes Fachwerkgeschoss, rotes Walmdach. */
function paintTuebingerTor(m: Malbrett): void {
  const tor = TORE.find((g) => g.seite === 'w');
  if (!tor) return;
  const [x0] = MAUER.box;
  const t = MAUER.dicke;
  const base = GROUND_Y + MAUER.hoehe + 1;
  const za = tor.mitte - half(tor.breite) - 1;
  const zb = za + tor.breite + 1;
  const bx0 = x0 - 1;
  const bx1 = x0 + t;
  // Putzgeschoss (4 Blöcke) mit Eckquadern
  m.fill(bx0, base, za, bx1, base + 3, zb, BLOCK_SAND);
  for (const cx of [bx0, bx1]) for (const cz of [za, zb]) m.fill(cx, base, cz, cx, base + 3, cz, BLOCK_STONE);
  // schmale Fenster nach außen und innen
  for (const wx of [bx0, bx1]) m.fill(wx, base + 2, tor.mitte, wx, base + 3, tor.mitte, BLOCK_GLASS);
  // Fachwerkgeschoss (3 Blöcke), eine Lage nach außen vorgekragt: Rahmen dunkel, Gefache weiß
  const fx0 = bx0 - 1;
  const fz0 = za - 1;
  const fz1 = zb + 1;
  m.fill(fx0, base + 4, fz0, bx1 + 1, base + 6, fz1, BLOCK_WOLLE_WEISS);
  m.fill(fx0, base + 4, fz0, bx1 + 1, base + 4, fz1, BLOCK_DUNKELHOLZ);
  for (const cx of [fx0, bx1 + 1]) for (const cz of [fz0, fz1]) m.fill(cx, base + 4, cz, cx, base + 6, cz, BLOCK_DUNKELHOLZ);
  for (let z = fz0 + 2; z < fz1; z += 2) for (const wx of [fx0, bx1 + 1]) m.fill(wx, base + 5, z, wx, base + 5, z, BLOCK_GLASS);
  // steiles rotes Walmdach, Kugel obenauf
  m.roof([fx0, fz0, bx1 + 1, fz1], base + 7, BLOCK_BRICK);
  // Durchgang für den Wehrgang durch das Putzgeschoss
  m.fill(x0 + 1, base, za, x0 + 2, base + 1, zb, BLOCK_AIR);
}

function paintFountain(m: Malbrett): void {
  const [cx, cz] = BRUNNEN.mitte;
  const r = BRUNNEN.radius;
  for (let dz = -r; dz <= r; dz += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      const d = Math.hypot(dx, dz);
      if (d > r + 0.3) continue;
      const x = cx + dx;
      const z = cz + dz;
      if (d >= r - 0.7) {
        m.fill(x, GROUND_Y, z, x, GROUND_Y + 1, z, BLOCK_MARMOR);
      } else {
        m.set(x, GROUND_Y - 1, z, BLOCK_STONE);
        m.set(x, GROUND_Y, z, BLOCK_WATER);
      }
    }
  }
  m.fill(cx, GROUND_Y, cz, cx, BRUNNEN.saeuleBis, cz, BLOCK_MARMOR);
  m.set(cx, BRUNNEN.saeuleBis + 1, cz, BLOCK_LANTERN);
}

function paintMarket(m: Malbrett): void {
  // Pflaster; ein Ring aus Marmor um den Brunnen
  const [mx, mz] = MARKT_MITTE;
  for (let z = MARKTPLATZ[1]; z <= MARKTPLATZ[3]; z += 1) {
    for (let x = MARKTPLATZ[0]; x <= MARKTPLATZ[2]; x += 1) {
      if (Math.max(Math.abs(x - mx), Math.abs(z - mz)) === 6) m.set(x, GROUND_Y, z, BLOCK_MARMOR);
    }
  }
  paintFountain(m);
  // Podest („Figurenbühne“) mit Stufen und vier Fahnenmasten
  const p = PODEST.box;
  m.fillBox(p, GROUND_Y + 1, GROUND_Y + PODEST.hoehe, BLOCK_PLANKS);
  m.fillBox(PODEST.stufen, GROUND_Y + 1, GROUND_Y + 1, BLOCK_PLANKS);
  for (const [x, z, color] of [[p[0], p[1], 20], [p[2], p[1], 21], [p[0], p[3], 22], [p[2], p[3], 23]] as const) {
    m.fill(x, GROUND_Y + PODEST.hoehe + 1, z, x, GROUND_Y + PODEST.hoehe + 3, z, BLOCK_DUNKELHOLZ);
    m.set(x, GROUND_Y + PODEST.hoehe + 4, z, color);
  }
  // Zwei Bühnenlichter: Laternen auf kurzen Pfosten in der Mitte der Längsseiten, damit die Bühne auch im Dämmer leuchtet.
  const mitteX = Math.floor((p[0] + p[2]) / 2);
  for (const z of [p[1], p[3]]) {
    m.set(mitteX, GROUND_Y + PODEST.hoehe + 1, z, BLOCK_DUNKELHOLZ);
    m.set(mitteX, GROUND_Y + PODEST.hoehe + 2, z, BLOCK_LANTERN);
  }
  // Marktstände
  for (const s of STAENDE) {
    const [x0, z0, x1, z1] = s.box;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) m.fill(x, GROUND_Y + 1, z, x, GROUND_Y + 3, z, BLOCK_DUNKELHOLZ);
    const frontZ = s.front === 's' ? z1 : z0;
    m.fill(x0 + 1, GROUND_Y + 1, frontZ, x1 - 1, GROUND_Y + 1, frontZ, BLOCK_PLANKS);
    for (let x = x0 + 1; x <= x1 - 1; x += 1) m.set(x, GROUND_Y + 2, frontZ, x % 2 === 0 ? s.farben[0] : BLOCK_WOLLE_WEISS);
    for (let x = x0 - 1; x <= x1 + 1; x += 1) {
      for (let z = z0 - 1; z <= z1 + 1; z += 1) m.set(x, GROUND_Y + 4, z, s.farben[(x - x0 + 100) % 2]!);
    }
  }
  // Bänke
  for (const b of BAENKE) {
    for (let i = 0; i < b.laenge; i += 1) {
      m.set(b.at[0] + (b.achse === 'x' ? i : 0), GROUND_Y + 1, b.at[1] + (b.achse === 'z' ? i : 0), BLOCK_PLANKS);
    }
  }
  // Schwarzes Brett: zwei Pfosten, dazwischen Tafelblöcke
  const sb = SCHWARZES_BRETT.box;
  m.fill(sb[0], GROUND_Y + 1, sb[1], sb[0], GROUND_Y + 4, sb[1], BLOCK_DUNKELHOLZ);
  m.fill(sb[2], GROUND_Y + 1, sb[3], sb[2], GROUND_Y + 4, sb[3], BLOCK_DUNKELHOLZ);
  m.fill(sb[0] + 1, SCHWARZES_BRETT.unten, sb[1], sb[2] - 1, SCHWARZES_BRETT.oben, sb[3], BLOCK_SIGN);
  m.fill(sb[0], SCHWARZES_BRETT.unten, sb[1], sb[0], SCHWARZES_BRETT.oben, sb[1], BLOCK_SIGN);
  m.fill(sb[2], SCHWARZES_BRETT.unten, sb[3], sb[2], SCHWARZES_BRETT.oben, sb[3], BLOCK_SIGN);
  // Turnierbühne (D5): flache Bühne aus Planken, Pult aus Marmor, Laterne darauf
  m.fillBox(TURNIERBUEHNE.box, GROUND_Y + 1, GROUND_Y + TURNIERBUEHNE.hoehe, BLOCK_PLANKS);
  m.fill(TURNIERBUEHNE.pult[0], GROUND_Y + TURNIERBUEHNE.hoehe + 1, TURNIERBUEHNE.pult[1], TURNIERBUEHNE.pult[0], GROUND_Y + TURNIERBUEHNE.hoehe + 1, TURNIERBUEHNE.pult[1], BLOCK_MARMOR);
  m.set(TURNIERBUEHNE.pult[0], GROUND_Y + TURNIERBUEHNE.hoehe + 2, TURNIERBUEHNE.pult[1], BLOCK_LANTERN);
  // Spiegel (D4): zwei Marmorsäulen mit Glas dazwischen, davor eine freie Fläche
  const sp = SPIEGEL.box;
  m.fill(sp[0], GROUND_Y + 1, sp[1], sp[0], SPIEGEL.oben + 1, sp[3], BLOCK_MARMOR);
  m.fill(sp[2], GROUND_Y + 1, sp[1], sp[2], SPIEGEL.oben + 1, sp[3], BLOCK_MARMOR);
  m.fill(sp[0] + 1, SPIEGEL.unten, sp[1], sp[2] - 1, SPIEGEL.oben, sp[3], BLOCK_GLASS);
  m.fill(sp[0], SPIEGEL.oben + 1, sp[1], sp[2], SPIEGEL.oben + 1, sp[3], BLOCK_MARMOR);
}

function paintBrettgasse(m: Malbrett): void {
  for (const laube of BRETTGASSE_LAUBEN) {
    const [x0, z0, x1, z1] = laube.box;
    const roofY = laube.dachY;
    // Pfosten an den Längsseiten, außerhalb der Tischreihe, alle sechs Blöcke
    for (const x of [x0, x1]) {
      for (let z = z0; z <= z1; z += 6) m.fill(x, GROUND_Y + 1, z, x, roofY - 1, z, BLOCK_DUNKELHOLZ);
      m.fill(x, GROUND_Y + 1, z1, x, roofY - 1, z1, BLOCK_DUNKELHOLZ);
    }
    m.fill(x0, roofY, z0, x1, roofY, z1, BLOCK_PLANKS);
    m.fill(x0 + 1, roofY - 1, z0, x1 - 1, roofY - 1, z0, BLOCK_SIGN);
    for (let z = z0 + 3; z < z1; z += 6) {
      m.set(x0 + 1, roofY - 1, z, BLOCK_LANTERN);
      m.set(x1 - 1, roofY - 1, z, BLOCK_LANTERN);
    }
  }
  // Tische: Planken im Boden, Tisch darauf, darüber frei
  for (const [sx, sz] of DORF_TABLE_SITES) {
    m.set(sx, GROUND_Y, sz, BLOCK_PLANKS);
    m.set(sx, GROUND_Y + 1, sz, BLOCK_TABLE);
  }
}

function paintAdventure(m: Malbrett): void {
  for (const p of PORTALE) {
    const x0 = p.x - 2;
    const x1 = p.x + 2;
    m.fill(x0, GROUND_Y + 1, p.z, x0, GROUND_Y + 6, p.z + 1, p.farbe);
    m.fill(x1, GROUND_Y + 1, p.z, x1, GROUND_Y + 6, p.z + 1, p.farbe);
    m.fill(x0, GROUND_Y + 6, p.z, x1, GROUND_Y + 7, p.z + 1, BLOCK_MARMOR);
    m.set(p.x, GROUND_Y + 8, p.z, BLOCK_LANTERN);
    // Torfläche (Glas) im Bogen: Kulisse, das Hindurchgehen übernimmt die Bühne (D3 #1897)
    m.fill(p.x - 1, GROUND_Y + 1, p.z, p.x + 1, GROUND_Y + 5, p.z, BLOCK_GLASS);
  }
}

function paintRiver(m: Malbrett): void {
  for (let z = KARTE.minZ; z < KARTE.maxZ; z += 1) {
    const c = FLUSS.mitte(z);
    for (let x = c - FLUSS.halb - 1; x <= c + FLUSS.halb + 1; x += 1) {
      const edge = x < c - FLUSS.halb || x > c + FLUSS.halb;
      if (edge) {
        m.set(x, GROUND_Y, z, BLOCK_SAND);
        continue;
      }
      m.set(x, GROUND_Y, z, BLOCK_AIR);
      m.fill(x, FLUSS.wasserBis - 1, z, x, FLUSS.wasserBis, z, BLOCK_WATER);
      m.fill(x, FLUSS.wasserBis - 3, z, x, FLUSS.wasserBis - 2, z, BLOCK_SAND);
    }
  }
}

function paintBridge(m: Malbrett): void {
  const [x0, z0, x1, z1] = BRUECKE.box;
  m.fill(x0, GROUND_Y, z0, x1, GROUND_Y, z1, BLOCK_PLANKS);
  m.fill(x0, GROUND_Y + 1, z0 - 1, x1, GROUND_Y + 1, z0 - 1, BLOCK_DUNKELHOLZ);
  m.fill(x0, GROUND_Y + 1, z1 + 1, x1, GROUND_Y + 1, z1 + 1, BLOCK_DUNKELHOLZ);
  m.fill(x0, GROUND_Y, z0 - 1, x1, GROUND_Y, z0 - 1, BLOCK_PLANKS);
  m.fill(x0, GROUND_Y, z1 + 1, x1, GROUND_Y, z1 + 1, BLOCK_PLANKS);
  for (let x = x0 + 2; x <= x1; x += 6) {
    m.fill(x, GROUND_Y + 2, z0 - 1, x, GROUND_Y + 2, z0 - 1, BLOCK_LANTERN);
    m.fill(x, GROUND_Y + 2, z1 + 1, x, GROUND_Y + 2, z1 + 1, BLOCK_LANTERN);
  }
}

function paintWindmill(m: Malbrett): void {
  const [x0, z0, x1, z1] = MUEHLE.box;
  const top = GROUND_Y + MUEHLE.hoehe;
  m.fillBox(MUEHLE.box, GROUND_Y, top, BLOCK_BRICK);
  m.fillBox(MUEHLE.box, GROUND_Y, GROUND_Y, BLOCK_PLANKS);
  m.fill(x0 + 1, GROUND_Y + 1, z0 + 1, x1 - 1, top, z1 - 1, BLOCK_AIR);
  m.fill(x0, GROUND_Y + 1, 20, x0, GROUND_Y + 3, 22, BLOCK_AIR);
  m.roof(MUEHLE.box, top + 1, BLOCK_DUNKELHOLZ);
  const f = MUEHLE.fluegel;
  for (let t = -f.arm; t <= f.arm; t += 1) {
    m.set(f.x + t, f.y, f.z, BLOCK_DUNKELHOLZ);
    m.set(f.x, f.y + t, f.z, BLOCK_DUNKELHOLZ);
    if (Math.abs(t) >= 2) {
      for (const o of [-1, 1]) {
        m.set(f.x + t, f.y + o, f.z, BLOCK_WOLLE_WEISS);
        m.set(f.x + o, f.y + t, f.z, BLOCK_WOLLE_WEISS);
      }
    }
  }
  m.set(f.x, f.y, f.z + 1, BLOCK_DUNKELHOLZ);
}

function paintFields(m: Malbrett): void {
  for (const f of FELDER) {
    const [x0, z0, x1, z1] = f.box;
    for (let z = z0; z <= z1; z += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const row = f.reihen === 'x' ? z - z0 : x - x0;
        m.set(x, GROUND_Y, z, row % 2 === 0 ? f.frucht : BLOCK_DIRT);
      }
    }
  }
}

function plainGrass(m: Malbrett, x: number, z: number, radius: number): boolean {
  for (let dz = -radius; dz <= radius; dz += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (m.get(x + dx, GROUND_Y, z + dz) !== BLOCK_GRASS) return false;
      for (let y = GROUND_Y + 1; y <= GROUND_Y + 8; y += 1) if (m.get(x + dx, y, z + dz) !== BLOCK_AIR) return false;
    }
  }
  return true;
}

/** Ein gemalter Baum: Stamm bei (x, z), `h` Blöcke hoch, und wo er steht (für die Kenney-Dekorschicht, K4 #1851). */
export interface DorfBaum {
  x: number;
  z: number;
  h: number;
  ort: 'wald' | 'park' | 'wiese';
}

function tree(m: Malbrett, x: number, z: number, h: number, ort: DorfBaum['ort'], out: DorfBaum[]): void {
  out.push({ x, z, h, ort });
  m.fill(x, GROUND_Y + 1, z, x, GROUND_Y + h, z, BLOCK_WOOD);
  const top = GROUND_Y + h;
  for (let dy = -1; dy <= 2; dy += 1) {
    const r = dy === 2 ? 0 : dy === 1 ? 1 : 2;
    for (let dz = -r; dz <= r; dz += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        if (dx === 0 && dz === 0 && dy <= 0) continue;
        m.set(x + dx, top + dy, z + dz, BLOCK_LEAF);
      }
    }
  }
}

/** Achalm: Kegelhügel aus Gras über Erde, auf dem Gipfel ein Turmstumpf aus Stein (Kenney setzt den Turm darüber). */
function paintAchalm(m: Malbrett): void {
  const [cx, cz] = ACHALM.mitte;
  const r = ACHALM.radius;
  for (let z = cz - r; z <= cz + r; z += 1) {
    for (let x = cx - r; x <= cx + r; x += 1) {
      const d = Math.hypot(x - cx, z - cz);
      if (d >= r) continue;
      const h = Math.round(ACHALM.hoehe * (1 - d / r) ** 0.8);
      if (h < 1) continue;
      m.fill(x, GROUND_Y + 1, z, x, GROUND_Y + h - 1, z, BLOCK_DIRT);
      m.set(x, GROUND_Y + h, z, BLOCK_GRASS);
    }
  }
  const [x0, z0, x1, z1] = ACHALM.turm;
  m.fill(x0, GROUND_Y + ACHALM.hoehe + 1, z0, x1, GROUND_Y + ACHALM.hoehe + ACHALM.turmHoehe, z1, BLOCK_STONE);
}

function paintTrees(m: Malbrett, out: DorfBaum[]): void {
  const grove = (box: Box, step: number, chance: number, salt: number, ort: DorfBaum['ort']): void => {
    for (let z = box[1]; z <= box[3]; z += step) {
      for (let x = box[0]; x <= box[2]; x += step) {
        if (hash2(x, z, salt) >= chance) continue;
        const jx = x + Math.floor(hash2(x, z, salt ^ 0x55) * 2);
        const jz = z + Math.floor(hash2(x, z, salt ^ 0xaa) * 2);
        if (!plainGrass(m, jx, jz, 2)) continue;
        tree(m, jx, jz, 4 + Math.floor(hash2(jx, jz, salt ^ 0x33) * 3), ort, out);
      }
    }
  };
  grove(WALD.box, 4, WALD.dichte, 0x1001, 'wald');
  grove(PARK.box, 6, PARK.dichte, 0x2002, 'park');
  // Einzelne Bäume auf den Wiesen draußen, kleine Obsthaine im Süden
  grove(WIESE.box, 9, 0.2, 0x3003, 'wiese');
}

function paintFlowers(m: Malbrett): void {
  const [x0, z0, x1, z1] = WIESE.box;
  for (let z = z0; z <= z1; z += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (hash2(x, z, 0x4004) >= WIESE.blumen) continue;
      if (m.get(x, GROUND_Y, z) !== BLOCK_GRASS || m.get(x, GROUND_Y + 1, z) !== BLOCK_AIR) continue;
      m.set(x, GROUND_Y, z, WIESE.farben[Math.floor(hash2(x, z, 0x5005) * WIESE.farben.length)]!);
    }
  }
}

function paintLamps(m: Malbrett): void {
  for (const [x, z] of LATERNEN) {
    m.fill(x, GROUND_Y + 1, z, x, GROUND_Y + 2, z, BLOCK_DUNKELHOLZ);
    m.set(x, GROUND_Y + 3, z, BLOCK_LANTERN);
  }
}

function paintAll(trees: DorfBaum[]): Malbrett {
  const m = new Malbrett();
  for (let y = 0; y < H; y += 1) {
    const id = groundBlockAt(y);
    if (id === BLOCK_AIR) continue;
    m.fill(KARTE.minX, y, KARTE.minZ, KARTE.maxX - 1, y, KARTE.maxZ - 1, id);
  }
  paintRiver(m);
  for (const w of WEGE) {
    const id = w.art === 'pflaster' ? BLOCK_COBBLE : BLOCK_LEHM;
    for (let z = w.box[1]; z <= w.box[3]; z += 1) {
      for (let x = w.box[0]; x <= w.box[2]; x += 1) {
        // Über dem Fluss führt nur die Brücke
        if (m.get(x, GROUND_Y - 1, z) !== BLOCK_WATER) m.set(x, GROUND_Y, z, id);
      }
    }
  }
  paintBridge(m);
  paintFields(m);
  paintWall(m);
  paintMarket(m);
  paintBrettgasse(m);
  paintBuilding(m, RATHAUS);
  paintBuilding(m, MARIENKIRCHE);
  paintBuilding(m, TAVERNE);
  for (const g of SPIELHAEUSER) paintBuilding(m, g);
  paintAdventure(m);
  paintWindmill(m);
  paintAchalm(m);
  paintLamps(m);
  paintTrees(m, trees);
  paintFlowers(m);
  return m;
}

let painted: Malbrett | null = null;
const baeume: DorfBaum[] = [];
function board(): Malbrett {
  painted ??= paintAll(baeume);
  return painted;
}

/** Alle Bäume der festen Karte (malt die Karte, falls noch nicht geschehen). */
export function dorfBaeume(): readonly DorfBaum[] {
  board();
  return baeume;
}

/** Block an einer Weltstelle der unveränderten Karte (außerhalb: ebene Wiese). */
export function dorfBlockAt(wx: number, wy: number, wz: number): number {
  const x = Math.floor(wx);
  const y = Math.floor(wy);
  const z = Math.floor(wz);
  if (y < 0) return BLOCK_STONE;
  if (y >= H) return BLOCK_AIR;
  if (x < KARTE.minX || x >= KARTE.maxX || z < KARTE.minZ || z >= KARTE.maxZ) return groundBlockAt(y);
  return board().get(x, y, z);
}

export function generateDorfChunk(coord: ChunkCoord): ChunkData {
  const [cx, cy, cz] = coord;
  const blocks = new Uint8Array(CHUNK_VOLUME);
  const baseX = cx * CHUNK_SIZE;
  const baseY = cy * CHUNK_SIZE;
  const baseZ = cz * CHUNK_SIZE;
  for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
    for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
      for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
        blocks[chunkIndex(lx, ly, lz)] = dorfBlockAt(baseX + lx, baseY + ly, baseZ + lz);
      }
    }
  }
  return { coord: [cx, cy, cz], blocks, revision: 1 };
}

export const dorfTerrain: VoxelTerrain = {
  prefix: DORF_SEED_PREFIX,
  blockAt: dorfBlockAt,
  generate: generateDorfChunk,
  spawn: SPAWN,
};

registerVoxelTerrain(dorfTerrain);
