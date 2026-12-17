import { Bau, type Vorlage } from '@brett-und-blatt/welt3d/light';
import { B, FARBEN } from './bausteine';

const K = 'Natur';

function eiche(h: number, r: number, name: string, id: string): Vorlage {
  const b = new Bau();
  for (let y = 0; y < h; y += 1) b.set(r, y, r, B.holz);
  for (let dy = -1; dy <= r; dy += 1) {
    const rad = dy === r ? Math.max(1, r - 2) : r;
    b.disc(r, h + dy, r, rad - (Math.abs(dy) > r - 1 ? 1 : 0), rad - (Math.abs(dy) > r - 1 ? 1 : 0), B.laub);
  }
  b.set(r, h - 1, r, B.holz);
  return b.fertig(id, name, K);
}

function kiefer(h: number, name: string, id: string, schnee = false): Vorlage {
  const b = new Bau();
  const r = Math.max(2, Math.ceil(h / 2));
  for (let y = 0; y < h; y += 1) b.set(r, y, r, B.holz);
  for (let y = 1; y <= h; y += 1) {
    const rad = Math.max(0, Math.floor(((h - y) / h) * r + 0.5));
    b.disc(r, y + 1, r, rad, rad, B.laub);
    if (schnee && y % 2 === 0) b.disc(r, y + 2, r, Math.max(0, rad - 1), Math.max(0, rad - 1), B.schnee);
  }
  b.set(r, h + 2, r, schnee ? B.schnee : B.laub);
  return b.fertig(id, name, K);
}

function palme(h: number, name: string, id: string): Vorlage {
  const b = new Bau();
  for (let y = 0; y < h; y += 1) b.set(3, y, 3, B.holz);
  for (let i = 1; i <= 3; i += 1) {
    const dy = i === 3 ? -1 : 0;
    b.set(3 + i, h + dy, 3, B.laub).set(3 - i, h + dy, 3, B.laub).set(3, h + dy, 3 + i, B.laub).set(3, h + dy, 3 - i, B.laub);
  }
  b.set(3, h, 3, B.laub).set(3, h + 1, 3, B.laub);
  return b.fertig(id, name, K);
}

function felsBau(r: number, h: number): Bau {
  const b = new Bau();
  for (let y = 0; y < h; y += 1) b.disc(r, y, r, Math.max(0.5, r - y * (r / (h + 1))), Math.max(0.5, r - y * (r / (h + 1))), y % 3 === 2 ? B.pflaster : B.stein);
  return b;
}

function fels(r: number, h: number, name: string, id: string): Vorlage {
  return felsBau(r, h).fertig(id, name, K);
}

function beet(name: string, id: string, farbe: number): Vorlage {
  const b = new Bau().box(0, 0, 0, 4, 0, 4, B.erde);
  for (const [x, z] of [[0, 0], [2, 0], [4, 0], [1, 2], [3, 2], [0, 4], [2, 4], [4, 4]] as const) b.set(x, 1, z, farbe);
  for (const [x, z] of [[1, 0], [3, 0], [0, 2], [2, 2], [4, 2], [1, 4], [3, 4]] as const) b.set(x, 1, z, B.gruen);
  return b.fertig(id, name, K);
}

function teich(r: number, name: string, id: string): Vorlage {
  const b = new Bau();
  b.disc(r, 0, r, r, r, B.sand).disc(r, 0, r, r - 1, r - 1, B.wasser);
  return b.fertig(id, name, K);
}

function pilz(name: string, id: string, kappe: number): Vorlage {
  const b = new Bau().box(1, 0, 1, 1, 2, 1, B.weiss);
  b.disc(1, 3, 1, 2, 2, kappe).disc(1, 4, 1, 1, 1, kappe).set(1, 5, 1, kappe);
  return b.fertig(id, name, K);
}

export const NATUR: readonly Vorlage[] = [
  eiche(3, 2, 'Eiche klein', 'eiche-klein'),
  eiche(4, 3, 'Eiche mittel', 'eiche-mittel'),
  eiche(6, 4, 'Eiche groß', 'eiche-gross'),
  kiefer(5, 'Kiefer klein', 'kiefer-klein'),
  kiefer(8, 'Kiefer mittel', 'kiefer-mittel'),
  kiefer(10, 'Kiefer groß', 'kiefer-gross'),
  kiefer(6, 'Schneekiefer klein', 'schneekiefer-klein', true),
  kiefer(9, 'Schneekiefer groß', 'schneekiefer-gross', true),
  palme(5, 'Palme klein', 'palme-klein'),
  palme(8, 'Palme hoch', 'palme-hoch'),
  new Bau().box(1, 0, 1, 1, 7, 1, B.holz).box(0, 5, 0, 2, 8, 2, B.laub).set(1, 9, 1, B.laub).fertig('pappel', 'Pappel', K),
  new Bau().disc(2, 0, 2, 2, 2, B.laub).disc(2, 1, 2, 2, 2, B.laub).disc(2, 2, 2, 1, 1, B.laub).fertig('busch-rund', 'Busch rund', K),
  new Bau().box(0, 0, 0, 6, 1, 1, B.laub).box(1, 2, 0, 5, 2, 1, B.laub).fertig('busch-lang', 'Busch lang', K),
  new Bau().box(0, 0, 0, 1, 1, 1, B.holz).set(0, 2, 0, B.holz).fertig('baumstumpf', 'Baumstumpf', K),
  new Bau().box(0, 0, 0, 5, 1, 1, B.holz).fertig('liegender-stamm', 'Liegender Stamm', K),
  ...FARBEN.map(([n, f]) => beet(`Blumenbeet ${n}`, `blumenbeet-${n}`, f)),
  new Bau().box(0, 0, 0, 2, 1, 1, B.stroh).fertig('heuballen', 'Heuballen', K),
  new Bau().box(0, 0, 0, 2, 0, 3, B.stroh).box(0, 1, 0, 2, 1, 2, B.stroh).box(1, 2, 0, 1, 2, 1, B.stroh).fertig('heustapel', 'Heustapel', K),
  fels(2, 3, 'Felsbrocken klein', 'fels-klein'),
  fels(3, 4, 'Felsbrocken mittel', 'fels-mittel'),
  fels(5, 7, 'Felsbrocken groß', 'fels-gross'),
  new Bau().box(0, 0, 0, 1, 4, 1, B.stein).box(5, 0, 0, 6, 3, 1, B.stein).box(0, 5, 0, 6, 6, 1, B.stein).box(1, 4, 0, 5, 4, 1, B.pflaster).fertig('felsbogen', 'Felsbogen', K),
  new Bau().box(0, 0, 0, 3, 0, 3, B.stein).box(1, 1, 1, 2, 1, 2, B.pflaster).set(1, 2, 1, B.stein).fertig('steinhaufen', 'Steinhaufen', K),
  felsBau(3, 4).set(2, 2, 3, B.erz).set(3, 1, 4, B.erz).set(4, 2, 2, B.erz).fertig('erzfels', 'Erzfels', K),
  teich(3, 'Teich klein', 'teich-klein'),
  teich(5, 'Teich groß', 'teich-gross'),
  new Bau().disc(3, 0, 3, 3, 3, B.sand).disc(3, 1, 3, 2, 2, B.sand).box(2, 2, 2, 4, 2, 4, B.sand).set(3, 3, 3, B.sand).set(3, 4, 3, B.rot).fertig('sandburg', 'Sandburg', K),
  new Bau().disc(2, 0, 2, 2, 2, B.schnee).disc(2, 1, 2, 1, 1, B.schnee).disc(2, 2, 2, 1, 1, B.schnee).set(1, 3, 1, B.schnee).set(3, 3, 1, B.schnee).fertig('schneehaufen', 'Schneehaufen', K),
  new Bau().disc(2, 0, 2, 1, 1, B.schnee).disc(2, 1, 2, 1, 1, B.schnee).box(1, 2, 1, 3, 3, 3, B.schnee).set(2, 4, 1, B.schwarz).set(2, 3, 0, B.orange).set(2, 5, 1, B.schwarz).fertig('schneemann', 'Schneemann', K),
  new Bau().box(0, 0, 0, 0, 5, 0, B.eis).box(1, 0, 0, 1, 3, 0, B.eis).set(0, 6, 0, B.eis).fertig('eissaeule', 'Eissäule', K),
  pilz('Pilz rot', 'pilz-rot', B.rot),
  pilz('Pilz orange', 'pilz-orange', B.orange),
  new Bau().box(0, 0, 0, 1, 1, 1, B.orange).set(0, 2, 0, B.gruen).fertig('kuerbis', 'Kürbis', K),
  new Bau().box(0, 0, 0, 6, 0, 4, B.erde).raster([[], ['', ' o o o o', '', ' o o o o', '', ' o o o o']], { o: B.orange }).fertig('kuerbisfeld', 'Kürbisfeld', K),
];
