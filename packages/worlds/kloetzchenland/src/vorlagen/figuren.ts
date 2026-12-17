import { Bau, type Vorlage } from '@brett-und-blatt/welt3d/light';
import { B } from './bausteine';

const KT = 'Tiere & Figuren';
const KZ = 'Zeichen';

/** Vierbeiner: Körper, Kopf, vier Beine, optional Flecken. */
function tier(koerper: number, kopf: number, beine: number, name: string, id: string, extra?: (b: Bau) => void): Vorlage {
  const b = new Bau().box(0, 1, 0, 3, 2, 1, koerper).box(4, 2, 0, 5, 3, 1, kopf);
  for (const [x, z] of [[0, 0], [3, 0], [0, 1], [3, 1]] as const) b.set(x, 0, z, beine);
  b.set(5, 3, 0, B.schwarz).set(5, 3, 1, B.schwarz);
  extra?.(b);
  return b.fertig(id, name, KT);
}

/** Zweibeiner mit Rumpf, Kopf und Armen. */
function figur(rumpf: number, kopf: number, bein: number, name: string, id: string, extra?: (b: Bau) => void): Vorlage {
  const b = new Bau().box(0, 0, 0, 0, 2, 0, bein).box(2, 0, 0, 2, 2, 0, bein).box(0, 3, 0, 2, 5, 0, rumpf).box(1, 6, 0, 1, 7, 0, kopf);
  b.set(-1, 4, 0, rumpf).set(3, 4, 0, rumpf);
  extra?.(b);
  return b.fertig(id, name, KT);
}

/** Zeichen aus einem 3×5-Raster, an der Wand stehend. */
function zeichen(name: string, id: string, raster: readonly string[], farbe: number, rahmen = false): Vorlage {
  const b = new Bau();
  if (rahmen) b.box(-1, -1, 0, raster[0]!.length, raster.length, 0, B.schwarz);
  raster.forEach((zeile, y) => [...zeile].forEach((ch, x) => b.set(x, raster.length - 1 - y, 0, ch === '#' ? farbe : rahmen ? B.weiss : 0)));
  return b.fertig(id, name, KZ);
}

const ZIFFERN: readonly (readonly string[])[] = [
  ['###', '# #', '# #', '# #', '###'], ['  #', ' ##', '  #', '  #', '  #'], ['###', '  #', '###', '#  ', '###'],
  ['###', '  #', '###', '  #', '###'], ['# #', '# #', '###', '  #', '  #'], ['###', '#  ', '###', '  #', '###'],
  ['###', '#  ', '###', '# #', '###'], ['###', '  #', '  #', '  #', '  #'], ['###', '# #', '###', '# #', '###'],
  ['###', '# #', '###', '  #', '###'],
];

export const FIGUREN: readonly Vorlage[] = [
  tier(B.weiss, B.schwarz, B.schwarz, 'Schaf weiß', 'schaf-weiss'),
  tier(B.schwarz, B.weiss, B.weiss, 'Schaf schwarz', 'schaf-schwarz'),
  tier(B.weiss, B.weiss, B.schwarz, 'Kuh', 'kuh', (b) => b.set(1, 2, 0, B.schwarz).set(2, 1, 1, B.schwarz).set(1, 2, 1, B.schwarz).set(5, 4, 0, B.weiss).set(4, 4, 1, B.weiss)),
  tier(B.lehm, B.lehm, B.lehm, 'Schwein', 'schwein'),
  tier(B.lehm, B.lehm, B.dunkelholz, 'Hund', 'hund', (b) => b.set(-1, 2, 0, B.lehm).set(4, 4, 0, B.dunkelholz).set(5, 4, 1, B.dunkelholz)),
  tier(B.schwarz, B.schwarz, B.schwarz, 'Katze', 'katze', (b) => b.set(-1, 2, 1, B.schwarz).set(-1, 3, 1, B.schwarz).set(4, 4, 0, B.schwarz).set(5, 4, 1, B.schwarz)),
  tier(B.orange, B.orange, B.dunkelholz, 'Fuchs', 'fuchs', (b) => b.box(-1, 2, 0, -1, 2, 1, B.weiss)),
  new Bau().box(0, 1, 0, 2, 3, 2, B.weiss).box(0, 2, 0, 0, 2, 2, B.gelb).set(1, 4, 1, B.rot).set(1, 3, 3, B.orange).set(0, 0, 1, B.orange).set(2, 0, 1, B.orange).fertig('huhn', 'Huhn', KT),
  new Bau().box(0, 0, 0, 2, 4, 1, B.schwarz).box(1, 1, 0, 1, 3, 0, B.weiss).set(1, 4, 0, B.orange).set(-1, 2, 0, B.schwarz).set(3, 2, 0, B.schwarz).fertig('pinguin', 'Pinguin', KT),
  new Bau().box(0, 0, 0, 2, 1, 2, B.gelb).box(2, 2, 0, 3, 3, 1, B.gelb).set(4, 2, 0, B.orange).set(3, 3, 0, B.schwarz).fertig('ente', 'Ente', KT),
  new Bau().box(0, 0, 0, 3, 1, 2, B.blau).set(4, 1, 1, B.blau).set(-1, 2, 1, B.blau).set(-1, 0, 1, B.blau).set(3, 1, 0, B.weiss).fertig('fisch', 'Fisch', KT),
  new Bau().box(0, 0, 0, 3, 1, 3, B.gruen).box(1, 2, 1, 2, 2, 2, B.gruen).set(0, 2, 0, B.weiss).set(3, 2, 0, B.weiss).fertig('frosch', 'Frosch', KT),
  new Bau().box(0, 0, 0, 2, 0, 2, B.rot).set(1, 1, 1, B.rot).set(0, 1, 0, B.schwarz).set(2, 1, 2, B.schwarz).fertig('marienkaefer', 'Marienkäfer', KT),
  new Bau().box(0, 0, 0, 2, 1, 1, B.gelb).set(1, 1, 0, B.schwarz).set(1, 0, 1, B.schwarz).set(0, 2, 0, B.glas).set(2, 2, 1, B.glas).fertig('biene', 'Biene', KT),
  new Bau().box(0, 1, 0, 4, 1, 3, B.gruen).box(1, 2, 1, 3, 2, 2, B.gruen).box(5, 1, 1, 5, 2, 2, B.gruen).set(0, 0, 0, B.gruen).set(4, 0, 0, B.gruen).set(0, 0, 3, B.gruen).set(4, 0, 3, B.gruen).fertig('schildkroete', 'Schildkröte', KT),
  new Bau().box(0, 1, 0, 5, 2, 1, B.gruen).box(6, 3, 0, 7, 4, 1, B.gruen).box(1, 3, -1, 1, 4, -1, B.rot).box(3, 3, 2, 3, 4, 2, B.rot).set(-1, 1, 0, B.gruen).set(-2, 1, 0, B.gruen).set(7, 4, 0, B.gelb).box(0, 0, 0, 0, 0, 1, B.gruen).box(4, 0, 0, 4, 0, 1, B.gruen).fertig('drache', 'Drache klein', KT),
  figur(B.rot, B.weiss, B.blau, 'Zwerg', 'zwerg', (b) => b.box(1, 8, 0, 1, 8, 0, B.rot).set(1, 9, 0, B.rot).box(0, 5, 1, 2, 5, 1, B.weiss)),
  figur(B.stein, B.stein, B.stein, 'Ritter', 'ritter', (b) => b.box(1, 8, 0, 1, 8, 0, B.rot).set(-1, 3, 0, B.holz).set(-1, 5, 0, B.holz).set(3, 5, 0, B.holz)),
  figur(B.stein, B.stein, B.pflaster, 'Golem', 'golem', (b) => b.set(1, 7, 1, B.erz).box(-2, 3, 0, -1, 5, 0, B.stein).box(3, 3, 0, 4, 5, 0, B.stein)),
  new Bau().box(1, 0, 1, 1, 5, 1, B.holz).box(-1, 4, 1, 3, 4, 1, B.holz).box(0, 5, 1, 2, 7, 1, B.stroh).box(1, 8, 1, 1, 8, 1, B.dunkelholz).box(0, 9, 0, 2, 9, 2, B.dunkelholz).fertig('vogelscheuche', 'Vogelscheuche', KT),
  figur(B.weiss, B.gelb, B.schwarz, 'Roboter', 'roboter', (b) => b.set(1, 8, 0, B.laterne).set(0, 7, 0, B.rot).set(1, 7, -1, B.gelb)),
  figur(B.gelb, B.lehm, B.blau, 'Bauer', 'bauer', (b) => b.box(0, 8, 0, 2, 8, 0, B.stroh).set(1, 9, 0, B.stroh)),
  figur(B.weiss, B.lehm, B.schwarz, 'Bäcker', 'baecker', (b) => b.box(0, 8, 0, 2, 9, 0, B.weiss)),
  figur(B.lila, B.lehm, B.lila, 'Zauberer', 'zauberer', (b) => b.box(0, 8, 0, 2, 8, 0, B.lila).set(1, 9, 0, B.lila).set(1, 10, 0, B.lila).set(3, 5, 0, B.holz).set(3, 6, 0, B.holz).set(3, 7, 0, B.laterne)),
  figur(B.schnee, B.schnee, B.schnee, 'Schneefigur', 'schneefigur', (b) => b.set(1, 6, -1, B.orange)),
  ...ZIFFERN.map((r, i) => zeichen(`Ziffer ${i}`, `ziffer-${i}`, r, B.schwarz, true)),
  zeichen('Pfeil rechts', 'pfeil-rechts', ['  #  ', '   # ', '#####', '   # ', '  #  '], B.rot),
  zeichen('Pfeil links', 'pfeil-links', ['  #  ', ' #   ', '#####', ' #   ', '  #  '], B.rot),
  zeichen('Pfeil hoch', 'pfeil-hoch', ['  #  ', ' ### ', '# # #', '  #  ', '  #  '], B.rot),
  zeichen('Pfeil runter', 'pfeil-runter', ['  #  ', '  #  ', '# # #', ' ### ', '  #  '], B.rot),
  zeichen('Herz', 'herz', [' # # ', '#####', '#####', ' ### ', '  #  '], B.rot),
  zeichen('Stern', 'stern', ['  #  ', '#####', ' ### ', ' # # ', '#   #'], B.gelb),
  zeichen('Smiley', 'smiley', ['#####', '# # #', '#   #', '# # #', '#####'], B.gelb),
  zeichen('Kreuz', 'kreuz', ['#   #', ' # # ', '  #  ', ' # # ', '#   #'], B.schwarz),
  zeichen('Haken', 'haken', ['    #', '   # ', '#  # ', ' ##  ', '  #  '], B.gruen),
  zeichen('Ausrufezeichen', 'ausruf', ['#', '#', '#', ' ', '#'], B.orange),
];
