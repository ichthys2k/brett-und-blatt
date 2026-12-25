import { emptyOfenStand, OFEN_RECIPES, type ClientMessage, type OfenStand } from '@brett-und-blatt/online';
import { hudContractChecks } from '@brett-und-blatt/hud/light';
import { BLOCK_BACKOFEN, BLOCK_BRENNOFEN, BLOCK_WERKBANK, VOXEL_BLOCK_DEFS } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { KLOETZCHEN_HUD } from '../src/hud';
import { parseKisten } from '../src/kisten';
import { createKreislaufState, ITEM_BLOCK, parseKreislauf, serializeKreislauf } from '../src/kreislauf';
import { mergeKloetzchenSnapshot, snapshotFromKloetzchenDoc } from '../src/net';
import { debitOfen, ofenAnzeige, OfenClient, ofenLocal, ofenRecipeDef } from '../src/ofen';
import { createStarterKloetzchenDoc, ofenStandOfDoc, parseKloetzchenDoc, serializeKloetzchenDoc, withOfenInDoc } from '../src/storage';
import { STATION_WERKBANK, STATION_WERKBANK_2, STATION_WERKBANK_3, stationsAround } from '../src/werkzeug';

/* Öfen und Werkbankstufen (#1802): Dokument, Schnappschuss, Beutel, Client und Rezepte. */

const KEY = '1,2,3';
const stand = (): OfenStand => ({ oefen: { [KEY]: [{ id: 'job1', r: 'br-glas', n: 1, ready: 1_000 }] }, werkbaenke: { [KEY]: 2 } });
const doc = () => withOfenInDoc(createStarterKloetzchenDoc(), stand());

describe('Dokument und Schnappschuss', () => {
  it('Speichern, Laden und Zusammenführen behalten Öfen und Stufen', () => {
    expect(ofenStandOfDoc(parseKloetzchenDoc(serializeKloetzchenDoc(doc())))).toEqual(stand());
    const merged = mergeKloetzchenSnapshot(doc(), snapshotFromKloetzchenDoc({ ...createStarterKloetzchenDoc(), rev: 99 }));
    expect(ofenStandOfDoc(merged)).toEqual(stand());
  });

  it('alte Stände bleiben ohne die neuen Felder', () => {
    const plain = serializeKloetzchenDoc(createStarterKloetzchenDoc());
    expect(plain).not.toContain('oefen');
    expect(plain).not.toContain('werkbaenke');
    expect(ofenStandOfDoc(parseKloetzchenDoc(plain))).toEqual(emptyOfenStand());
  });

  it('unbekannte Gegenstände bleiben in Kiste und Beutel liegen', () => {
    expect(parseKisten({ [KEY]: [{ item: 'neuding', count: 2 }, { item: 'holz', count: 1 }] })[KEY]).toHaveLength(2);
    const s = parseKreislauf('{"v":1,"beutel":{"neuding":3}}');
    expect(parseKreislauf(serializeKreislauf(s)).beutel).toEqual({ neuding: 3 });
  });
});

describe('Beutel und Client', () => {
  const beutel = () => ({ ...createKreislaufState(), beutel: { sand: 4 } });

  it('allein: Zutaten gehen nur bei Erfolg, Fertiges kommt einmal zurück', () => {
    expect(debitOfen(beutel(), [{ item: 'sand', count: 5 }])).toBeNull();
    const a = ofenLocal(emptyOfenStand(), beutel(), { act: 'add', pos: KEY, r: 'br-glas', n: 1 }, 'job1', 0);
    if (!a.ok) throw new Error(a.why);
    expect(a.state.beutel.sand).toBe(0);
    expect(ofenAnzeige(a.stand.oefen[KEY]!, 10_000).queue.jobs[0]).toMatchObject({ total: 30, left: 20 });
    const c = ofenLocal(a.stand, a.state, { act: 'collect', pos: KEY }, 'c', 30_000);
    expect(c.ok && c.state.beutel.glas).toBe(4);
    expect(c.ok && c.stand.oefen).toEqual({});
  });

  it('im Raum: Ablehnung und Verlassen geben zurück, jede Gutschrift zählt genau einmal', () => {
    const sent: ClientMessage[] = [];
    const credited: unknown[] = [];
    let now = 0;
    const client = new OfenClient({ send: (m) => sent.push(m), credit: (s) => (credited.push(s), true), now: () => now });
    client.submit({ act: 'add', pos: KEY, r: 'br-glas', n: 1 }, 'op-1');
    now = 2000;
    client.tick();
    expect(sent).toHaveLength(2);
    client.receive({ type: 'worldOfen', result: { op: 'op-1', ok: false, why: 'full' } });
    expect(credited).toEqual([[{ item: 'sand', count: 4 }]]);
    const grant = { type: 'worldOfen' as const, grants: [{ op: 'g-1', stacks: [{ item: 'glas', count: 4 }] }] };
    client.receive(grant);
    client.receive(grant);
    expect(credited).toHaveLength(2);
    expect(sent.filter((m) => m.type === 'worldOfen' && m.action.act === 'ack')).toHaveLength(2);
    client.submit({ act: 'add', pos: KEY, r: 'br-glas', n: 1 }, 'op-2');
    client.dispose();
    expect(credited).toHaveLength(3);
  });
});

describe('Blöcke und Rezepte', () => {
  it('die Öfen sind Blöcke an ihrer Kennung und haben ein Fundstück', () => {
    for (const [id, key] of [[BLOCK_BRENNOFEN, 'brennofen'], [BLOCK_BACKOFEN, 'backofen']] as const) {
      expect(VOXEL_BLOCK_DEFS[id]).toMatchObject({ id, key });
      expect(ITEM_BLOCK[key]).toBe(id);
    }
  });

  it('die Stufe der nächsten Werkbank schaltet nur zusätzliche Stationen frei', () => {
    const world = (x: number, y: number, z: number) => (x === 1 && y === 2 && z === 3 ? BLOCK_WERKBANK : 0);
    expect(stationsAround(world, [1.5, 2, 3.5])).toEqual([STATION_WERKBANK]);
    expect(stationsAround(world, [1.5, 2, 3.5], { [KEY]: 3 })).toEqual([STATION_WERKBANK, STATION_WERKBANK_2, STATION_WERKBANK_3]);
  });

  it('Ofenrezepte schaffen mit den Bastelrezepten keinen Gewinnkreis', () => {
    const spec = { ...KLOETZCHEN_HUD, recipes: [...KLOETZCHEN_HUD.recipes!, ...OFEN_RECIPES.map((r) => ({ ...ofenRecipeDef(r), station: STATION_WERKBANK }))] };
    for (const check of hudContractChecks(spec)) expect(() => check.run(), check.name).not.toThrow();
  });
});
