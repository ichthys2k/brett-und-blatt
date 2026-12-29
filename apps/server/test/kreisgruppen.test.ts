import { describe, expect, it } from 'vitest';
import { CIRCLE_MAX_GROUPS, changeCircleGroups, circleAct, type CircleChange } from '../src/kreisgruppen';

const id = (n: number): string => n.toString(16).padStart(32, '0');

function setup(member = true) {
  let saved: unknown;
  const storage = { get: async () => saved, put: async (_: string, value: string[]) => void (saved = value) };
  const asked: [string, unknown, boolean | undefined][] = [];
  const cards = new Map<string, { members: string[]; open: boolean }>();
  const circle = async (change: CircleChange = {}) => (member ? changeCircleGroups(storage, change) : null);
  const group = (which: string) => ({
    card: async () => cards.get(which) ?? null,
    act: async (json: string, vouched?: boolean) => {
      asked.push([which, JSON.parse(json), vouched]);
      return (JSON.parse(json) as { key: string }).key === 'gut' ? { status: 200, body: '{"group":{}}' } : { status: 403, body: '{"error":"denied"}' };
    },
  });
  return { cards, asked, circle, act: (body: Record<string, unknown>) => circleAct(circle, group, body) };
}

describe('Gruppen in Klasse und Lobby', () => {
  it('zeigt Fremden nichts und lässt sie nicht hinein', async () => {
    const t = setup(false);
    for (const action of ['list', 'join', 'show']) expect(await t.act({ action, id: id(1), key: 'gut' })).toMatchObject({ status: 404, miss: true });
    expect(t.asked).toEqual([]);
  });

  it('nimmt nur Gruppen auf, deren Leitung es will, und vergisst aufgelöste', async () => {
    const t = setup();
    expect((await t.act({ action: 'show', id: id(1), key: 'fremd' })).status).toBe(403);
    expect(await t.circle()).toEqual([]);
    await t.act({ action: 'show', id: id(1), key: 'gut' });
    await t.act({ action: 'show', id: id(2), key: 'gut' });
    t.cards.set(id(2), { members: ['Mia'], open: true });
    expect((await t.act({ action: 'list' })).value).toEqual({ groups: [{ id: id(2), members: ['Mia'], open: true }] });
    expect(await t.circle()).toEqual([id(2)]);
  });

  it('bürgt nur für Gruppen aus der eigenen Liste', async () => {
    const t = setup();
    expect((await t.act({ action: 'join', id: id(9), key: 'gut', name: 'Ben' })).status).toBe(404);
    await t.circle({ add: id(9) });
    expect((await t.act({ action: 'join', id: id(9), key: 'gut', name: 'Ben' })).status).toBe(200);
    expect(t.asked).toEqual([[id(9), { action: 'join', key: 'gut', name: 'Ben' }, true]]);
  });

  it('hat eine Obergrenze', async () => {
    const t = setup();
    for (let n = 1; n <= CIRCLE_MAX_GROUPS; n++) expect((await t.act({ action: 'show', id: id(n), key: 'gut' })).status).toBe(200);
    expect((await t.act({ action: 'show', id: id(99), key: 'gut' })).status).toBe(409);
    expect((await t.act({ action: 'show', id: id(1), key: 'gut' })).status).toBe(200);
  });
});
