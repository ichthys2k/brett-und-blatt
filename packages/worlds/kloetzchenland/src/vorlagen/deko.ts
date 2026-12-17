import { Bau, type Vorlage } from '@brett-und-blatt/welt3d/light';
import { B, FARBEN } from './bausteine';

const K = 'Möbel & Deko';

function bett(farbe: number, name: string, id: string): Vorlage {
  return new Bau().box(0, 0, 0, 2, 0, 3, B.planken).box(0, 1, 0, 2, 1, 2, farbe).box(0, 1, 3, 2, 1, 3, B.weiss).box(0, 1, 0, 2, 2, 0, B.holz).fertig(id, name, K);
}
function fahne(farbe: number, name: string, id: string): Vorlage {
  return new Bau().box(0, 0, 0, 0, 7, 0, B.holz).box(1, 4, 0, 3, 6, 0, farbe).set(0, 8, 0, B.laterne).fertig(id, name, K);
}
function teppich(farbe: number, name: string, id: string): Vorlage {
  return new Bau().box(0, 0, 0, 4, 0, 6, farbe).box(1, 0, 1, 3, 0, 5, B.weiss).box(2, 0, 2, 2, 0, 4, farbe).fertig(id, name, K);
}
function schirm(farbe: number, name: string, id: string): Vorlage {
  return new Bau().box(2, 0, 2, 2, 3, 2, B.holz).disc(2, 4, 2, 3, 3, farbe).set(2, 5, 2, farbe).fertig(id, name, K);
}

export const DEKO: readonly Vorlage[] = [
  new Bau().box(0, 0, 0, 1, 0, 1, B.planken).box(0, 1, 0, 1, 1, 1, B.planken).fertig('tisch-klein', 'Tisch klein', K),
  new Bau().box(0, 1, 0, 4, 1, 1, B.planken).box(0, 0, 0, 0, 0, 0, B.holz).box(4, 0, 0, 4, 0, 0, B.holz).box(0, 0, 1, 0, 0, 1, B.holz).box(4, 0, 1, 4, 0, 1, B.holz).fertig('tisch-lang', 'Tisch lang', K),
  new Bau().set(0, 0, 0, B.holz).set(0, 1, 0, B.planken).set(0, 2, 0, B.holz).fertig('stuhl', 'Stuhl', K),
  new Bau().box(0, 0, 0, 3, 0, 0, B.planken).set(0, 0, 0, B.holz).set(3, 0, 0, B.holz).box(0, 1, 0, 3, 1, 0, 0).box(0, 1, -1, 3, 1, -1, B.planken).fertig('bank', 'Bank', K),
  ...FARBEN.slice(1, 5).map(([n, f]) => bett(f, `Bett ${n}`, `bett-${n}`)),
  new Bau().box(0, 0, 0, 3, 3, 0, B.planken).box(1, 0, 0, 1, 3, 0, 0).box(2, 1, 0, 2, 1, 0, B.stroh).box(0, 3, 0, 3, 3, 0, B.dunkelholz).fertig('regal', 'Regal', K),
  new Bau().box(0, 0, 0, 2, 1, 1, B.dunkelholz).set(1, 1, 0, B.gelb).fertig('truhe', 'Truhe', K),
  new Bau().box(0, 0, 0, 2, 1, 2, B.pflaster).set(1, 1, 1, B.laterne).box(1, 2, 1, 1, 4, 1, B.pflaster).fertig('herd', 'Herd mit Schornstein', K),
  new Bau().box(0, 0, 0, 1, 2, 1, B.dunkelholz).box(0, 1, 0, 1, 1, 1, B.holz).fertig('fass', 'Fass', K),
  new Bau().box(0, 0, 0, 1, 0, 1, B.planken).box(2, 0, 0, 2, 0, 1, B.planken).set(0, 1, 0, B.planken).set(1, 1, 1, B.holz).fertig('kisten', 'Kistenstapel', K),
  new Bau().box(0, 0, 0, 0, 3, 0, B.holz).set(0, 4, 0, B.laterne).fertig('laternenpfosten', 'Laternenpfosten', K),
  new Bau().box(0, 0, 0, 0, 6, 0, B.dunkelholz).set(0, 7, 0, B.laterne).set(1, 6, 0, B.dunkelholz).set(1, 5, 0, B.laterne).fertig('laterne-hoch', 'Hohe Laterne', K),
  new Bau().box(0, 0, 0, 2, 1, 2, B.pflaster).set(1, 1, 1, B.wasser).fertig('brunnen-klein', 'Brunnen klein', K),
  new Bau().disc(3, 0, 3, 3, 3, B.pflaster).disc(3, 1, 3, 3, 3, B.pflaster).disc(3, 1, 3, 2, 2, B.wasser).box(3, 2, 3, 3, 4, 3, B.marmor).set(3, 5, 3, B.laterne).fertig('brunnen-gross', 'Springbrunnen', K),
  new Bau().box(0, 0, 0, 0, 3, 0, B.marmor).box(0, 4, 0, 2, 4, 2, B.marmor).box(0, 0, 2, 0, 3, 2, B.marmor).box(2, 0, 0, 2, 3, 0, B.marmor).box(2, 0, 2, 2, 3, 2, B.marmor).fertig('saeule', 'Marmorsäulen', K),
  new Bau().box(0, 0, 0, 2, 0, 2, B.marmor).box(0, 1, 0, 2, 3, 0, 0).box(1, 1, 1, 1, 4, 1, B.marmor).box(0, 3, 1, 2, 3, 1, B.marmor).set(1, 5, 1, B.marmor).set(1, 6, 1, B.marmor).fertig('statue', 'Marmorstatue', K),
  new Bau().box(0, 0, 0, 0, 2, 0, B.holz).box(0, 2, 0, 2, 3, 0, B.planken).set(1, 3, 0, B.schild).fertig('anschlagtafel', 'Anschlagtafel', K),
  ...FARBEN.map(([n, f]) => fahne(f, `Fahne ${n}`, `fahne-${n}`)),
  ...FARBEN.slice(1, 5).map(([n, f]) => teppich(f, `Teppich ${n}`, `teppich-${n}`)),
  schirm(B.rot, 'Sonnenschirm rot', 'schirm-rot'),
  schirm(B.gelb, 'Sonnenschirm gelb', 'schirm-gelb'),
  new Bau().box(0, 0, 0, 2, 0, 2, B.stein).box(1, 1, 1, 1, 1, 1, B.pflaster).set(1, 2, 1, B.laterne).fertig('feuerstelle', 'Feuerstelle', K),
  new Bau().box(0, 0, 0, 4, 0, 4, B.holz).box(0, 1, 0, 0, 1, 4, B.holz).box(4, 1, 0, 4, 1, 4, B.holz).box(0, 1, 0, 4, 1, 0, B.holz).box(1, 1, 1, 3, 1, 3, B.sand).fertig('sandkasten', 'Sandkasten', K),
  new Bau().box(0, 0, 0, 0, 4, 0, B.holz).box(4, 0, 0, 4, 4, 0, B.holz).box(0, 4, 0, 4, 4, 0, B.holz).box(2, 1, 0, 2, 3, 0, B.dunkelholz).set(2, 0, 0, B.schwarz).fertig('schaukel', 'Schaukel', K),
];
