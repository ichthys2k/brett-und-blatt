import { Bau, type Vorlage } from '@brett-und-blatt/welt3d/light';
import { B, FARBEN } from './bausteine';

/** Zäune, Mauern, Wege. */
const KW = 'Zäune & Wege';
/** Gebäude. */
const KG = 'Gebäude';
/** Fahrzeuge. */
const KF = 'Fahrzeuge';

function zaun(n: number, mat: number, pfosten: number, name: string, id: string): Vorlage {
  const b = new Bau();
  for (let x = 0; x < n; x += 1) {
    b.set(x, 0, 0, x % 2 === 0 ? pfosten : mat);
    if (x % 2 === 1) b.set(x, 1, 0, mat);
    if (x % 2 === 0) b.set(x, 1, 0, pfosten);
  }
  return b.fertig(id, name, KW);
}

function mauer(n: number, h: number, mat: number, zinnen: boolean, name: string, id: string): Vorlage {
  const b = new Bau().box(0, 0, 0, n - 1, h - 1, 0, mat);
  if (zinnen) for (let x = 0; x < n; x += 2) b.set(x, h, 0, mat);
  return b.fertig(id, name, KW);
}

function huette(dach: number, name: string, id: string): Vorlage {
  const b = new Bau().box(0, 0, 0, 4, 0, 4, B.planken);
  b.shell(0, 0, 0, 4, 3, 4, B.planken).box(1, 0, 1, 3, 0, 3, B.planken);
  for (const [x, z] of [[0, 0], [4, 0], [0, 4], [4, 4]] as const) b.box(x, 0, z, x, 3, z, B.holz);
  b.set(2, 1, 4, 0).set(2, 2, 4, 0).set(0, 2, 2, B.glas).set(4, 2, 2, B.glas).set(2, 2, 0, B.glas);
  b.box(0, 4, 0, 4, 4, 4, dach).box(1, 5, 1, 3, 5, 3, dach).set(2, 6, 2, dach);
  return b.fertig(id, name, KG);
}

function haus(w: number, d: number, stockwerke: number, wand: number, dach: number, name: string, id: string): Vorlage {
  const h = stockwerke * 3;
  const b = new Bau().box(0, 0, 0, w - 1, 0, d - 1, B.planken);
  b.shell(0, 1, 0, w - 1, h, d - 1, wand).box(1, 1, 1, w - 2, h - 1, d - 2, 0);
  for (const [x, z] of [[0, 0], [w - 1, 0], [0, d - 1], [w - 1, d - 1]] as const) b.box(x, 1, z, x, h, z, B.holz);
  b.box(w >> 1, 1, d - 1, w >> 1, 2, d - 1, 0);
  for (let s = 0; s < stockwerke; s += 1) {
    const y = 2 + s * 3;
    for (let x = 2; x < w - 2; x += 2) b.set(x, y, 0, B.glas);
    b.set(0, y, d >> 1, B.glas).set(w - 1, y, d >> 1, B.glas);
    if (s > 0) b.box(1, y - 1, 1, w - 2, y - 1, d - 2, B.planken);
  }
  const rw = (w + 1) >> 1;
  for (let i = 0; i < rw; i += 1) {
    b.box(i, h + 1 + i, 0, i, h + 1 + i, d - 1, dach).box(w - 1 - i, h + 1 + i, 0, w - 1 - i, h + 1 + i, d - 1, dach);
  }
  b.set(w >> 1, 1, d - 2, B.laterne);
  return b.fertig(id, name, KG);
}

function turm(r: number, h: number, mat: number, name: string, id: string): Vorlage {
  const b = new Bau();
  for (let y = 0; y < h; y += 1) {
    b.disc(r, y, r, r, r, mat);
    b.disc(r, y, r, r - 1, r - 1, 0);
  }
  b.disc(r, h, r, r, r, mat).disc(r, h, r, r - 1, r - 1, B.planken);
  for (let a = 0; a < 8; a += 1) b.set(r + Math.round(Math.cos(a * Math.PI / 4) * r), h + 1, r + Math.round(Math.sin(a * Math.PI / 4) * r), mat);
  b.set(r, 1, 0, 0).set(r, 2, 0, 0).set(r, Math.min(h - 2, 4), 0, B.glas);
  return b.fertig(id, name, KG);
}

function marktstand(farbe: number, name: string, id: string): Vorlage {
  const b = new Bau().box(0, 0, 0, 4, 0, 2, B.planken);
  for (const [x, z] of [[0, 0], [4, 0], [0, 2], [4, 2]] as const) b.box(x, 1, z, x, 2, z, B.holz);
  b.box(1, 1, 2, 3, 1, 2, B.planken).box(0, 3, 0, 4, 3, 2, farbe).box(1, 4, 0, 3, 4, 2, B.weiss);
  b.set(1, 2, 2, B.stroh).set(3, 2, 2, B.rot);
  return b.fertig(id, name, KG);
}

function zelt(farbe: number, name: string, id: string): Vorlage {
  const b = new Bau();
  for (let i = 0; i < 3; i += 1) b.box(i, i, 0, 5 - i, i, 5, i === 2 ? B.weiss : farbe);
  b.box(2, 0, 0, 3, 1, 0, 0).box(2, 0, 5, 3, 0, 5, farbe);
  return b.fertig(id, name, KG);
}

function boot(len: number, segel: number | null, name: string, id: string): Vorlage {
  const b = new Bau().box(0, 0, 1, len - 1, 0, 3, B.planken).box(0, 1, 0, len - 1, 1, 0, B.planken).box(0, 1, 4, len - 1, 1, 4, B.planken);
  b.box(1, 1, 1, len - 2, 1, 3, 0).set(len, 1, 2, B.planken).box(1, 1, 2, 1, 1, 2, B.holz);
  if (segel !== null) {
    b.box(len >> 1, 1, 2, len >> 1, 6, 2, B.holz);
    for (let y = 2; y <= 5; y += 1) b.box((len >> 1) + 1, y, 2, (len >> 1) + 1 + (6 - y) % 4, y, 2, segel);
  }
  return b.fertig(id, name, KF);
}

export const BAUWERKE: readonly Vorlage[] = [
  zaun(3, B.planken, B.holz, 'Holzzaun 3', 'zaun-3'),
  zaun(5, B.planken, B.holz, 'Holzzaun 5', 'zaun-5'),
  zaun(9, B.planken, B.holz, 'Holzzaun 9', 'zaun-9'),
  zaun(5, B.dunkelholz, B.dunkelholz, 'Dunkler Zaun 5', 'zaun-dunkel-5'),
  new Bau().box(0, 0, 0, 4, 0, 0, B.holz).box(0, 1, 0, 0, 1, 0, B.holz).box(4, 1, 0, 4, 1, 0, B.holz).box(0, 0, 0, 0, 0, 4, B.holz).box(0, 1, 4, 0, 1, 4, B.holz).fertig('zaun-ecke', 'Zaunecke', KW),
  new Bau().box(0, 0, 0, 0, 2, 0, B.holz).box(4, 0, 0, 4, 2, 0, B.holz).box(1, 2, 0, 3, 2, 0, B.planken).set(2, 3, 0, B.schild).fertig('zauntor', 'Zauntor', KW),
  mauer(5, 2, B.pflaster, false, 'Steinmauer niedrig', 'mauer-niedrig'),
  mauer(5, 4, B.pflaster, false, 'Steinmauer hoch', 'mauer-hoch'),
  mauer(7, 4, B.stein, true, 'Burgmauer mit Zinnen', 'mauer-zinnen'),
  mauer(5, 3, B.ziegel, false, 'Backsteinmauer', 'mauer-ziegel'),
  mauer(5, 3, B.moos, false, 'Moosmauer', 'mauer-moos'),
  new Bau().box(0, 0, 0, 4, 1, 0, B.laub).fertig('hecke-5', 'Hecke 5', KW),
  new Bau().box(0, 0, 0, 4, 1, 0, B.laub).box(0, 0, 0, 0, 1, 4, B.laub).fertig('hecke-ecke', 'Heckenecke', KW),
  new Bau().box(0, 0, 0, 2, 0, 4, B.pflaster).fertig('weg-3x5', 'Pflasterweg', KW),
  new Bau().box(0, 0, 0, 4, 0, 4, B.pflaster).fertig('platz-5', 'Platz 5×5', KW),
  new Bau().disc(3, 0, 3, 3, 3, B.pflaster).disc(3, 0, 3, 1, 1, B.moos).fertig('platz-rund', 'Platz rund', KW),
  new Bau().box(0, 0, 0, 2, 0, 4, B.sand).fertig('sandweg', 'Sandweg', KW),
  new Bau().box(0, 0, 0, 2, 0, 0, B.planken).box(0, 1, 1, 2, 1, 1, B.planken).box(0, 2, 2, 2, 2, 2, B.planken).box(0, 3, 3, 2, 3, 3, B.planken).fertig('treppe', 'Treppe', KW),
  new Bau().box(0, 1, 0, 2, 1, 8, B.planken).box(0, 2, 0, 0, 2, 8, B.holz).box(2, 2, 0, 2, 2, 8, B.holz).fertig('bruecke', 'Brücke', KW),
  new Bau().box(0, 0, 0, 1, 0, 6, B.planken).box(0, -1, 0, 0, -1, 0, B.holz).box(1, -1, 6, 1, -1, 6, B.holz).fertig('steg', 'Holzsteg', KW),
  new Bau().box(0, 0, 0, 1, 4, 0, B.stein).box(5, 0, 0, 6, 4, 0, B.stein).box(0, 5, 0, 6, 6, 0, B.stein).box(2, 4, 0, 4, 4, 0, B.pflaster).fertig('torbogen', 'Torbogen', KW),
  ...FARBEN.map(([n, f]) => huette(f === B.weiss ? B.schnee : f, `Hütte, Dach ${n}`, `huette-${n}`)),
  haus(7, 7, 1, B.fachwerk, B.dach, 'Fachwerkhaus klein', 'fachwerk-klein'),
  haus(9, 7, 2, B.fachwerk, B.dach, 'Fachwerkhaus mittel', 'fachwerk-mittel'),
  haus(9, 9, 2, B.fachwerk, B.dach, 'Fachwerkhaus groß', 'fachwerk-gross'),
  haus(7, 7, 1, B.ziegel, B.dunkelholz, 'Backsteinhaus', 'ziegelhaus'),
  haus(7, 7, 1, B.pflaster, B.dach, 'Steinhaus', 'steinhaus'),
  haus(7, 7, 1, B.lehm, B.stroh, 'Lehmhaus', 'lehmhaus'),
  haus(7, 5, 1, B.holz, B.stroh, 'Strohdachhütte', 'strohhuette'),
  haus(11, 7, 1, B.planken, B.dunkelholz, 'Scheune', 'scheune'),
  haus(9, 5, 1, B.holz, B.planken, 'Stall', 'stall'),
  haus(7, 7, 2, B.marmor, B.blau, 'Marmorvilla', 'marmorvilla'),
  haus(9, 7, 2, B.fachwerk, B.dunkelholz, 'Taverne', 'taverne'),
  haus(7, 5, 1, B.ziegel, B.dach, 'Bäckerei', 'baeckerei'),
  haus(7, 5, 1, B.stein, B.schwarz, 'Schmiede', 'schmiede'),
  haus(9, 9, 1, B.eis, B.schnee, 'Eishaus', 'eishaus'),
  turm(2, 6, B.pflaster, 'Turm klein', 'turm-klein'),
  turm(3, 10, B.stein, 'Turm mittel', 'turm-mittel'),
  turm(4, 16, B.stein, 'Turm hoch', 'turm-hoch'),
  turm(3, 9, B.ziegel, 'Backsteinturm', 'turm-ziegel'),
  turm(2, 8, B.holz, 'Wachturm', 'turm-holz'),
  new Bau().box(0, 0, 0, 6, 0, 6, B.marmor).box(0, 1, 0, 0, 4, 0, B.marmor).box(6, 1, 0, 6, 4, 0, B.marmor).box(0, 1, 6, 0, 4, 6, B.marmor).box(6, 1, 6, 6, 4, 6, B.marmor).box(0, 5, 0, 6, 5, 6, B.marmor).box(1, 6, 1, 5, 6, 5, B.marmor).set(3, 7, 3, B.marmor).fertig('pavillon', 'Marmorpavillon', KG),
  new Bau().shell(0, 0, 0, 6, 4, 6, B.glas).box(0, 0, 0, 6, 0, 6, B.planken).box(3, 1, 0, 3, 2, 0, 0).box(1, 1, 1, 5, 1, 1, B.erde).box(1, 1, 5, 5, 1, 5, B.erde).fertig('gewaechshaus', 'Gewächshaus', KG),
  new Bau().disc(4, 0, 4, 4, 4, B.schnee).disc(4, 1, 4, 4, 4, B.schnee).disc(4, 2, 4, 3, 3, B.schnee).disc(4, 3, 4, 2, 2, B.schnee).disc(4, 1, 4, 3, 3, 0).disc(4, 2, 4, 2, 2, 0).box(4, 1, 0, 4, 1, 1, 0).fertig('iglu', 'Iglu', KG),
  new Bau().box(3, 0, 3, 3, 5, 3, B.holz).box(0, 6, 0, 6, 6, 6, B.planken).shell(1, 7, 1, 5, 9, 5, B.planken).box(2, 10, 2, 4, 10, 4, B.dach).box(3, 0, 4, 3, 5, 4, B.holz).fertig('baumhaus', 'Baumhaus', KG),
  new Bau().box(0, 0, 0, 4, 0, 4, B.stein).box(1, 1, 1, 3, 6, 3, B.weiss).box(2, 7, 2, 2, 8, 2, B.holz).box(0, 5, 2, 4, 5, 2, B.holz).box(2, 5, 0, 2, 5, 4, B.holz).fertig('muehle', 'Windmühle', KG),
  new Bau().box(1, 0, 1, 3, 8, 3, B.stein).box(0, 9, 0, 4, 9, 4, B.dach).box(1, 10, 1, 3, 10, 3, B.dach).set(2, 11, 2, B.dach).box(2, 0, 0, 2, 1, 0, 0).fertig('silo', 'Silo', KG),
  new Bau().box(0, 0, 0, 6, 0, 10, B.pflaster).shell(0, 1, 0, 6, 7, 10, B.stein).box(1, 1, 1, 5, 7, 9, 0).box(2, 1, 10, 4, 3, 10, 0).box(2, 4, 10, 4, 4, 10, B.glas).box(0, 8, 0, 6, 8, 10, B.dach).box(2, 9, 0, 4, 9, 10, B.dach).fertig('kirche', 'Kirche', KG),
  new Bau().box(0, 0, 0, 4, 6, 0, B.stein).box(8, 0, 0, 12, 6, 0, B.stein).box(5, 4, 0, 7, 6, 0, B.stein).box(5, 7, 0, 7, 7, 0, B.pflaster).box(0, 7, 0, 12, 7, 0, B.stein).box(5, 0, 0, 7, 3, 0, 0).box(5, 3, 0, 7, 3, 0, B.dunkelholz).fertig('burgtor', 'Burgtor', KG),
  new Bau().box(0, 0, 0, 4, 4, 4, B.stein).box(1, 5, 1, 3, 5, 3, B.stein).box(0, 5, 0, 0, 5, 0, B.stein).box(4, 5, 4, 4, 5, 4, B.stein).box(4, 5, 0, 4, 5, 0, B.stein).box(0, 5, 4, 0, 5, 4, B.stein).fertig('burgecke', 'Burgmauer-Ecke', KG),
  new Bau().box(0, 0, 0, 8, 0, 6, B.erde).box(0, 1, 0, 0, 3, 0, B.holz).box(8, 1, 0, 8, 3, 0, B.holz).box(0, 4, 0, 8, 4, 0, B.holz).box(1, 1, 1, 7, 1, 5, B.stroh).fertig('lagerplatz', 'Lagerplatz', KG),
  new Bau().box(0, 0, 0, 6, 0, 6, B.marmor).box(1, 1, 1, 1, 5, 1, B.marmor).box(5, 1, 1, 5, 5, 1, B.marmor).box(1, 1, 5, 1, 5, 5, B.marmor).box(5, 1, 5, 5, 5, 5, B.marmor).box(0, 6, 0, 6, 6, 6, B.marmor).box(1, 7, 1, 5, 7, 5, B.marmor).box(2, 8, 2, 4, 8, 4, B.marmor).fertig('tempel', 'Marmortempel', KG),
  new Bau().box(0, 0, 0, 6, 0, 6, B.stein).box(1, 1, 1, 5, 1, 5, B.stein).box(2, 2, 2, 4, 2, 4, B.stein).box(3, 3, 3, 3, 8, 3, B.stein).box(2, 9, 2, 4, 9, 4, B.glas).set(3, 9, 3, B.laterne).box(2, 10, 2, 4, 10, 4, B.rot).set(3, 11, 3, B.rot).fertig('leuchtturm', 'Leuchtturm', KG),
  new Bau().box(0, 0, 0, 2, 0, 2, B.holz).box(1, 1, 1, 1, 6, 1, B.holz).box(0, 7, 0, 2, 7, 2, B.dach).box(1, 8, 1, 1, 8, 1, B.dach).fertig('pagode', 'Pagode', KG),
  ...FARBEN.slice(1, 5).map(([n, f]) => marktstand(f, `Marktstand ${n}`, `marktstand-${n}`)),
  ...FARBEN.slice(1, 4).map(([n, f]) => zelt(f, `Zelt ${n}`, `zelt-${n}`)),
  boot(5, null, 'Ruderboot', 'ruderboot'),
  boot(7, B.weiss, 'Segelboot', 'segelboot'),
  boot(9, B.rot, 'Segelschiff', 'segelschiff'),
  new Bau().box(0, 0, 0, 4, 0, 4, B.holz).box(0, 1, 0, 0, 1, 0, B.dunkelholz).box(4, 1, 4, 4, 1, 4, B.dunkelholz).fertig('floss', 'Floß', KF),
  new Bau().box(0, 1, 0, 4, 1, 2, B.planken).box(0, 2, 0, 4, 2, 0, B.planken).box(0, 2, 2, 4, 2, 2, B.planken).set(0, 0, 0, B.holz).set(0, 0, 2, B.holz).set(4, 0, 0, B.holz).set(4, 0, 2, B.holz).fertig('karren', 'Karren', KF),
  new Bau().box(1, 0, 1, 1, 6, 1, B.weiss).box(0, 0, 0, 0, 2, 0, B.rot).box(2, 0, 2, 2, 2, 2, B.rot).box(0, 0, 2, 0, 2, 2, B.rot).box(2, 0, 0, 2, 2, 0, B.rot).set(1, 7, 1, B.rot).set(1, 3, 0, B.glas).fertig('rakete', 'Rakete', KF),
  new Bau().box(0, 0, 2, 8, 0, 2, B.weiss).box(3, 0, 0, 5, 0, 4, B.rot).box(0, 1, 2, 0, 2, 2, B.rot).set(7, 1, 2, B.glas).fertig('flugzeug', 'Flugzeug', KF),
  new Bau().disc(3, 4, 3, 3, 3, B.rot).disc(3, 5, 3, 2, 2, B.gelb).disc(3, 3, 3, 2, 2, B.blau).box(2, 0, 2, 4, 0, 4, B.planken).box(2, 1, 2, 2, 2, 2, B.holz).box(4, 1, 4, 4, 2, 4, B.holz).fertig('ballon', 'Heißluftballon', KF),
  new Bau().box(0, 1, 0, 6, 3, 2, B.rot).box(1, 4, 0, 5, 4, 2, B.schwarz).box(0, 0, 0, 6, 0, 0, B.schwarz).box(0, 0, 2, 6, 0, 2, B.schwarz).set(6, 2, 1, B.glas).fertig('lok', 'Lokomotive', KF),
];
