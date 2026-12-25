import { HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { FLAG_WET, FlowCache, type ActorRow } from '@brett-und-blatt/strategie/light';
import { describe, expect, it } from 'vitest';

import { ARENA_SIZE, freshMap } from '../src/arena';
import { arenaGame, type ArenaFrame, type ArenaOwn } from '../src/game';
import { HERO_IDS } from '../src/heroes';
import { ITEMS } from '../src/items';
import { MAP_IDS } from '../src/maps';
import { BUFF_KINDS, kindIndex } from '../src/types';
import { abilityViews, heroLabel, mapPoints, scoreSides, shopItems, teamBoard } from '../src/ui/hudData';
import { ABILITY_ICONS, BUFF_ICONS, ITEM_ICONS } from '../src/ui/icons';
import { ArenaBook, OwnMotion, leadFor, stepIntent } from '../src/ui/predict';
import { lookOf } from '../src/ui/scenery';
import { DEFAULT_SETTINGS, parseSettings, parseTips } from '../src/ui/settings';
import { KIND, canThrowAt, friendNear, nearestTarget } from '../src/ui/targets';
import { ARENA_TIPS, nextTip } from '../src/ui/Tips';

const YOU = 'ich';
const roster = [{ id: YOU, name: 'Mia', team: 1 as const, pick: 'joker' }];
const round = () => arenaGame.create(arenaGame.defaultOptions, roster, 'ui-probe');
const frameOf = (): { frame: ArenaFrame; own: ArenaOwn } => {
  const s = round();
  for (let i = 0; i < 20; i += 1) arenaGame.tick(s, 0.05);
  const frame = arenaGame.frame(s, YOU, 1);
  return { frame, own: frame.own! };
};

describe('Vorhersage der eigenen Figur', () => {
  const map = freshMap();
  const flows = new FlowCache(map, 4);
  const start: [number, number] = [-30, 0];

  it('läuft mit dem Stick im eigenen Tempo und hält ohne Absicht', () => {
    const next = stepIntent(map, flows, ...start, { k: 'stick', dx: 1, dz: 0 }, 4, 0.1)!;
    expect(next[0]).toBeCloseTo(-29.6, 3);
    expect(next[1]).toBeCloseTo(0, 3);
    expect(stepIntent(map, flows, ...start, { k: 'none' }, 4, 0.1)).toBeNull();
    expect(stepIntent(map, flows, ...start, { k: 'move', x: -30.1, z: 0 }, 4, 0.1)).toBeNull();
  });

  it('findet zu einem fernen Ziel und bleibt dabei auf freien Feldern', () => {
    let [x, z] = start;
    for (let i = 0; i < 900; i += 1) {
      const n = stepIntent(map, flows, x, z, { k: 'move', x: 0, z: -14 }, 5, 0.05);
      if (!n) break;
      [x, z] = n;
      expect(map.blocked[Math.floor(z + ARENA_SIZE / 2) * ARENA_SIZE + Math.floor(x + ARENA_SIZE / 2)]).toBe(0);
    }
    expect(Math.hypot(x, z + 14)).toBeLessThan(1.5);
  });

  it('läuft dem Rahmen nie weit voraus und kommt nach dem Halt auf ihm zur Ruhe', () => {
    const { own } = frameOf();
    const m = new OwnMotion();
    m.frame(own, [], 0);
    m.step(-30, 0, 0, 0.016);
    m.setIntent({ k: 'stick', dx: 1, dz: 0 }, 0);
    for (let i = 0; i < 120; i += 1) m.step(-30, 0, 0, 0.016);
    expect(m.x).toBeGreaterThan(-30);
    expect(m.x + 30).toBeLessThan(leadFor(own.speed) + 1);
    m.setIntent({ k: 'none' }, 2000);
    for (let i = 0; i < 120; i += 1) m.step(-30, 0, 0, 0.016);
    expect(m.x).toBeCloseTo(-30, 1);
    expect(m.moving).toBe(false);
  });

  it('springt mit, wenn der Rahmen die Figur weit versetzt (Trocknen am Ofen, Rochade)', () => {
    const { own } = frameOf();
    const motion = new OwnMotion();
    const book = new ArenaBook(motion);
    const row = (x: number, z: number): ActorRow => ({ id: 1, kind: 5, team: 1, x, z, yaw: 0, dry: 1, flags: 0, extra: 1 });
    book.own = 1;
    motion.frame(own, [], 0);
    book.apply([row(-30, 0)], 0);
    book.advance(0.016);
    book.advance(0.016);
    book.apply([row(5, -14)], 100);
    for (let i = 0; i < 4; i += 1) book.advance(0.016);
    expect(book.byId.get(1)!.x).toBeCloseTo(5, 1);
    expect(book.byId.get(1)!.z).toBeCloseTo(-14, 1);
  });
});

describe('Ziele', () => {
  const at = (id: number, kind: number, team: 0 | 1 | 2, x: number, more = {}) => ({ id, kind, team, x, z: 0, dry: 1, flags: 0, ...more });

  it('nimmt keine Freunde, Nassen, Buden und geschützten Fahnen', () => {
    expect(canThrowAt(at(1, kindIndex('roessel'), 1, 1), 1, [0, 0])).toBe(false);
    expect(canThrowAt(at(1, kindIndex('roessel'), 2, 1, { flags: FLAG_WET }), 1, [0, 0])).toBe(false);
    expect(canThrowAt(at(1, KIND.stall, 2, 1), 1, [1, 1])).toBe(false);
    expect(canThrowAt(at(1, KIND.banner, 2, 1), 1, [1, 0])).toBe(false);
    expect(canThrowAt(at(1, KIND.banner, 2, 1), 1, [0, 1])).toBe(true);
  });

  it('zieht Figuren den Helfern vor und lässt Fernes aus', () => {
    const list = [at(1, KIND.helper, 2, 3), at(2, kindIndex('roessel'), 2, 4.5), at(3, KIND.snowman, 2, 4), at(4, kindIndex('ente'), 2, 40)];
    expect(nearestTarget(list, 1, [0, 0], 0, 0, 6)).toBe(2);
    expect(nearestTarget([list[3]!], 1, [0, 0], 0, 0, 6)).toBeNull();
  });

  it('findet die Freundin am Zeiger', () => {
    const list = [at(1, kindIndex('roessel'), 1, 0), at(2, kindIndex('ente'), 1, 0.4), at(3, KIND.helper, 1, 0)];
    expect(friendNear(list, 1, 0.1, 0, 1)).toBe(2);
    expect(friendNear(list, 1, 9, 0, 1)).toBeNull();
  });
});

describe('Einstellungen und Hinweise', () => {
  it('verträgt kaputte Speicherwerte', () => {
    expect(parseSettings('{kaputt')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"follow":false,"aimHelp":"ja"}')).toEqual({ ...DEFAULT_SETTINGS, follow: false });
    expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS);
    expect(parseTips('{"a":1}')).toEqual([]);
    expect(parseTips('["laufen",3]')).toEqual(['laufen']);
  });

  it('zeigt einen Hinweis nach dem anderen, sobald er passt', () => {
    const { own } = frameOf();
    expect(nextTip([], own)?.id).toBe('laufen');
    expect(nextTip(['laufen'], { ...own, home: 0 })?.id).toBe('werfen');
    expect(nextTip(ARENA_TIPS.map((t) => t.id), own)).toBeNull();
  });

  it('spricht freundlich', () => {
    const text = JSON.stringify(ARENA_TIPS).toLowerCase();
    for (const w of HUD_VIOLENCE_WORDS) expect(text).not.toContain(w);
  });
});

describe('Anzeigen aus dem Rahmen', () => {
  it('beschreibt Fähigkeiten, Bude, Teams und Karte vollständig', () => {
    const { frame, own } = frameOf();
    const views = abilityViews(own, 0, true);
    expect(views.map((v) => v.key)).toEqual(['Q', 'W', 'E', 'R']);
    expect(views[0]!.active).toBe(true);
    expect(views[3]!.reason).toBe('Ab Stufe 4');
    const items = shopItems(own);
    expect(items).toHaveLength(ITEMS.length);
    expect(items.filter((i) => i.recommended).length).toBeLessThanOrEqual(1);
    const [left, right] = scoreSides(frame);
    expect(left.share).toBeCloseTo(0.5, 2);
    expect(right.share).toBeCloseTo(0.5, 2);
    const board = teamBoard(frame, roster, YOU, { 1: {}, 2: {} });
    expect(board.map((t) => t.members.length)).toEqual([3, 3]);
    expect(board[0]!.members.filter((m) => m.mine)).toHaveLength(1);
    expect(mapPoints([], frame).every((p) => Number.isFinite(p.x) && Number.isFinite(p.z))).toBe(true);
  });

  it('nennt online die Namen der Menschen, sonst die Figuren', () => {
    const row = [5, HERO_IDS.indexOf('ente'), 2, 1, 1, 100, 0];
    expect(heroLabel(row, [...roster, { id: 'b', name: 'Ben', team: 2, pick: 'ente' }], 1, YOU)).toBe('Ben');
    expect(heroLabel(row, roster, 1, YOU)).toBe('Erna');
    expect(heroLabel(row, roster, 5, YOU)).toBe('Du');
  });
});

describe('Bilder und Landschaft', () => {
  it('hat Symbole für alles und nur Modelle aus dem Verzeichnis', () => {
    for (const id of HERO_IDS) expect(ABILITY_ICONS[id]).toHaveLength(4);
    for (const item of ITEMS) expect(ITEM_ICONS[item.id], item.id).toBeDefined();
    expect(BUFF_ICONS).toHaveLength(BUFF_KINDS.length);
    for (const id of MAP_IDS) {
      const { scenery, terrain } = lookOf(id);
      expect(scenery.length).toBeGreaterThan(100);
      expect([...new Set(scenery.filter((p) => !hasKenneyModel(p)).map((p) => `${p.kit}/${p.model}`))]).toEqual([]);
      expect(terrain).toHaveLength(ARENA_SIZE * ARENA_SIZE);
    }
  });
});
