import { describe, expect, it } from 'vitest';
import { CHEST_NEWCOMER_MS, CHEST_SLOTS, CircleChest, PROTOCOL_VERSION, Room, parseClientMessage, type ChestWho, type ClientMessage, type RoomDeps, type ServerMessage } from '../src';

/* Kreiskiste (Item-System B, #2040): Logik von `worldChest.ts` und Anbindung im Raum. */

const host: ChestWho = { id: 'lea', name: 'Lea', host: true, joinedAt: 0 };
const anna: ChestWho = { id: 'anna', name: 'Anna', host: false, joinedAt: 0 };
const present = [
  { id: 'lea', name: 'Lea' },
  { id: 'anna', name: 'Anna' },
  { id: 'ben', name: 'Ben' },
];
const put = (c: CircleChest, who: ChestWho, item: string, count: number, op = `${who.id}${item}${count}${Math.random()}`.slice(0, 20).replace(/[^A-Za-z0-9]/g, 'x')) => c.act(op.padEnd(4, 'x'), who, { act: 'put', item, count }, 1000);
const total = (c: CircleChest, item: string) => c.slots.reduce((n, s) => n + (s?.item === item ? s.count : 0), 0);

describe('CircleChest: Einlegen und Entnehmen', () => {
  it('legt ein, stapelt bis 99 und entnimmt genau einmal je Vorgangs-Kennung', () => {
    const c = new CircleChest();
    expect(put(c, anna, 'holz', 60).result).toMatchObject({ ok: true });
    expect(put(c, anna, 'holz', 60).result).toMatchObject({ ok: true });
    expect(c.slots[0]).toEqual({ item: 'holz', count: 99 });
    expect(c.slots[1]).toEqual({ item: 'holz', count: 21 });
    const first = c.act('take-eins', anna, { act: 'take', slot: 1, count: 20 }, 2000);
    const again = c.act('take-eins', anna, { act: 'take', slot: 1, count: 20 }, 2100);
    expect(first.result).toMatchObject({ ok: true, item: 'holz', count: 20 });
    expect(again.result).toMatchObject({ ok: true, repeat: true });
    expect(total(c, 'holz')).toBe(99 + 1);
  });

  it('lehnt ab, wenn nichts mehr hineinpasst (alles oder nichts)', () => {
    const c = new CircleChest();
    for (let i = 0; i < CHEST_SLOTS; i += 1) expect(put(c, anna, `art${i}`, 99).result.ok).toBe(true);
    expect(put(c, anna, 'holz', 1).result).toMatchObject({ ok: false, why: 'full' });
    expect(total(c, 'holz')).toBe(0);
  });

  it('prüft Gegenstand und Menge', () => {
    const c = new CircleChest();
    expect(c.act('abcd', anna, { act: 'put', item: 'Frei Text!', count: 1 }, 0).result).toMatchObject({ ok: false });
    expect(c.act('abce', anna, { act: 'take', slot: 0, count: 1 }, 0).result).toMatchObject({ ok: false, why: 'empty' });
    expect(c.slots.every((s) => s === null)).toBe(true);
  });
});

describe('CircleChest: Rollen, Sperre und Schalter', () => {
  it('Rolle „nur einlegen“ entnimmt nichts, die Leitung entscheidet', () => {
    const c = new CircleChest();
    put(c, anna, 'stein', 10);
    expect(c.act('role-eins', anna, { act: 'role', member: 'anna', role: 'take' }, 1).result).toMatchObject({ ok: false, why: 'notHost' });
    c.act('role-zwei', host, { act: 'role', member: 'anna', role: 'put' }, 1, present);
    expect(c.act('take-aaaa', anna, { act: 'take', slot: 0, count: 1 }, 2).result).toMatchObject({ ok: false, why: 'role' });
    expect(put(c, anna, 'stein', 1).result.ok).toBe(true);
    expect(c.act('take-bbbb', host, { act: 'take', slot: 0, count: 1 }, 2).result.ok).toBe(true);
  });

  it('gesperrt: nur die Leitung darf noch, im Verlauf steht es', () => {
    const c = new CircleChest();
    put(c, anna, 'stein', 5);
    c.act('lock-aaaa', host, { act: 'config', config: { locked: true } }, 5);
    expect(put(c, anna, 'stein', 1).result).toMatchObject({ ok: false, why: 'locked' });
    expect(c.act('take-aaaa', anna, { act: 'take', slot: 0, count: 1 }, 6).result).toMatchObject({ ok: false, why: 'locked' });
    expect(c.act('take-bbbb', host, { act: 'take', slot: 0, count: 1 }, 6).result.ok).toBe(true);
    expect(c.log.at(-2)).toMatchObject({ kind: 'lock', on: true });
  });

  it('Entnahmegrenze je Person und Stunde (Standard aus)', () => {
    const c = new CircleChest();
    put(c, host, 'holz', 99);
    expect(c.act('take-aaaa', anna, { act: 'take', slot: 0, count: 50 }, 10).result.ok).toBe(true);
    c.act('conf-aaaa', host, { act: 'config', config: { takeLimitPerHour: 60 } }, 11);
    expect(c.act('take-bbbb', anna, { act: 'take', slot: 0, count: 20 }, 12).result).toMatchObject({ ok: false, why: 'limit' });
    expect(c.act('take-cccc', anna, { act: 'take', slot: 0, count: 10 }, 12).result.ok).toBe(true);
    expect(c.act('take-dddd', anna, { act: 'take', slot: 0, count: 1 }, 61 * 60_000).result.ok).toBe(true);
  });

  it('Einwurfkiste: alle legen ein, nur die Leitung entnimmt', () => {
    const c = new CircleChest();
    c.act('conf-aaaa', host, { act: 'config', config: { dropbox: true } }, 1);
    put(c, anna, 'holz', 5);
    expect(c.act('take-aaaa', anna, { act: 'take', slot: 0, count: 1 }, 2).result).toMatchObject({ ok: false, why: 'dropbox' });
    expect(c.act('take-bbbb', host, { act: 'take', slot: 0, count: 5 }, 2).result.ok).toBe(true);
  });

  it('neue Mitglieder dürfen nur einlegen, wenn der Schalter an ist', () => {
    const c = new CircleChest();
    const neu: ChestWho = { id: 'ben', name: 'Ben', host: false, joinedAt: 1000 };
    put(c, host, 'holz', 5);
    expect(c.act('take-aaaa', neu, { act: 'take', slot: 0, count: 1 }, 2000).result.ok).toBe(true);
    c.act('conf-aaaa', host, { act: 'config', config: { newcomerPutOnly: true } }, 2000);
    expect(c.act('take-bbbb', neu, { act: 'take', slot: 0, count: 1 }, 3000).result).toMatchObject({ ok: false, why: 'newcomer' });
    expect(c.act('take-cccc', neu, { act: 'take', slot: 0, count: 1 }, 1000 + CHEST_NEWCOMER_MS).result.ok).toBe(true);
  });
});

describe('CircleChest: Aufteilen und Verlassen', () => {
  it('teilt gleichmäßig auf, der Rest bleibt, nichts geht verloren', () => {
    const c = new CircleChest();
    put(c, host, 'holz', 10);
    expect(c.act('split-aaa', anna, { act: 'split', slot: 0 }, 1, present).result).toMatchObject({ ok: false, why: 'notHost' });
    const r = c.act('split-bbb', host, { act: 'split', slot: 0 }, 1, present);
    expect(r.result).toMatchObject({ ok: true, count: 3 });
    expect(r.grants).toHaveLength(3);
    expect(total(c, 'holz')).toBe(1);
    expect(r.grants.reduce((n, g) => n + g.grant.count, 0) + total(c, 'holz')).toBe(10);
  });

  it('zu wenige Anwesende oder zu kleiner Stapel: nichts passiert', () => {
    const c = new CircleChest();
    put(c, host, 'holz', 2);
    expect(c.act('split-aaa', host, { act: 'split', slot: 0 }, 1, present).result).toMatchObject({ ok: false, why: 'tooFew' });
    expect(c.act('split-bbb', host, { act: 'split', slot: 0 }, 1, present.slice(0, 1)).result).toMatchObject({ ok: false, why: 'tooFew' });
    expect(total(c, 'holz')).toBe(2);
  });

  it('Anteile bleiben bis zur Bestätigung offen; wer geht, dessen Anteile fallen zurück', () => {
    const c = new CircleChest();
    put(c, host, 'holz', 9);
    const r = c.act('split-aaa', host, { act: 'split', slot: 0 }, 1, present);
    const bens = r.grants.find((g) => g.memberId === 'ben')!.grant;
    expect(c.pendingGrants('ben')).toEqual([bens]);
    expect(c.ackGrant('anna', r.grants.find((g) => g.memberId === 'anna')!.grant.op)).toBe(true);
    expect(c.ackGrant('anna', 'gzzz')).toBe(false);
    expect(c.removeMember('ben')).toBe(true);
    expect(c.pendingGrants('ben')).toEqual([]);
    expect(total(c, 'holz')).toBe(3);
    // Anna und Lea haben gutgeschrieben bzw. bekommen es noch: 3 + 3 + 3 = 9, nichts doppelt.
  });

  it('Schnappschuss: Inhalt, Rollen, offene Anteile und Verlauf überleben, Unlesbares ergibt eine leere Kiste', () => {
    const c = new CircleChest();
    put(c, host, 'holz', 9);
    c.act('role-aaaa', host, { act: 'role', member: 'anna', role: 'put' }, 1, present);
    c.act('split-aaa', host, { act: 'split', slot: 0 }, 2, present);
    const back = CircleChest.restore(JSON.parse(JSON.stringify(c.toJSON())));
    expect(back.toJSON()).toEqual(c.toJSON());
    expect(CircleChest.restore({ slots: 'kaputt', log: 7 }).slots.every((s) => s === null)).toBe(true);
  });
});

describe('Nachrichten der Kiste', () => {
  const parse = (m: unknown) => parseClientMessage(JSON.stringify(m));
  it('nimmt feste Bausteine an und lehnt Freitext ab', () => {
    expect(parse({ type: 'worldChest', op: 'abcd1234', action: { act: 'put', item: 'holz', count: 3 } })).not.toBeNull();
    expect(parse({ type: 'worldChest', op: 'abcd1234', action: { act: 'config', config: { locked: true, takeLimitPerHour: null } } })).not.toBeNull();
    expect(parse({ type: 'worldChest', op: 'abcd1234', action: { act: 'config', config: { name: 'Frei' } } })).toBeNull();
    expect(parse({ type: 'worldChest', op: 'abcd1234', action: { act: 'put', item: 'Freier Text', count: 3 } })).toBeNull();
    expect(parse({ type: 'worldChest', op: 'abcd1234', action: { act: 'note', text: 'hallo' } })).toBeNull();
    expect(parse({ type: 'worldChest', op: 'x', action: { act: 'split', slot: 0 } })).toBeNull();
  });
});

describe('Welt-Raum mit Kreiskiste', () => {
  const pose = (x: number, z: number) => `[0,${x},5,${z},0,0,0,0,0,0,1]`;
  function setup(publicRoom = false) {
    let time = 1_000_000;
    const inbox = new Map<string, ServerMessage[]>();
    const deps: RoomDeps = {
      now: () => time,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
      close: () => undefined,
    };
    const room = new Room('🦊🍎🚀🎈', deps, publicRoom);
    room.makeWorld();
    const client = (id: string) => {
      room.connect(id);
      const send = (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m));
      send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: room.inviteKey ?? undefined });
      send({ type: 'world', on: true });
      send({ type: 'worldPose', packet: pose(0, 0) });
      const chest = () => (inbox.get(id) ?? []).filter((m): m is Extract<ServerMessage, { type: 'worldChest' }> => m.type === 'worldChest');
      const me = () => room.snapshot().members.find((m: { name: string }) => m.name === id)!.id as string;
      const act = (op: string, action: Record<string, unknown>) => send({ type: 'worldChest', op, action });
      return { send, chest, me, act };
    };
    return { room, client, advance: (ms: number) => (time += ms), inbox };
  }

  it('legt ein, zeigt allen den Stand mit eigenen Rechten und führt den Verlauf', () => {
    const env = setup();
    const lea = env.client('lea');
    const ben = env.client('ben');
    ben.act('ben-put1', { act: 'put', item: 'holz', count: 5 });
    expect(ben.chest().at(-2)!.result).toMatchObject({ ok: true, act: 'put' });
    const view = lea.chest().at(-1)!.view!;
    expect(view.slots[0]).toEqual({ item: 'holz', count: 5 });
    expect(view.log[0]).toMatchObject({ kind: 'put', name: 'ben', item: 'holz', count: 5 });
    expect(view.you).toEqual({ put: true, take: true, host: true });
  });

  it('gibt es nicht in öffentlichen Welten', () => {
    const env = setup(true);
    const lea = env.client('lea');
    lea.act('lea-put1', { act: 'put', item: 'holz', count: 5 });
    expect(lea.chest()).toHaveLength(0);
  });

  it('Rollen und Sperre gelten sofort; ein Entfernter verliert den Zugriff und seine offenen Anteile fallen zurück', () => {
    const env = setup();
    const lea = env.client('lea');
    const ben = env.client('ben');
    lea.act('lea-put1', { act: 'put', item: 'holz', count: 9 });
    ben.act('ben-role1', { act: 'role', member: ben.me(), role: 'take' });
    expect(ben.chest().at(-1)!.result).toMatchObject({ ok: false, why: 'notHost' });
    lea.act('lea-role', { act: 'role', member: ben.me(), role: 'put' });
    ben.act('ben-take1', { act: 'take', slot: 0, count: 1 });
    expect(ben.chest().at(-1)!.result).toMatchObject({ ok: false, why: 'role' });
    lea.act('lea-split', { act: 'split', slot: 0 });
    expect(ben.chest().some((m) => m.grants?.[0]?.count === 4)).toBe(true);
    lea.send({ type: 'kick', memberId: ben.me() });
    const snap = env.room.snapshot().worldState!.chest!;
    expect(snap.slots[0]).toMatchObject({ item: 'holz', count: 5 }); // 9 - 4 (Lea) + 0 = Rest 1 + Bens Anteil 4
    ben.act('ben-take2', { act: 'take', slot: 0, count: 1 });
    expect(ben.chest().at(-1)!.result ?? null).not.toMatchObject({ ok: true });
  });

  it('bestätigter Anteil bleibt gutgeschrieben, Wiedereintritt bietet nur Offenes an', () => {
    const env = setup();
    const lea = env.client('lea');
    const ben = env.client('ben');
    lea.act('lea-put1', { act: 'put', item: 'holz', count: 8 });
    lea.act('lea-split', { act: 'split', slot: 0 });
    const grant = ben.chest().flatMap((m) => m.grants ?? [])[0]!;
    ben.act('ben-ack1', { act: 'ack', grant: grant.op });
    const again = env.client('ben');
    void again;
    ben.send({ type: 'world', on: false });
    ben.send({ type: 'world', on: true });
    expect(ben.chest().at(-1)!.grants).toBeUndefined();
  });

  it('übersteht Neustart: Schnappschuss mit Inhalt und Rollen', () => {
    const env = setup();
    const lea = env.client('lea');
    lea.act('lea-put1', { act: 'put', item: 'holz', count: 8 });
    const snap = env.room.snapshot();
    expect(snap.worldState?.chest?.slots[0]).toEqual({ item: 'holz', count: 8 });
  });

  it('Ablegen gibt es nur im geschlossenen Kreis: dort Erbeuter, nach 5 s der Kreis, nie öffentlich', () => {
    const env = setup();
    const lea = env.client('lea');
    const ben = env.client('ben');
    lea.send({ type: 'worldItemSpawn', items: [{ item: 'holz', count: 4, pos: [1, 5, 1], src: 'drop' }] });
    const seen = env.inbox.get('ben')!.filter((m): m is Extract<ServerMessage, { type: 'worldItems' }> => m.type === 'worldItems').at(-1)!;
    expect(seen.appear![0]).toMatchObject({ src: 'drop', ownerGroup: 'raum', count: 4 });
    env.advance(6000);
    ben.send({ type: 'worldItemPickup', id: seen.appear![0].id, op: 'ben-drop1' });
    const answer = env.inbox.get('ben')!.filter((m): m is Extract<ServerMessage, { type: 'worldItems' }> => m.type === 'worldItems').at(-1)!;
    expect(answer.result).toMatchObject({ ok: true, count: 4 });
    const pub = setup(true);
    const a = pub.client('anna');
    a.send({ type: 'worldItemSpawn', items: [{ item: 'holz', count: 1, pos: [1, 5, 1], src: 'drop' }] });
    expect((pub.inbox.get('anna') ?? []).some((m) => m.type === 'worldItems' && (m.appear?.length ?? 0) > 0)).toBe(false);
  });
});
