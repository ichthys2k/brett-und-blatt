import { describe, expect, it } from 'vitest';
import {
  ALERT_MAX,
  HUD_VIOLENCE_WORDS,
  SYMBOL_NAMES,
  abilitySpeech,
  aimFromDrag,
  arcPositions,
  cooldownShare,
  cooldownText,
  dismissAlert,
  expireAlerts,
  formatClock,
  gridPixels,
  hexRgba,
  pushAlert,
  shopBlock,
  stratForm,
  symbolIcon,
  symbolSvg,
  unitCardGroups,
  visibleAlerts,
  type HudAlert,
  type UnitCardView,
} from '../src/light';

const icon = symbolIcon('bauer');

describe('Zielen mit dem Daumen', () => {
  it('liefert Richtung, Weite und Abbruch in der Mitte', () => {
    expect(aimFromDrag(40, 0, 80)).toEqual({ dx: 1, dy: 0, dist: 0.5, cancel: false });
    expect(aimFromDrag(0, -200, 80)).toMatchObject({ dy: -1, dist: 1, cancel: false });
    expect(aimFromDrag(5, 5).cancel).toBe(true);
    expect(aimFromDrag(0, 0)).toEqual({ dx: 0, dy: 0, dist: 0, cancel: true });
  });

  it('rechnet Abklingzeit und Daumenbogen', () => {
    expect(cooldownShare(5, 10)).toBe(0.5);
    expect(cooldownShare(0, 10)).toBe(0);
    expect(cooldownText(0)).toBe('');
    expect(cooldownText(5.4)).toBe('6');
    expect(cooldownText(1.25)).toBe('1,3');
    const arc = arcPositions(4);
    for (let i = 1; i < arc.points.length; i += 1) {
      expect(Math.hypot(arc.points[i]!.x - arc.points[i - 1]!.x, arc.points[i]!.y - arc.points[i - 1]!.y)).toBeGreaterThanOrEqual(60);
    }
    expect(arcPositions(0).points).toEqual([]);
    expect(abilitySpeech({ id: 'a', name: 'Welle', icon, hint: 'Macht nass', cooldown: 3.2, cooldownMax: 9, ready: false })).toBe('Welle. Macht nass. noch 4 Sekunden');
  });
});

describe('Meldungen', () => {
  const alert = (id: string, extra: Partial<HudAlert> = {}): HudAlert => ({ id, text: id, tone: 'info', ...extra });

  it('sperrt dieselbe Art für eine Weile, auch nach dem Ausblenden', () => {
    let list = pushAlert([], alert('a', { kind: 'nass' }), 0);
    expect(pushAlert(list, alert('b', { kind: 'nass' }), 1000)).toBe(list);
    list = dismissAlert(list, 'a');
    expect(visibleAlerts(list)).toEqual([]);
    expect(pushAlert(list, alert('b', { kind: 'nass' }), 2000)).toBe(list);
    expect(visibleAlerts(pushAlert(list, alert('b', { kind: 'nass' }), 9000)).map((a) => a.id)).toEqual(['b']);
  });

  it('zeigt höchstens vier und lässt abgelaufene verschwinden', () => {
    let list: readonly HudAlert[] = [];
    for (let i = 0; i < 6; i += 1) list = pushAlert(list, alert(`m${i}`), i);
    expect(visibleAlerts(list)).toHaveLength(ALERT_MAX);
    expect(visibleAlerts(list)[0]!.id).toBe('m2');
    expect(expireAlerts(list, 10)).toBe(list);
    expect(visibleAlerts(expireAlerts(list, 6100))).toEqual([]);
    expect(expireAlerts(list, 60_000)).toEqual([]);
  });
});

describe('Figurenkarten, Karte, Laden, Aufstellung', () => {
  it('gruppiert ab mehr als zwölf Figuren nach Art', () => {
    const units: UnitCardView[] = Array.from({ length: 14 }, (_, i) => ({ id: `u${i}`, name: i % 2 ? 'Bauer' : 'Läufer', icon, dry: i % 2 ? 1 : 0.5 }));
    expect(unitCardGroups(units.slice(0, 12))).toHaveLength(12);
    const groups = unitCardGroups(units);
    expect(groups.map((g) => [g.name, g.count, g.dry])).toEqual([
      ['Läufer', 7, 0.5],
      ['Bauer', 7, 1],
    ]);
    expect(groups[0]!.ids).toContain('u0');
  });

  it('wandelt Raster in Bildpunkte', () => {
    expect(hexRgba('#f00')).toEqual([255, 0, 0, 255]);
    expect(hexRgba('rot', 9)).toEqual([128, 128, 128, 9]);
    const px = gridPixels(Uint8Array.from([0, 1, 3, 2]), 2, [null, [1, 2, 3, 4], [5, 6, 7, 8]]);
    expect([...px]).toEqual([0, 0, 0, 0, 1, 2, 3, 4, 0, 0, 0, 0, 5, 6, 7, 8]);
  });

  it('nennt Sperrgründe und wählt die Aufstellung', () => {
    expect(shopBlock({ afford: false, cost: 200 }, { label: 'Kekse', value: 120 })).toBe('Es fehlen 80 Kekse');
    expect(shopBlock({ afford: true, cost: 1 }, { label: 'Kekse', value: 5 })).toBeNull();
    expect(shopBlock({ afford: true, cost: 1, blocked: 'Alle Plätze belegt' }, { label: 'Kekse', value: 5 })).toBe('Alle Plätze belegt');
    expect([stratForm(1280, 800), stratForm(844, 390), stratForm(390, 844), stratForm(0, 0)]).toEqual(['desktop', 'phone-landscape', 'phone-portrait', 'desktop']);
    expect([formatClock(425), formatClock(-1), formatClock(0.2)]).toEqual(['7:05', '0:00', '0:01']);
  });

  it('hat die Strichsymbole der Strategie-Spiele', () => {
    const names = 'farbe holz plaetze uhr trocken nass pinsel muehle huette werkstatt brunnen burg bauer laeufer bube springer turm dame keks bude schneeball schild herz konfetti wuerfel welle rutsche tarnung sprung rochade mauer karten stern fahne schneemann ping sprechblase sammelpunkt formation held fernrohr schuhe muetze handschuh tee schal laterne schlitten karo blatt'.split(' ');
    for (const name of names) {
      expect(SYMBOL_NAMES, name).toContain(name);
      expect(symbolSvg(name)).not.toContain('<text');
      for (const word of HUD_VIOLENCE_WORDS) expect(name).not.toContain(word);
    }
  });
});
