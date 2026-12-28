import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createClass, joinClass, type ClassState } from '../src/classroom';
import { ALL_FEATURES, FEATURES, NO_FEATURES, classFeatureBlocked, featuresFromEnv } from '../src/features';
import { WORLD_CHUNKS_MAX, encodeWorldChunk } from '../src/worldChunks';
import {
  WORLD_SLOTS_PER_PASS,
  classWorldDenied,
  isWorldSlotAction,
  listWorldSlots,
  loadWorldSlot,
  memoryWorldSlotStorage,
  parseWorldSlotData,
  worldSlotAct,
  type WorldSlotData,
} from '../src/worldSlots';

/* Eigene Welt-Plätze (WA-I2, #1850): Schalter, Hin und zurück, Löschen, nur bekannte Felder, Zugang nur für Mitglieder. */

const T = (n: number) => `token-${String(n).padStart(8, '0')}`;
const runs = (cells: [number, number][]) => encodeWorldChunk(new Map(cells));
const save = (slot: number, over: Record<string, unknown> = {}) => ({
  action: 'worldSave',
  slot,
  world: 'kloetzchenland',
  seed: 'kloetzchenland-1',
  gen: 2,
  chunks: { '0,0,0': runs([[5, 3], [6, 3 | (2 << 8)]]), '-2,1,4': runs([[4095, 0]]) },
  kisten: { '3,9,4': [{ item: 'holz', count: 5 }, null, { item: 'stein', count: 2 }, null] },
  ...over,
});

function freshClass(): ClassState {
  const state = createClass('🍎🍐🍒🍇', 'Klasse 3b', { token: T(1), name: 'Frau L.', avatar: '🦊' }, 1);
  if (typeof state === 'string') throw new Error(state);
  expect('ok' in joinClass(state, { token: T(2), name: 'Kind', avatar: '🐻' }, 2)).toBe(true);
  return state;
}

describe('Welt-Plätze: Schalter', () => {
  it('ist ein eingetragener Schalter und in der Grundeinstellung aus', () => {
    expect(FEATURES['welten-speichern'].issues).toContain(1850);
    expect(featuresFromEnv(undefined).has('welten-speichern')).toBe(false);
    expect(featuresFromEnv('briefkasten-pass').has('welten-speichern')).toBe(false);
  });

  it('sperrt Klassenwelten ohne Schalter, Löschen bleibt möglich', () => {
    const none = (f: string) => NO_FEATURES.has(f as never);
    for (const action of ['worldList', 'worldLoad', 'worldSave']) expect(classFeatureBlocked({ action }, {}, none)).toBe('welten-speichern');
    expect(classFeatureBlocked({ action: 'worldDelete' }, {}, none)).toBeNull();
    const all = (f: string) => ALL_FEATURES.has(f as never);
    for (const action of ['worldList', 'worldLoad', 'worldSave', 'worldDelete']) expect(classFeatureBlocked({ action }, {}, all)).toBeNull();
  });

  it('kennt nur die vier Aktionen', () => {
    expect(isWorldSlotAction('worldSave')).toBe(true);
    expect(isWorldSlotAction('worldDeleteAll')).toBe(false);
    expect(isWorldSlotAction('runBoard')).toBe(false);
  });
});

describe('Welt-Plätze: Speicher', () => {
  it('sichert und lädt eine Welt unverändert (Hin und zurück)', async () => {
    const storage = memoryWorldSlotStorage();
    const saved = await worldSlotAct(storage, save(1), WORLD_SLOTS_PER_PASS, 1000);
    expect(saved.status).toBe(200);
    expect(saved.value.saved).toMatchObject({ slot: 1, world: 'kloetzchenland', gen: 2, at: 1000, chunks: 2 });
    const loaded = await worldSlotAct(storage, { action: 'worldLoad', slot: 1 }, WORLD_SLOTS_PER_PASS, 2000);
    expect(loaded.status).toBe(200);
    const world = loaded.value.world as WorldSlotData & { at: number };
    const sent = save(1);
    expect(world.chunks).toEqual(sent.chunks);
    expect(world.kisten).toEqual({ '3,9,4': [{ item: 'holz', count: 5 }, null, { item: 'stein', count: 2 }] });
    expect(world.seed).toBe('kloetzchenland-1');
    const list = await worldSlotAct(storage, { action: 'worldList' }, WORLD_SLOTS_PER_PASS, 3000);
    expect(list.value).toEqual({ slots: [{ slot: 1, world: 'kloetzchenland', seed: 'kloetzchenland-1', gen: 2, at: 1000, chunks: 2 }], max: 10 });
  });

  it('überschreibt einen Platz ganz (alte Chunks bleiben nicht liegen)', async () => {
    const storage = memoryWorldSlotStorage();
    await worldSlotAct(storage, save(0), 3, 1);
    await worldSlotAct(storage, save(0, { chunks: { '7,0,7': runs([[1, 4]]) }, kisten: undefined }), 3, 2);
    const loaded = await worldSlotAct(storage, { action: 'worldLoad', slot: 0 }, 3, 3);
    expect(Object.keys((loaded.value.world as WorldSlotData).chunks)).toEqual(['7,0,7']);
    expect((loaded.value.world as WorldSlotData).kisten).toBeUndefined();
  });

  it('löscht einen Platz restlos', async () => {
    const storage = memoryWorldSlotStorage();
    await worldSlotAct(storage, save(2), 3, 1);
    await worldSlotAct(storage, save(0), 3, 1);
    const gone = await worldSlotAct(storage, { action: 'worldDelete', slot: 2 }, 3, 2);
    expect(gone.status).toBe(200);
    expect([...storage.map.keys()].some((k) => k.startsWith('welt:2'))).toBe(false);
    expect((await listWorldSlots(storage, 3)).map((m) => m.slot)).toEqual([0]);
    expect((await worldSlotAct(storage, { action: 'worldLoad', slot: 2 }, 3, 3)).status).toBe(404);
  });

  it('kennt nur die erlaubten Plätze', async () => {
    const storage = memoryWorldSlotStorage();
    for (const slot of [-1, 3, 1.5, '0', undefined]) expect((await worldSlotAct(storage, save(0, { slot }), 3, 1)).status).toBe(400);
    expect(storage.map.size).toBe(0);
  });

  it('übernimmt nur bekannte Felder: keine Namen, keine Texte, kein Verlauf', async () => {
    const storage = memoryWorldSlotStorage();
    await worldSlotAct(storage, save(0, { name: 'Lenas Burg', chat: ['hallo'], by: T(2), history: [[1, 2]], tiere: { tamed: {} } }), 3, 1);
    const all = JSON.stringify([...storage.map]);
    for (const text of ['Lenas', 'hallo', T(2), 'history', 'tamed', 'name']) expect(all).not.toContain(text);
  });

  it('lehnt Freitext im Startwert, falsche Blöcke, Kisten und zu große Welten ab', () => {
    expect(parseWorldSlotData(save(0, { seed: 'Hallo Welt!' }))).toHaveProperty('error');
    expect(parseWorldSlotData(save(0, { world: 'gipfelhuepfer' }))).toHaveProperty('error');
    expect(parseWorldSlotData(save(0, { gen: 4 }))).toHaveProperty('error');
    expect(parseWorldSlotData(save(0, { chunks: { '0,0,0': [4097, 1] } }))).toHaveProperty('error');
    expect(parseWorldSlotData(save(0, { chunks: { '0,9,0': [1, 1] } }))).toHaveProperty('error');
    expect(parseWorldSlotData(save(0, { chunks: { '99,0,0': [1, 1] } }))).toHaveProperty('error');
    expect(parseWorldSlotData(save(0, { kisten: { '1,1,1': [{ item: 'Hallo du', count: 1 }] } }))).toHaveProperty('error');
    expect(parseWorldSlotData(save(0, { kisten: { '1,1,1': [{ item: 'holz', count: 100 }] } }))).toHaveProperty('error');
    const many: Record<string, number[]> = {};
    for (let i = 0; i <= WORLD_CHUNKS_MAX; i += 1) many[`${(i % 64) - 32},0,${Math.floor(i / 64)}`] = [1, 1];
    expect(parseWorldSlotData(save(0, { chunks: many }))).toHaveProperty('error');
  });

  it('schreibt große Welten in Stücken zu höchstens 128 Schlüsseln', async () => {
    const storage = memoryWorldSlotStorage();
    const chunks: Record<string, number[]> = {};
    for (let i = 0; i < 300; i += 1) chunks[`${(i % 30) - 15},0,${Math.floor(i / 30)}`] = runs([[i, 2]]);
    const saved = await worldSlotAct(storage, save(0, { chunks }), 3, 1);
    expect(saved.value.saved).toMatchObject({ chunks: 300 });
    const loaded = await worldSlotAct(storage, { action: 'worldLoad', slot: 0 }, 3, 2);
    expect(Object.keys((loaded.value.world as WorldSlotData).chunks)).toHaveLength(300);
    await worldSlotAct(storage, { action: 'worldDelete', slot: 0 }, 3, 3);
    expect(storage.map.size).toBe(0);
  });
});

describe('Welt-Plätze: Klassenwelt', () => {
  it('nur Mitglieder sehen, laden und sichern; löschen darf die Leitung', () => {
    const state = freshClass();
    expect(classWorldDenied(state, T(1), 'worldSave')).toBeNull();
    expect(classWorldDenied(state, T(2), 'worldLoad')).toBeNull();
    expect(classWorldDenied(state, T(2), 'worldSave')).toMatchObject({ status: 403 });
    expect(classWorldDenied(state, T(2), 'worldDelete')).toMatchObject({ status: 403 });
    expect(classWorldDenied(state, T(1), 'worldDelete')).toBeNull();
    expect(classWorldDenied(state, T(9), 'worldList')).toMatchObject({ status: 403 });
    expect(classWorldDenied(state, undefined, 'worldList')).toMatchObject({ status: 403 });
    expect(classWorldDenied(state, 'constructor', 'worldList')).toMatchObject({ status: 403 });
  });

  it('Auflösen der Klasse löscht die Klassenwelten (sie liegen im Speicher der Klasse)', async () => {
    // Der Server legt Klassenwelten im selben Speicher wie die Klasse ab; `dissolve` ruft dort `deleteAll` auf.
    const map = new Map<string, unknown>([['class', { code: 'x' }]]);
    const storage = memoryWorldSlotStorage(map);
    await worldSlotAct(storage, save(0), 3, 1);
    expect([...map.keys()].filter((k) => k.startsWith('welt:')).length).toBeGreaterThan(0);
    map.clear(); // deleteAll
    expect(await listWorldSlots(storage, 3)).toEqual([]);
    // Und der Adapter hält sich daran: Klassenwelten im Speicher der Klasse, Auflösen löscht ihn ganz.
    const server = readFileSync(new URL('../../../apps/server/src/index.ts', import.meta.url), 'utf8');
    const classRoom = server.slice(server.indexOf('export class ClassRoom'), server.indexOf('export class OrgDesk'));
    expect(classRoom).toContain('worldSlotAct(worldSlotStorage(this.ctx.storage), body, WORLD_SLOTS_PER_CLASS');
    expect(classRoom).toMatch(/case 'dissolve':[\s\S]{0,200}this\.ctx\.storage\.deleteAll\(\)/);
    // Ohne Schalter lehnt der Pass-Weg alles außer Löschen ab, bevor er die Welt-Kiste anfasst.
    expect(server).toContain("if (!deleting && !featureOn(env, 'welten-speichern')) return featureOff('welten-speichern', noStore);");
  });
});

describe('Welt-Plätze: Spielmodus (#2230)', () => {
  it('nimmt „ueberleben“ mit, alles andere bleibt friedlich, alte Plätze unverändert', async () => {
    const storage = memoryWorldSlotStorage();
    await worldSlotAct(storage, save(0, { modus: 'ueberleben' }), WORLD_SLOTS_PER_PASS, 1);
    await worldSlotAct(storage, save(1, { modus: 'quatsch' }), WORLD_SLOTS_PER_PASS, 1);
    expect((await loadWorldSlot(storage, 0))?.modus).toBe('ueberleben');
    expect('modus' in (await loadWorldSlot(storage, 1))!).toBe(false);
  });
});
