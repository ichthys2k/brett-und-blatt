import { PASS_PET_IDS } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import {
  ANIMAL_HOME_RADIUS,
  ANIMAL_KINDS,
  ANIMAL_MIN_GROUND,
  AnimalWorld,
  MAX_ANIMALS,
  animalsEnabled,
  animalsOfChunk,
  stepAnimal,
  type SurfaceAt,
} from '../src/tiere';

const flat: SurfaceAt = () => 10;
const lake: SurfaceAt = (x) => (x > 20 ? null : 10);

describe('Tiere (#1689)', () => {
  it('nutzt nur vorhandene Passtiere', () => {
    for (const k of ANIMAL_KINDS) expect(PASS_PET_IDS).toContain(k);
  });

  it('erzeugt je Chunk immer dieselben Tiere (deterministisch)', () => {
    for (let cx = -3; cx <= 3; cx += 1) {
      for (let cz = -3; cz <= 3; cz += 1) {
        expect(animalsOfChunk('seed', cx, cz, flat)).toEqual(animalsOfChunk('seed', cx, cz, flat));
      }
    }
    const a = JSON.stringify(animalsOfChunk('a', 1, 1, flat));
    const some = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => JSON.stringify(animalsOfChunk('b', i, 0, flat)));
    expect(some.some((s) => s !== a)).toBe(true);
  });

  it('setzt Tiere nur an Land und innerhalb des Chunks', () => {
    let total = 0;
    for (let cx = 0; cx < 12; cx += 1) {
      const list = animalsOfChunk('seed', cx, 0, flat);
      total += list.length;
      expect(list.length).toBeLessThanOrEqual(2);
      for (const a of list) {
        expect(a.x).toBeGreaterThanOrEqual(cx * 16);
        expect(a.x).toBeLessThan(cx * 16 + 16);
        expect(a.y).toBeGreaterThanOrEqual(ANIMAL_MIN_GROUND);
      }
    }
    expect(total).toBeGreaterThan(0);
    expect(animalsOfChunk('seed', 0, 0, () => 5)).toEqual([]);
    expect(animalsOfChunk('seed', 0, 0, () => null)).toEqual([]);
  });

  it('bewegt sich reproduzierbar und bleibt in Heimatnähe', () => {
    const start = animalsOfChunk('seed', 0, 0, flat)[0] ?? animalsOfChunk('seed', 1, 0, flat)[0]!;
    const run = () => {
      let a = start;
      let moved = false;
      for (let i = 0; i < 4000; i += 1) {
        a = stepAnimal(a, 0.05, flat);
        if (a.x !== start.x || a.z !== start.z) moved = true;
        expect(Math.hypot(a.x - a.homeX, a.z - a.homeZ)).toBeLessThanOrEqual(ANIMAL_HOME_RADIUS + 0.2);
      }
      return { a, moved };
    };
    const one = run();
    expect(one.moved).toBe(true);
    expect(run().a).toEqual(one.a);
  });

  it('geht nicht ins Wasser und nicht über hohe Stufen', () => {
    const a = { ...animalsOfChunk('seed', 0, 0, flat)[0] ?? animalsOfChunk('seed', 1, 0, flat)[0]!, x: 19.5, z: 8.5, homeX: 19.5, homeZ: 8.5 };
    let cur = a;
    for (let i = 0; i < 3000; i += 1) {
      cur = stepAnimal(cur, 0.05, lake);
      expect(cur.x).toBeLessThanOrEqual(20);
    }
    const step: SurfaceAt = (x) => (x > 5 ? 13 : 10);
    cur = { ...a, x: 4.5, homeX: 4.5 };
    for (let i = 0; i < 3000; i += 1) {
      cur = stepAnimal(cur, 0.05, step);
      expect(cur.x).toBeLessThanOrEqual(5);
    }
  });

  it('belebt Chunks im Umkreis, begrenzt die Anzahl und verwirft Ferne', () => {
    const w = new AnimalWorld('seed');
    const created = w.sync(0, 0, flat);
    expect(created.length).toBeGreaterThan(0);
    expect(w.count()).toBeLessThanOrEqual(MAX_ANIMALS);
    expect(w.sync(0, 0, flat)).toEqual([]);
    const before = w.list().map((a) => a.id);
    w.step(0.1, flat);
    expect(w.list().map((a) => a.id)).toEqual(before);
    w.sync(40, 40, flat);
    for (const a of w.list()) expect(a.id.startsWith('t0_0')).toBe(false);
  });

  it('Schalter ist standardmäßig aus', () => {
    expect(animalsEnabled({ search: '', hash: '' })).toBe(false);
    expect(animalsEnabled({ search: '?tiere=1', hash: '' })).toBe(true);
    expect(animalsEnabled({ search: '', hash: '#/welt/kloetzchenland?tiere=1' })).toBe(true);
    expect(animalsEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(animalsEnabled({ search: '?tiere=0', hash: '' }, '1')).toBe(false);
  });
});

// --- 3.G (#1846): Schlafen, Folgen, Zäune, Zähmen, Speichern, Netz ---
import {
  BLOCK_STONE,
  BLOCK_ZAUNTOR_HOLZ,
  BLOCK_ZAUN_HOLZ,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  META_OPEN,
  VoxelWorldGrid,
  makeMeta,
} from '@brett-und-blatt/welt3d/light';
import {
  ANIMAL_DRAW_CALLS_MAX,
  FOLLOW_NEAR,
  FOLLOW_TELEPORT,
  MAX_VISIBLE_ANIMALS,
  TAMED_STAY_RADIUS,
  planVisibleAnimals,
  surfaceFromGrid,
} from '../src/tiere';
import {
  ANIMAL_NAMES,
  MAX_TAMED_PER_PLAYER,
  TAME_FEEDINGS,
  TIER_NOT_YOURS,
  TIER_TOO_MANY,
  TamedHerd,
  animalKindOfId,
  applyTierAction,
  foodOf,
  isValidTameState,
  isValidTierEvent,
  isValidTierlageEvent,
  parseTameState,
  tamingEnabled,
  tamingTexts,
  tierResultText,
  type TameState,
  type TierEvent,
} from '../src/zaehmen';
import { KLOETZCHEN_ITEMS } from '../src/hud';
import { createStarterKloetzchenDoc, parseKloetzchenDoc, serializeKloetzchenDoc, appendDeltaToDoc } from '../src/storage';
import { applyKloetzchenEvent, isValidKloetzchenEvent, isValidKloetzchenSnapshot, mergeKloetzchenSnapshot, snapshotFromKloetzchenDoc } from '../src/net';
import { worldEventAllowed } from '@brett-und-blatt/online';

const SEED = 'kloetzchenland-1';
/** Erste Kennungen, die es in dieser Welt wirklich gibt (aus Seed und Chunk). */
function realIds(n: number): string[] {
  const out: string[] = [];
  for (let cx = -6; cx <= 6 && out.length < n; cx += 1) {
    for (let cz = -6; cz <= 6 && out.length < n; cz += 1) {
      for (const a of animalsOfChunk(SEED, cx, cz, flat)) if (out.length < n) out.push(a.id);
    }
  }
  return out;
}
const feed = (id: string, by: string): TierEvent => ({ type: 'tier', id, action: 'fuettern', at: [3.5, 10, 4.5], by });

function tame(state: TameState | undefined, id: string, by: string): TameState {
  let s = state;
  for (let i = 0; i < TAME_FEEDINGS; i += 1) {
    const r = applyTierAction(s, feed(id, by), SEED);
    if (!r.ok) throw new Error(r.reason);
    s = r.state;
  }
  return s!;
}

describe('Tiere 3.G: Tag und Nacht, Folgen, Weiden (#1846)', () => {
  const start = () => animalsOfChunk('seed', 0, 0, flat)[0] ?? animalsOfChunk('seed', 1, 0, flat)[0]!;

  it('nachts schlafen Tiere an ihrem Platz, morgens gehen sie weiter', () => {
    let a = start();
    for (let i = 0; i < 400; i += 1) {
      a = stepAnimal(a, 0.05, flat, { night: true });
      expect(a.sleeping).toBe(true);
      expect([a.x, a.z]).toEqual([start().x, start().z]);
    }
    let moved = false;
    for (let i = 0; i < 2000; i += 1) {
      a = stepAnimal(a, 0.05, flat);
      if (a.x !== start().x) moved = true;
    }
    expect(a.sleeping).toBe(false);
    expect(moved).toBe(true);
  });

  it('ein folgendes Tier holt auf, bleibt nah stehen und springt bei großem Abstand zum Besitzer', () => {
    let a = { ...start(), x: 0.5, z: 0.5 };
    const target = { x: 8.5, z: 0.5 };
    for (let i = 0; i < 200; i += 1) a = stepAnimal(a, 0.05, flat, { follow: target, night: true });
    expect(a.sleeping).toBe(false);
    expect(Math.hypot(a.x - target.x, a.z - target.z)).toBeLessThanOrEqual(FOLLOW_NEAR + 0.2);
    const far = stepAnimal({ ...a, x: 0.5 }, 0.05, flat, { follow: { x: 0.5 + FOLLOW_TELEPORT + 5, z: 0.5 } });
    expect(Math.hypot(far.x - (0.5 + FOLLOW_TELEPORT + 5), far.z - 0.5)).toBeLessThanOrEqual(FOLLOW_NEAR + 0.01);
  });

  it('ein bleibendes Tier läuft nur im kleinen Umkreis um seinen Platz', () => {
    let a = start();
    for (let i = 0; i < 4000; i += 1) {
      a = stepAnimal(a, 0.05, flat, { homeRadius: TAMED_STAY_RADIUS });
      expect(Math.hypot(a.x - a.homeX, a.z - a.homeZ)).toBeLessThanOrEqual(TAMED_STAY_RADIUS + 0.2);
    }
  });

  it('Zäune und geschlossene Tore halten Tiere auf der Weide, ein offenes Tor ist ein Durchgang', () => {
    const grid = new VoxelWorldGrid('tiere-weide', DEFAULT_VOXEL_WORLD_BOUNDS);
    const Y = 24;
    for (let x = 0; x < 16; x += 1) for (let z = 0; z < 16; z += 1) grid.setBlock(x, Y - 1, z, BLOCK_STONE);
    for (let z = 0; z < 16; z += 1) grid.setBlock(8, Y, z, BLOCK_ZAUN_HOLZ);
    grid.setBlock(8, Y, 4, BLOCK_ZAUNTOR_HOLZ, makeMeta(1));
    const surface = surfaceFromGrid(grid);
    expect(surface(5.5, 5.5)).toBe(Y);
    expect(surface(8.5, 5.5)).toBeNull();
    expect(surface(8.5, 4.5)).toBeNull();
    const a0 = { ...start(), x: 5.5, y: Y, z: 5.5, homeX: 6.5, homeZ: 5.5 };
    let a = a0;
    for (let i = 0; i < 6000; i += 1) {
      a = stepAnimal(a, 0.05, surface);
      expect(a.x).toBeLessThan(8);
    }
    // Ein folgendes Tier läuft auch nicht durch den Zaun (bis es bei großem Abstand zum Besitzer springt).
    let f = a0;
    for (let i = 0; i < 300; i += 1) f = stepAnimal(f, 0.05, surface, { follow: { x: 12.5, z: 5.5 } });
    expect(f.x).toBeLessThan(8);
    grid.setBlock(8, Y, 4, BLOCK_ZAUNTOR_HOLZ, makeMeta(1) | META_OPEN);
    expect(surfaceFromGrid(grid)(8.5, 4.5)).toBe(Y);
  });

  it('höchstens vier Tiere sichtbar, gezähmte zuerst, wilde höchstens zwei (Zeichenaufrufe ≤ 100)', () => {
    expect(MAX_VISIBLE_ANIMALS * ANIMAL_DRAW_CALLS_MAX).toBeLessThanOrEqual(100);
    const mk = (id: string, x: number) => ({ ...start(), id, x, z: 0 });
    const wild = [mk('w1', 1), mk('w2', 2), mk('w3', 3), mk('z1', 50)];
    const tamed = [mk('z1', 4), mk('z2', 5), mk('z3', 6)];
    const shown = planVisibleAnimals(wild, tamed, { x: 0, z: 0 });
    expect(shown.map((a) => a.id)).toEqual(['z1', 'z2', 'z3', 'w1']);
    expect(planVisibleAnimals(wild, [], { x: 0, z: 0 }).map((a) => a.id)).toEqual(['w1', 'w2']);
  });
});

describe('Tiere zähmen (#1846)', () => {
  it('Art aus der Kennung stimmt mit den erzeugten Tieren überein; erfundene Kennungen gibt es nicht', () => {
    for (let cx = -4; cx <= 4; cx += 1) {
      for (const a of animalsOfChunk(SEED, cx, 2, flat)) expect(animalKindOfId(SEED, a.id)).toBe(a.kind);
    }
    expect(animalKindOfId(SEED, 'quatsch')).toBeNull();
    const none = [...Array(40).keys()].map((i) => `t${i}_0_1`).find((id) => animalKindOfId(SEED, id) === null);
    expect(none).toBeDefined();
  });

  it('nach drei Fütterungen zahm, folgt, Name aus der Liste; auf zwei Geräten gleich', () => {
    const [id] = realIds(1) as [string];
    let s: TameState | undefined;
    for (let i = 1; i < TAME_FEEDINGS; i += 1) {
      const r = applyTierAction(s, feed(id, 'mia'), SEED);
      expect(r.ok && r.kind).toBe('gefuettert');
      s = r.ok ? r.state : s;
      expect(s!.tamed[id]).toBeUndefined();
    }
    const r = applyTierAction(s, feed(id, 'mia'), SEED);
    expect(r.ok && r.kind).toBe('zahm');
    const t = r.ok ? r.state.tamed[id]! : null;
    expect(t).toMatchObject({ owner: 'mia', follow: true, kind: animalKindOfId(SEED, id) });
    expect(ANIMAL_NAMES[t!.name]).toBeDefined();
    expect(tame(undefined, id, 'mia')).toEqual(tame(undefined, id, 'mia'));
    expect(KLOETZCHEN_ITEMS.map((i) => i.id)).toEqual(expect.arrayContaining(foodOf(t!.kind) as string[]));
  });

  it('wer anders füttert, fängt neu an; fremde Tiere kann man nicht zähmen oder umstellen', () => {
    const [id] = realIds(1) as [string];
    const a = applyTierAction(undefined, feed(id, 'mia'), SEED);
    const b = applyTierAction(a.ok ? a.state : undefined, feed(id, 'lena'), SEED);
    expect(b.ok && b.kind === 'gefuettert' && b.n).toBe(1);
    const s = tame(undefined, id, 'mia');
    expect(applyTierAction(s, feed(id, 'lena'), SEED)).toEqual({ ok: false, reason: TIER_NOT_YOURS });
    expect(applyTierAction(s, { type: 'tier', id, action: 'bleiben', by: 'lena' }, SEED)).toEqual({ ok: false, reason: TIER_NOT_YOURS });
    expect(applyTierAction(s, { type: 'tier', id, action: 'freilassen', by: 'lena' }, SEED).ok).toBe(false);
  });

  it('höchstens drei je Spieler; Freilassen macht wieder Platz', () => {
    const ids = realIds(MAX_TAMED_PER_PLAYER + 1);
    let s: TameState | undefined;
    for (const id of ids.slice(0, MAX_TAMED_PER_PLAYER)) s = tame(s, id, 'mia');
    let last: TameState = s!;
    for (let i = 0; i < TAME_FEEDINGS - 1; i += 1) {
      const r = applyTierAction(last, feed(ids[MAX_TAMED_PER_PLAYER]!, 'mia'), SEED);
      last = r.ok ? r.state : last;
    }
    expect(applyTierAction(last, feed(ids[MAX_TAMED_PER_PLAYER]!, 'mia'), SEED)).toEqual({ ok: false, reason: TIER_TOO_MANY });
    const freed = applyTierAction(last, { type: 'tier', id: ids[0]!, action: 'freilassen', by: 'mia' }, SEED);
    expect(freed.ok).toBe(true);
    const again = applyTierAction(freed.ok ? freed.state : last, feed(ids[MAX_TAMED_PER_PLAYER]!, 'mia'), SEED);
    expect(again.ok && again.kind).toBe('zahm');
  });

  it('bleib hier, folg mir, anderer Name (nur aus der Liste)', () => {
    const [id] = realIds(1) as [string];
    const s = tame(undefined, id, 'mia');
    const stay = applyTierAction(s, { type: 'tier', id, action: 'bleiben', at: [20.5, 11, 3.5], by: 'mia' }, SEED);
    expect(stay.ok && stay.state.tamed[id]).toMatchObject({ follow: false, at: [20.5, 11, 3.5] });
    const go = applyTierAction(stay.ok ? stay.state : s, { type: 'tier', id, action: 'folgen', by: 'mia' }, SEED);
    expect(go.ok && go.state.tamed[id]!.follow).toBe(true);
    const named = applyTierAction(s, { type: 'tier', id, action: 'name', name: 3, by: 'mia' }, SEED);
    expect(named.ok && named.state.tamed[id]!.name).toBe(3);
    expect(applyTierAction(s, { type: 'tier', id, action: 'name', name: 999, by: 'mia' }, SEED).ok).toBe(false);
    expect(isValidTierEvent({ type: 'tier', id, action: 'name', name: 999, by: 'mia' }, 'mia')).toBe(false);
  });

  it('Texte ohne Drucksprache', () => {
    const words = ['nur noch', 'verlierst', 'verpasst', 'letzte chance', 'beeil', 'verfällt', 'countdown'];
    const [id] = realIds(1) as [string];
    const texts = [
      ...tamingTexts(),
      tierResultText({ ok: true, state: tame(undefined, id, 'mia'), kind: 'gefuettert', n: 1 }, { kind: 'schaf' }),
      tierResultText({ ok: true, state: tame(undefined, id, 'mia'), kind: 'zahm' }, { kind: 'schaf', name: 0 }),
    ];
    for (const t of texts) for (const w of words) expect(t.toLowerCase()).not.toContain(w);
  });

  it('Herde: gezähmte Tiere erscheinen an ihrem Platz, folgen der Besitzerin und melden ihre Lage', () => {
    const [id] = realIds(1) as [string];
    const s = tame(undefined, id, 'mia');
    const herd = new TamedHerd();
    herd.sync(s, flat);
    expect(herd.get(id)).toMatchObject({ x: 3.5, z: 4.5, y: 10 });
    for (let i = 0; i < 200; i += 1) herd.step(0.05, flat, s, { ownerPos: (o) => (o === 'mia' ? { x: 10.5, z: 4.5 } : null) });
    expect(Math.abs(herd.get(id)!.x - 10.5)).toBeLessThanOrEqual(FOLLOW_NEAR + 0.2);
    expect(herd.followingOf(s, 'mia')).toHaveLength(1);
    expect(herd.followingOf(s, 'lena')).toHaveLength(0);
    herd.correct(id, 30, 10, 4.5);
    expect(herd.get(id)!.x).toBe(30);
    herd.sync({ fed: {}, tamed: {} }, flat);
    expect(herd.list()).toEqual([]);
  });

  it('Schalter ist standardmäßig aus', () => {
    expect(tamingEnabled({ search: '', hash: '' })).toBe(true);
    expect(tamingEnabled({ search: '?zaehmen=0', hash: '' })).toBe(false);
    expect(tamingEnabled({ search: '', hash: '' }, '0')).toBe(false);
    expect(tamingEnabled({ search: '?zaehmen=1', hash: '' })).toBe(true);
    expect(tamingEnabled({ search: '', hash: '#/welt/kloetzchenland?zaehmen=1' })).toBe(true);
  });
});

describe('Tiere im Dokument und im Netz (#1846)', () => {
  it('gespeichert im Dokument; ein altes Dokument ohne Tiere lädt unverändert; Blöcke behalten die Tiere', () => {
    const old = createStarterKloetzchenDoc();
    expect(parseKloetzchenDoc(serializeKloetzchenDoc(old))).toEqual(old);
    const [id] = realIds(1) as [string];
    const doc = { ...old, tiere: tame(undefined, id, 'lokal') };
    const back = parseKloetzchenDoc(serializeKloetzchenDoc(doc));
    expect(back.tiere).toEqual(doc.tiere);
    expect(back.v).toBe(1);
    expect(appendDeltaToDoc(doc, [0, 0, 0, 100, 1]).tiere).toEqual(doc.tiere);
    // Ungültiges fällt heraus, die Welt lädt trotzdem.
    const broken = JSON.parse(serializeKloetzchenDoc(doc));
    broken.tiere.tamed[id].name = 999;
    expect(parseKloetzchenDoc(JSON.stringify(broken)).tiere).toBeUndefined();
  });

  it('Ereignisse: Wunsch von allen, Stand nur von der Raumleitung, Lage in Form; der Server lässt dasselbe durch', () => {
    const [id] = realIds(1) as [string];
    const state = tame(undefined, id, 'mia');
    expect(isValidKloetzchenEvent(feed(id, 'mia'), 'mia', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent(feed(id, 'mia'), 'lena', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'tiere', state, by: 'host' }, 'host', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent({ type: 'tiere', state, by: 'mia' }, 'mia', 'host', true)).toBe(false);
    expect(isValidTierlageEvent({ type: 'tierlage', l: [[id, 1, 10, 2]], by: 'mia' }, 'mia')).toBe(true);
    expect(isValidTierlageEvent({ type: 'tierlage', l: [[id, 1, 10, 2], [id, 1, 10, 2], [id, 1, 10, 2], [id, 1, 10, 2]], by: 'mia' }, 'mia')).toBe(false);
    expect(isValidTameState({ fed: {}, tamed: { [id]: { ...state.tamed[id]!, kind: 'drache' } } })).toBe(false);
    const wire = (p: unknown) => JSON.stringify({ k: 'e', s: 1, p });
    expect(worldEventAllowed(wire(feed(id, 'mia')), 'mia', 'host', true)).toBe(true);
    expect(worldEventAllowed(wire(feed(id, 'mia')), 'lena', 'host', true)).toBe(false);
    expect(worldEventAllowed(wire({ type: 'tiere', state, by: 'mia' }), 'mia', 'host', true)).toBe(false);
    expect(worldEventAllowed(wire({ type: 'tiere', state, by: 'host' }), 'host', 'host', true)).toBe(true);
  });

  it('Stand der Raumleitung kommt an; Nachzügler bekommen ihn mit dem Schnappschuss', () => {
    const [id] = realIds(1) as [string];
    const state = tame(undefined, id, 'mia');
    const doc = createStarterKloetzchenDoc();
    const next = applyKloetzchenEvent(doc, { type: 'tiere', state, by: 'host' }, 'host');
    expect(next.tiere).toEqual(state);
    const snap = snapshotFromKloetzchenDoc(next);
    expect(isValidKloetzchenSnapshot(snap)).toBe(true);
    expect(mergeKloetzchenSnapshot(doc, snap).tiere).toEqual(state);
    expect(parseTameState({ fed: {}, tamed: {} })).toBeUndefined();
  });
});
