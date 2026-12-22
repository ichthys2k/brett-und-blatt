import { beforeAll, describe, expect, it } from 'vitest';

import { DEFAULT_SETUP, RoundHost } from '../src/net';
import { ClientStore } from '../src/ui/store';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

describe('Schneegestöber: Zwischenspeicher der Oberfläche', () => {
  const roster = [
    { id: 'a', name: 'Ada' },
    { id: 'b', name: 'Ben' },
  ];

  it('zeigt Zeichen und Sätze ausgeblendeter Mitglieder nicht', () => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, squadSize: 2 }, roster, 'leute');
    for (let i = 0; i < 120; i += 1) host.step();
    host.input('b', {}, { say: 1 });
    host.step();
    const store = new ClientStore();
    store.apply(host.frameFor('a').view, 0);
    expect(store.view!.says).toHaveLength(1);
    store.hidden = (id) => id === 'b';
    store.apply(host.frameFor('a').view, 0);
    expect(store.view!.says).toHaveLength(0);
  });

  it('führt Figuren weich nach und entfernt verschwundene', () => {
    const host = RoundHost.create(DEFAULT_SETUP, roster, 'weich');
    for (let i = 0; i < 120; i += 1) host.step();
    const store = new ClientStore();
    store.apply(host.frameFor('a').view, 0);
    expect(store.actors.has(0)).toBe(true);
    store.step(0.1);
    const view = host.frameFor('a').view;
    store.apply({ ...view, own: [], others: [] }, 0);
    expect(store.actors.size).toBe(0);
  });
});
