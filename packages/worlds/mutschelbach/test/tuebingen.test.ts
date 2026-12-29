import { describe, expect, it } from 'vitest';
import { FernKacheln } from '../src/fernKacheln';
import { flussDistance, neckarDistance } from '../src/geo/heimat';
import { NEUE_LANDSCHAFT } from '../src/geo/landschaft';
import { inTuebingen, nordDesNeckars, regenwaldTiefe, tuebingenGegend } from '../src/geo/tuebingen';
import { LAND_WEGE, kranzTon } from '../src/kranz';
import { landschaftAn } from '../src/landschaften';
import { standHoehe } from '../src/bruecke';
import { ABSCHNITT } from '../src/physik';
import { WASSER_Y, buildRelief } from '../src/relief';
import { weglaenge, zwischenziel } from '../src/route';
import { buildWelt } from '../src/welt';

const relief = buildRelief();
const y = relief.y;

describe.runIf(NEUE_LANDSCHAFT)('Tübinger Landschaft', () => {
  it('führt den Neckar von der Nordwestküste bis nach Tübingen', () => {
    for (const [x, z] of [[-1820, -1385], [-1580, -1220], [-1340, -1055], [-1140, -870], [-980, -654], [-800, -516]] as const) {
      expect(neckarDistance(x, z)).toBeLessThan(8);
      expect(y(x, z), `${x}, ${z}`).toBeLessThan(WASSER_Y - 1);
    }
    expect(y(-2060, -1545)).toBeLessThan(WASSER_Y);
  });

  it('hat Schlossberg, Spitzberg, Wurmlinger Berg und Österberg zwischen Neckar und Ammer', () => {
    for (const [name, x, z, von] of [['Schlossberg', -1128, -1004, 20], ['Spitzberg', -1365, -1235, 29], ['Wurmlinger Berg', -1575, -1392, 32], ['Österberg', -900, -765, 25]] as const) {
      expect(y(x, z), name).toBeGreaterThan(von);
      expect(tuebingenGegend(x, z), name).toBe('spitzberg');
    }
    // Die Altstadt liegt auf dem Sattel, das Ammertal dahinter ist flach und trocken.
    expect(y(-1048, -915)).toBeLessThan(10);
    for (const [x, z] of [[-1250, -1240], [-1130, -1115], [-1020, -1000]] as const) {
      expect(flussDistance(x, z)).toBeGreaterThan(14);
      expect(y(x, z), `${x}, ${z}`).toBeGreaterThan(0.2);
      expect(y(x, z), `${x}, ${z}`).toBeLessThan(6);
    }
    // Der Schönbuch gehört ganz zum Regenwald, bis an den Rand des Ammertals und den Neckar.
    for (const [x, z] of [[-1070, -1420], [-1500, -1800], [-900, -1250], [-700, -900], [-640, -620]] as const) {
      expect(regenwaldTiefe(x, z), `${x}, ${z}`).toBeGreaterThan(0);
      expect(landschaftAn(x, z)?.name).toBe('Regenwald');
    }
    expect(tuebingenGegend(-1250, -1240)).toBe('tal');
    expect(y(-1070, -1420)).toBeGreaterThan(28);
    expect(landschaftAn(-1100, -980)?.name).toBe('Tübingen');
  });

  it('ist über einen Weg mit Brücke ohne steile Stellen zu erreichen', () => {
    const weg = LAND_WEGE.tuebingen;
    let vor: number | null = null;
    for (let i = 1; i < weg.length; i += 1) {
      const [[ax, az], [bx, bz]] = [weg[i - 1]!, weg[i]!];
      const lang = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < lang; t += 2) {
        const h = standHoehe(relief, ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang);
        expect(h).toBeGreaterThan(WASSER_Y);
        if (vor !== null) expect(Math.abs(h - vor) / 2, `${ax}, ${az}`).toBeLessThan(0.75);
        vor = h;
      }
    }
    // Wegweiser und Fahne folgen dem Weg am Hang entlang.
    expect(zwischenziel([-1126, -482], [-1052, -902])).toEqual([-1165, -542]);
    expect(weglaenge([0, -90], [-1052, -902])).toBeLessThan(3200);
  });

  it('lässt den Regenwald bis ans Nordufer des Neckars wachsen', () => {
    const welt = buildWelt();
    const kacheln = new FernKacheln(welt);
    for (const x of [-250, -60, 120, 330, 560]) {
      // Der erste trockene Punkt am Nordufer.
      let z = -560;
      while (nordDesNeckars(x, z) < 40) z -= 5;
      expect(regenwaldTiefe(x, z), `${x}, ${z}`).toBeGreaterThan(0);
      expect(kranzTon(1, x, z)?.farbe).toEqual([66, 116, 62]);
      expect(kranzTon(1, x, z + 100)).toBeNull();
    }
    let baeume = 0;
    let falsch = 0;
    for (let ix = Math.floor(-300 / ABSCHNITT); ix <= 4; ix += 1) {
      for (let iz = -8; iz <= -5; iz += 1) {
        for (const t of kacheln.at(ix, iz)?.gross ?? []) {
          if (Math.hypot(t.pos[0], t.pos[2]) > 990) continue;
          baeume += 1;
          if (nordDesNeckars(t.pos[0], t.pos[2]) < 0) falsch += 1;
        }
      }
    }
    expect(baeume).toBeGreaterThan(150);
    expect(falsch).toBe(0);
  });

  it('trennt Tübingen und Regenwald ohne Lücke', () => {
    for (let x = -1300; x < -450; x += 25) for (let z = -1900; z < -700; z += 25) if (Math.hypot(x, z) > 980 && nordDesNeckars(x, z) > 0) expect(inTuebingen(x, z) !== regenwaldTiefe(x, z) > 0, `${x}, ${z}`).toBe(true);
  });
});
