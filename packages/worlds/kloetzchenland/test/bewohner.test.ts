import { RESIDENTS } from '../../../brezelbach/src';
import { describe, expect, it } from 'vitest';
import {
  BEWOHNER,
  BEWOHNER_TALK_RADIUS,
  BEWOHNER_WAVE_RADIUS,
  bewohnerEventName,
  bewohnerInReach,
  bewohnerLine,
  bewohnerVerhalten,
  gibAuftrag,
  tausche,
  tauschText,
} from '../src/bewohner';
import { KLOETZCHEN_ITEMS } from '../src/hud';
import { ITEM_NAMES, countOf, createKreislaufState, withBeutel } from '../src/kreislauf';
import { VOXEL_HOUSE_SITES, VOXEL_VILLAGE_PROPS } from '@brett-und-blatt/welt3d/light';

const items = new Set(KLOETZCHEN_ITEMS.map((i) => i.id as string));
const PRESSURE = ['nur noch', 'verlierst', 'verpasst', 'letzte chance', 'beeil', 'verfällt', 'countdown'];

describe('Bewohner im Klötzchenland (3.G, #1846)', () => {
  it('feste Tabelle: eindeutige Kennungen, Namen aus Mutschelland, nur bekannte Funde, feste Texte ohne Drucksprache', () => {
    expect(new Set(BEWOHNER.map((b) => b.id)).size).toBe(BEWOHNER.length);
    const names = new Set(RESIDENTS.map((r) => r.name));
    for (const b of BEWOHNER) {
      expect(names.has(b.name), b.name).toBe(true);
      expect(b.figure.pet.kind).toBe('keins');
      for (const t of b.trades) {
        for (const g of t.give) expect(items.has(g.item)).toBe(true);
        expect(items.has(t.get.item)).toBe(true);
        // Kein Preisfeld, keine Währung, kein Zeitangebot: nur geben und bekommen.
        expect(Object.keys(t).sort()).toEqual(['get', 'give', 'id']);
      }
      expect(items.has(b.task.give.item)).toBe(true);
      for (const text of [...b.lines, b.task.text, b.task.thanks]) for (const w of PRESSURE) expect(text.toLowerCase()).not.toContain(w);
    }
  });

  it('Plätze liegen am Dorf: Bäckerin vor dem Marktstand, nachts in einem Haus', () => {
    const stall = VOXEL_VILLAGE_PROPS.find((p) => p.kind === 'stall')!;
    const gans = BEWOHNER.find((b) => b.id === 'gans')!;
    expect(gans.day[0]).toBeGreaterThanOrEqual(stall.x);
    expect(gans.day[0]).toBeLessThan(stall.x + stall.w);
    for (const b of BEWOHNER) {
      const inHouse = VOXEL_HOUSE_SITES.some(([hx, hz]) => b.night[0] > hx && b.night[0] < hx + 5 && b.night[1] > hz && b.night[1] < hz + 5);
      expect(inHouse, b.id).toBe(true);
    }
  });

  it('Verhalten: stehen, winken in der Nähe, nachts zu Hause (dann nicht ansprechbar)', () => {
    expect(bewohnerVerhalten(false, BEWOHNER_WAVE_RADIUS + 1)).toBe('stehen');
    expect(bewohnerVerhalten(false, 2)).toBe('winken');
    expect(bewohnerVerhalten(true, 2)).toBe('zuhause');
    const b = BEWOHNER[0]!;
    expect(bewohnerInReach(b.day[0] + 1, b.day[1], false)?.id).toBe(b.id);
    expect(bewohnerInReach(b.day[0] + 1, b.day[1], true)).toBeNull();
    expect(bewohnerInReach(b.day[0] + BEWOHNER_TALK_RADIUS + 1, b.day[1], false)).toBeNull();
    expect(bewohnerLine(b, 0)).toBe(b.lines[0]);
    expect(bewohnerLine(b, b.lines.length)).toBe(b.lines[0]);
  });

  it('Tausch ohne Zufall: genau die genannten Funde gegen genau den genannten Fund; ohne genug Funde abgelehnt', () => {
    const b = BEWOHNER.find((x) => x.id === 'gans')!;
    const trade = b.trades[0]!;
    const st = withBeutel(createKreislaufState(), { sand: 5 });
    const r1 = tausche(st, trade, ITEM_NAMES);
    const r2 = tausche(st, trade, ITEM_NAMES);
    expect(r1).toEqual(r2);
    expect(r1.ok && countOf(r1.state.beutel, 'sand')).toBe(1);
    expect(r1.ok && countOf(r1.state.beutel, 'glas')).toBe(2);
    const poor = tausche(withBeutel(createKreislaufState(), { sand: 1 }), trade, ITEM_NAMES);
    expect(poor.ok).toBe(false);
    expect(!poor.ok && poor.reason).toContain('3 Sand');
    expect(tauschText(trade, ITEM_NAMES)).toBe('4 Sand gegen 2 Glas');
  });

  it('Auftrag: abgeben nimmt die Funde, das Ereignis heißt `npc:<id>:<auftrag>`; Ansprechen meldet `npc:<id>`', () => {
    const b = BEWOHNER.find((x) => x.id === 'gans')!;
    expect(bewohnerEventName(b)).toBe('npc:gans');
    expect(bewohnerEventName(b, b.task)).toBe('npc:gans:sand');
    const ok = gibAuftrag(withBeutel(createKreislaufState(), { sand: 7 }), b.task, ITEM_NAMES);
    expect(ok.ok && countOf(ok.state.beutel, 'sand')).toBe(2);
    expect(gibAuftrag(createKreislaufState(), b.task, ITEM_NAMES).ok).toBe(false);
  });
});
