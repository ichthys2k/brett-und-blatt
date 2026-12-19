import { describe, expect, it } from 'vitest';
import {
  MAX_CRAFT_JOBS,
  WORLD_SENDER,
  applyIntent,
  commandCardSize,
  countOf,
  craftEta,
  createContainer,
  createCraftQueue,
  createSharedClient,
  createSharedState,
  enqueueCraft,
  hostOwnIntent,
  hostReceive,
  hudContractChecks,
  isValidSharedState,
  predictShared,
  preparePeerIntent,
  receiveGive,
  receiveShared,
  resendShared,
  runCraftQueue,
  runSharedQueue,
  stepCraftQueue,
  submitShared,
  validateIntentFromPeer,
  type Container,
  type Containers,
  type CraftQueue,
  type HudIntent,
  type HudSpec,
  type IntentBudget,
  type IntentEnvelope,
  type ItemStack,
  type PeerIntent,
  type SharedSync,
} from '../src/light';

/*
 * H4 (#1807): Rezepte mit Herstellungszeit und Stationen, Warteschlange, Befehlskarte und geteilte Behälter mit
 * `authority: 'host'` (Vorhersage, Rücknahme, Prüfung der Umschläge, Ratenbremse, Gleichstand mit zwei Teilnehmern).
 */

const spec: HudSpec = {
  world: 'werkstatt',
  items: [
    { id: 'holz', name: 'Holz', category: 'stoffe', icon: { kind: 'swatch', color: '#9b6d3f' }, maxStack: 20 },
    { id: 'stein', name: 'Stein', category: 'stoffe', icon: { kind: 'swatch', color: '#8b9097' }, maxStack: 20 },
    { id: 'planken', name: 'Planken', category: 'stoffe', icon: { kind: 'swatch', color: '#c28f58' }, maxStack: 20 },
    { id: 'stuhl', name: 'Stuhl', category: 'moebel', icon: { kind: 'glyph', name: 'mauer' }, maxStack: 5 },
  ],
  categories: [
    { id: 'stoffe', label: 'Stoffe' },
    { id: 'moebel', label: 'Möbel' },
  ],
  containers: [
    { id: 'beutel', label: 'Beutel', form: 'pouch', size: 0, authority: 'local' },
    { id: 'kiste', label: 'Kiste', form: 'grid', size: 4, authority: 'host' },
  ],
  hotbars: [],
  recipes: [
    { id: 'planken', name: 'Planken', needs: [{ item: 'holz', count: 1 }], makes: [{ item: 'planken', count: 2 }] },
    { id: 'stuhl', name: 'Stuhl', needs: [{ item: 'planken', count: 3 }], makes: [{ item: 'stuhl', count: 1 }], seconds: 2, station: 'werkbank' },
  ],
  stations: [{ id: 'werkbank', label: 'Werkbank' }],
  actions: [
    { id: 'use', label: 'Benutzen', verb: 'Benutzen', icon: { kind: 'glyph', name: 'hand' }, group: 'use', worldInput: 'primary' },
    { id: 'bag', label: 'Beutel', verb: 'Beutel', icon: { kind: 'glyph', name: 'rucksack' }, group: 'inventory' },
    { id: 'saegen', label: 'Sägen', verb: 'Sägen', icon: { kind: 'glyph', name: 'werkzeug' }, group: 'command' },
  ],
  commandCards: [{ id: 'werk', label: 'Werkstatt', pages: [{ id: 'alles', label: 'Alles', commands: ['saegen'] }] }],
  bindings: [],
  modes: [{ id: 'laufen', label: 'Laufen', touchActions: ['use'], pointer: 'free', crosshair: 'none', dpad: 'move', commandCard: 'werk' }],
  widgets: ['bagButton', 'touchActions', 'menuButton', 'commandCard'],
  menu: { sections: ['back', 'layout'] },
  transfer: [
    { from: 'beutel', to: ['kiste'] },
    { from: 'kiste', to: ['beutel'] },
  ],
  allowDrop: false,
};
const defs = spec.items;

function fresh(): Record<string, Container> {
  const out: Record<string, Container> = {};
  for (const d of spec.containers) out[d.id] = createContainer(d, d.authority === 'host' ? { kind: 'world' } : { kind: 'player', id: 'p0' });
  return out;
}

const env = (intent: HudIntent, seq = 1, by = 'p0'): IntentEnvelope => ({ seq, by, base: {}, intent });

function give(c: Containers, stacks: ItemStack[], to = 'beutel'): Containers {
  const r = applyIntent(c, defs, spec, env({ type: 'grant', to: [to], stacks, reason: 'probe' }, 1, WORLD_SENDER));
  if (!r.ok) throw new Error(r.reason);
  return r.containers;
}

describe('Warteschlange (stepCraftQueue, cancelCraft)', () => {
  const stuhl = spec.recipes![1]!;

  it('Rezept mit Zeit braucht Station und Warteschlange; Zutaten gehen sofort, Ergebnis später', () => {
    const c = give(fresh(), [{ item: 'planken', count: 6 }]);
    const craft = env({ type: 'craft', recipe: 'stuhl', times: 2, from: ['beutel'], to: 'beutel' });
    expect(applyIntent(c, defs, spec, craft, { stations: ['werkbank'] })).toEqual({ ok: false, reason: 'forbidden' });
    expect(applyIntent(c, defs, spec, craft, { queue: createCraftQueue() })).toEqual({ ok: false, reason: 'forbidden' });
    const r = applyIntent(c, defs, spec, craft, { queue: createCraftQueue(), stations: ['werkbank'] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(countOf(r.containers, 'planken')).toBe(0);
    expect(countOf(r.containers, 'stuhl')).toBe(0);
    expect(r.queue?.jobs).toEqual([{ id: 1, recipe: 'stuhl', times: 2, from: ['beutel'], to: 'beutel', total: 4, left: 4, by: 'p0' }]);
    expect(r.events.at(-1)).toEqual({ kind: 'queued', recipe: 'stuhl', times: 2, job: 1 });
    const half = runCraftQueue(r.containers, defs, spec, r.queue!, 3);
    expect(countOf(half.containers, 'stuhl')).toBe(0);
    expect(half.queue.jobs[0]!.left).toBe(1);
    const done = runCraftQueue(half.containers, defs, spec, half.queue, 1);
    expect(countOf(done.containers, 'stuhl')).toBe(2);
    expect(done.queue.jobs).toEqual([]);
    expect(done.events.at(-1)).toEqual({ kind: 'crafted', recipe: 'stuhl', times: 2 });
  });

  it('läuft der Reihe nach; übrige Zeit geht an den nächsten Auftrag', () => {
    let q: CraftQueue = createCraftQueue();
    q = enqueueCraft(q, stuhl, 1, ['beutel'], 'beutel')!.queue;
    q = enqueueCraft(q, stuhl, 1, ['beutel'], 'beutel')!.queue;
    expect(craftEta(q, 2)).toBe(4);
    const s = stepCraftQueue(q, 3, spec.recipes);
    expect(s.done.map((d) => d.job.id)).toEqual([1]);
    expect(s.done[0]!.grant).toEqual({ type: 'grant', to: ['beutel'], stacks: [{ item: 'stuhl', count: 1 }], reason: 'craft:1' });
    expect(s.queue.jobs.map((j) => [j.id, j.left])).toEqual([[2, 1]]);
    expect(stepCraftQueue(s.queue, 0, spec.recipes).queue).toBe(s.queue);
    let full = createCraftQueue();
    for (let i = 0; i < MAX_CRAFT_JOBS; i += 1) full = enqueueCraft(full, stuhl, 1, ['beutel'], 'beutel')!.queue;
    expect(enqueueCraft(full, stuhl, 1, ['beutel'], 'beutel')).toBeNull();
  });

  it('cancelCraft gibt genau die Zutaten zurück; fremde Aufträge darf niemand abbrechen', () => {
    const c = give(fresh(), [{ item: 'planken', count: 3 }]);
    const r = applyIntent(c, defs, spec, env({ type: 'craft', recipe: 'stuhl', times: 1, from: ['beutel'], to: 'beutel' }), { queue: createCraftQueue(), stations: ['werkbank'] });
    if (!r.ok) throw new Error(r.reason);
    expect(applyIntent(r.containers, defs, spec, env({ type: 'cancelCraft', job: 1 }, 2, 'p1'), { queue: r.queue! })).toEqual({ ok: false, reason: 'forbidden' });
    expect(applyIntent(r.containers, defs, spec, env({ type: 'cancelCraft', job: 9 }, 2), { queue: r.queue! })).toEqual({ ok: false, reason: 'unknown' });
    const back = applyIntent(r.containers, defs, spec, env({ type: 'cancelCraft', job: 1 }, 2), { queue: r.queue! });
    expect(back.ok && countOf(back.containers, 'planken')).toBe(3);
    expect(back.ok && back.queue?.jobs).toEqual([]);
    expect(back.ok && back.events.at(-1)).toEqual({ kind: 'cancelled', recipe: 'stuhl', job: 1 });
  });

  it('volles Ziel: der fertige Auftrag wartet, nichts geht verloren', () => {
    const c = give(fresh(), [{ item: 'planken', count: 3 }], 'kiste');
    const r = applyIntent(c, defs, spec, env({ type: 'craft', recipe: 'stuhl', times: 1, from: ['kiste'], to: 'kiste' }), { queue: createCraftQueue(), stations: ['werkbank'] });
    if (!r.ok) throw new Error(r.reason);
    // Kiste mit vier Plätzen voller Steine: der Stuhl passt nicht.
    const full = give(r.containers, [{ item: 'stein', count: 80 }], 'kiste');
    const wait = runCraftQueue(full, defs, spec, r.queue!, 5);
    expect(countOf(wait.containers, 'stuhl')).toBe(0);
    expect(wait.queue.jobs.map((j) => [j.id, j.left])).toEqual([[1, 0]]);
    expect(wait.events).toEqual([{ kind: 'refused', reason: 'full' }]);
    const room = applyIntent(wait.containers, defs, spec, env({ type: 'consume', from: ['kiste'], item: 'stein', count: 20, reason: 'probe' }, 1, WORLD_SENDER));
    if (!room.ok) throw new Error(room.reason);
    const later = runCraftQueue(room.containers, defs, spec, wait.queue, 0.1);
    expect(countOf(later.containers, 'stuhl')).toBe(1);
  });
});

describe('Vertragsprüfung mit Stationen, Zeiten und Befehlskarte', () => {
  for (const check of hudContractChecks(spec, { world: 'werkstatt', steps: 600 })) it(check.name, check.run);

  const problems = (s: HudSpec) =>
    hudContractChecks(s)
      .map((c) => {
        try {
          c.run();
          return null;
        } catch (e) {
          return (e as Error).message;
        }
      })
      .filter(Boolean)
      .join(' | ');

  it('Punkt 3: Rezeptkreis, unbekannte Station und zu lange Zeit werden gemeldet', () => {
    expect(problems({ ...spec, recipes: [...spec.recipes!, { id: 'zurueck', name: 'Zurück', needs: [{ item: 'planken', count: 1 }], makes: [{ item: 'holz', count: 1 }] }] })).toMatch(/Rezeptkreis/);
    // Ein Kreis, der nichts vermehrt (2 Planken → 1 Holz → 2 Planken), ist erlaubt.
    expect(problems({ ...spec, recipes: [...spec.recipes!, { id: 'leimen', name: 'Leimen', needs: [{ item: 'planken', count: 2 }], makes: [{ item: 'holz', count: 1 }] }] })).not.toMatch(/Rezeptkreis/);
    expect(problems({ ...spec, stations: [] })).toMatch(/Station „werkbank“ fehlt/);
    expect(problems({ ...spec, recipes: [{ ...spec.recipes![1]!, seconds: 600 }] })).toMatch(/Zeit 600 s/);
  });

  it('Punkt 4: Befehlskarte mit höchstens neun bekannten Befehlen je Seite', () => {
    const many = Array.from({ length: 10 }, () => 'saegen');
    expect(problems({ ...spec, commandCards: [{ id: 'werk', label: 'Werkstatt', pages: [{ id: 'a', label: 'A', commands: many }] }] })).toMatch(/10 Befehle/);
    expect(problems({ ...spec, commandCards: [{ id: 'werk', label: 'Werkstatt', pages: [{ id: 'a', label: 'A', commands: ['fliegen'] }] }] })).toMatch(/unbekannte Aktion fliegen/);
    expect(problems({ ...spec, modes: [{ ...spec.modes[0]!, commandCard: 'fehlt' }] })).toMatch(/unbekannte Befehlskarte/);
  });

  it('Maße der Befehlskarte: 3 Spalten, Zeilen nach Befehlen, Kopfzeile ab zwei Seiten', () => {
    expect(commandCardSize(56, 9, 1)).toEqual({ width: 3 * 56 + 12, height: 3 * 56 + 12, rows: 3 });
    expect(commandCardSize(48, 4, 5)).toEqual({ width: 3 * 48 + 12, height: 2 * 48 + 6 + 44 + 6, rows: 2 });
  });
});

describe('Geteilte Behälter (authority: host)', () => {
  const hostOnly = (): Containers => ({ kiste: fresh().kiste! });

  it('validateIntentFromPeer lehnt consume, grant, fremde Absender und Mitgebrachtes ohne eigenen Behälter ab', () => {
    const ok: PeerIntent = { env: env({ type: 'move', from: { container: 'beutel', index: 0 }, to: { container: 'kiste', index: 0 } }, 1, 'g1'), carry: [{ item: 'holz', count: 2 }] };
    expect(validateIntentFromPeer(spec, ok, 'g1')).toEqual({ ok: true });
    expect(validateIntentFromPeer(spec, ok, 'g2')).toEqual({ ok: false, reason: 'forbidden' });
    expect(validateIntentFromPeer(spec, { env: env({ type: 'grant', to: ['kiste'], stacks: [{ item: 'holz', count: 99 }], reason: 'x' }, 1, 'g1') }, 'g1')).toEqual({ ok: false, reason: 'forbidden' });
    expect(validateIntentFromPeer(spec, { env: env({ type: 'consume', from: ['kiste'], item: 'holz', count: 1, reason: 'x' }, 1, 'g1') }, 'g1')).toEqual({ ok: false, reason: 'forbidden' });
    // Nur eigene Behälter: geht die Raumleitung nichts an.
    expect(validateIntentFromPeer(spec, { env: env({ type: 'sort', container: 'beutel' }, 1, 'g1') }, 'g1')).toEqual({ ok: false, reason: 'forbidden' });
    expect(validateIntentFromPeer(spec, { env: env({ type: 'sort', container: 'kiste' }, 1, 'g1'), carry: [{ item: 'holz', count: 1 }] }, 'g1')).toEqual({ ok: false, reason: 'forbidden' });
    expect(validateIntentFromPeer(spec, { env: env({ type: 'sort', container: 'kiste' }, 1, 'g1'), carry: [{ item: 'gold', count: 1 }] }, 'g1')).toEqual({ ok: false, reason: 'unknown' });
    expect(validateIntentFromPeer(spec, { env: { ...env({ type: 'sort', container: 'kiste' }, 0, 'g1') } }, 'g1')).toEqual({ ok: false, reason: 'unknown' });
    expect(validateIntentFromPeer(spec, 'kaputt', 'g1')).toEqual({ ok: false, reason: 'unknown' });
  });

  it('Hineinlegen und Herausnehmen: Vorhersage sofort, Bescheid gibt zurück, was in der Hand liegt', () => {
    let host = createSharedState(hostOnly());
    let client = createSharedClient(host);
    let local: Containers = give({ beutel: fresh().beutel! }, [{ item: 'holz', count: 30 }]);
    // Hineinlegen: 30 Holz, die Kiste nimmt alles (zwei Plätze à 20 und 10).
    const put = preparePeerIntent({ type: 'quick', from: { container: 'beutel', index: 0 } }, local, defs, spec);
    if (!('intent' in put)) throw new Error('vorbereiten');
    expect(put.carry).toEqual([{ item: 'holz', count: 30 }]);
    expect(countOf(put.local, 'holz')).toBe(0);
    const sent = submitShared(client, defs, spec, 'g1', put.intent, put.carry, 0);
    if (!('msg' in sent)) throw new Error(sent.reason);
    client = sent.client;
    local = put.local;
    expect(countOf(predictShared(client, defs, spec).containers, 'holz')).toBe(30);
    expect(countOf(client.confirmed.containers, 'holz')).toBe(0);
    const r = hostReceive(host, defs, spec, 'g1', sent.msg);
    host = r.state;
    const got = receiveShared(client, r.sync!, 'g1');
    client = got.client;
    expect(got.acks).toEqual([{ by: 'g1', seq: 1, ok: true, give: [] }]);
    expect(client.pending).toEqual([]);
    // Herausnehmen: 5 Holz aus Platz 0 in den eigenen Beutel.
    const take = preparePeerIntent({ type: 'move', from: { container: 'kiste', index: 0 }, to: { container: 'beutel', index: 3 }, count: 5 }, local, defs, spec);
    if (!('intent' in take)) throw new Error('vorbereiten');
    const sent2 = submitShared(client, defs, spec, 'g1', take.intent, take.carry, 10);
    if (!('msg' in sent2)) throw new Error(sent2.reason);
    const r2 = hostReceive(host, defs, spec, 'g1', sent2.msg);
    host = r2.state;
    const got2 = receiveShared(sent2.client, r2.sync!, 'g1');
    expect(got2.acks[0]!.give).toEqual([{ item: 'holz', count: 5 }]);
    local = receiveGive(local, defs, ['beutel'], got2.acks[0]!.give).local;
    expect(countOf(local, 'holz')).toBe(5);
    expect(countOf(host.containers, 'holz')).toBe(25);
  });

  it('Ablehnung nimmt die Vorhersage zurück und gibt das Mitgebrachte zurück', () => {
    // Die Kiste ist voller Steine; der Gast kennt den neuen Stand noch nicht.
    let host = createSharedState(hostOnly());
    const client = createSharedClient(host);
    host = hostOwnIntent(host, defs, spec, 'h', { type: 'quick', from: { container: 'beutel', index: 0 } }, [{ item: 'stein', count: 80 }]).state;
    expect(countOf(host.containers, 'stein')).toBe(80);
    const put = preparePeerIntent({ type: 'quick', from: { container: 'beutel', index: 0 } }, give({ beutel: fresh().beutel! }, [{ item: 'holz', count: 3 }]), defs, spec);
    if (!('intent' in put)) throw new Error('vorbereiten');
    const sent = submitShared(client, defs, spec, 'g1', put.intent, put.carry, 0);
    if (!('msg' in sent)) throw new Error(sent.reason);
    expect(countOf(predictShared(sent.client, defs, spec).containers, 'holz')).toBe(3);
    const r = hostReceive(host, defs, spec, 'g1', sent.msg);
    const got = receiveShared(sent.client, r.sync!, 'g1');
    expect(got.acks[0]).toMatchObject({ ok: false, give: [{ item: 'holz', count: 3 }] });
    expect(countOf(predictShared(got.client, defs, spec).containers, 'holz')).toBe(0);
    expect(countOf(predictShared(got.client, defs, spec).containers, 'stein')).toBe(80);
  });

  it('Wiederholung wirkt nicht doppelt und bekommt denselben Bescheid; Ratenbremse lehnt mit busy ab', () => {
    let host = createSharedState(hostOnly());
    const msg: PeerIntent = { env: env({ type: 'quick', from: { container: 'beutel', index: 0 } }, 1, 'g1'), carry: [{ item: 'holz', count: 4 }] };
    const first = hostReceive(host, defs, spec, 'g1', msg);
    host = first.state;
    const again = hostReceive(host, defs, spec, 'g1', msg);
    expect(again.state).toBe(host);
    expect(again.sync?.ack).toEqual(first.sync?.ack);
    expect(countOf(host.containers, 'holz')).toBe(4);
    // Budget mit einem Platz: der zweite neue Umschlag ist zu schnell und gilt als nicht gesehen.
    let tokens = 1;
    const budget: IntentBudget = { take: () => tokens-- > 0 };
    const m2: PeerIntent = { env: env({ type: 'quick', from: { container: 'beutel', index: 0 } }, 2, 'g1'), carry: [{ item: 'holz', count: 1 }] };
    const m3: PeerIntent = { env: env({ type: 'quick', from: { container: 'beutel', index: 0 } }, 3, 'g1'), carry: [{ item: 'holz', count: 1 }] };
    host = hostReceive(host, defs, spec, 'g1', m2, { budget }).state;
    const busy = hostReceive(host, defs, spec, 'g1', m3, { budget });
    expect(busy.sync?.ack).toMatchObject({ ok: false, reason: 'busy' });
    expect(busy.state.seen.g1).toBe(2);
    // Der Gast behält den Umschlag und schickt ihn später erneut.
    let client = createSharedClient(host);
    client = { ...client, seq: 2, pending: [{ msg: m3, sentAt: 100 }] };
    const after = receiveShared(client, busy.sync!, 'g1');
    expect(after.acks).toEqual([]);
    expect(after.client.pending).toHaveLength(1);
    expect(resendShared(after.client, 2000).msgs).toEqual([m3]);
  });

  it('Nachzügler: der Stand im Snapshot ist gültig und ergibt dieselbe Sicht', () => {
    let host = createSharedState(hostOnly());
    host = hostOwnIntent(host, defs, spec, 'h', { type: 'quick', from: { container: 'beutel', index: 0 } }, [{ item: 'planken', count: 7 }]).state;
    const snapshot = JSON.parse(JSON.stringify(host)) as unknown;
    expect(isValidSharedState(spec, snapshot)).toBe(true);
    expect(isValidSharedState(spec, { ...(snapshot as object), containers: { beutel: fresh().beutel } })).toBe(false);
    const late = createSharedClient(snapshot as typeof host);
    expect(predictShared(late, defs, spec).containers).toEqual(host.containers);
  });

  it('Werkbank der Raumleitung: Auftrag in die geteilte Warteschlange, Ergebnis über runSharedQueue', () => {
    let host = createSharedState(hostOnly(), createCraftQueue());
    host = hostOwnIntent(host, defs, spec, 'h', { type: 'quick', from: { container: 'beutel', index: 0 } }, [{ item: 'planken', count: 3 }]).state;
    const msg: PeerIntent = { env: env({ type: 'craft', recipe: 'stuhl', times: 1, from: ['kiste'], to: 'kiste' }, 1, 'g1') };
    // Ohne Werkbank in Reichweite der Raumleitung: abgelehnt.
    expect(hostReceive(host, defs, spec, 'g1', msg).sync?.ack).toMatchObject({ ok: false, reason: 'forbidden' });
    const r = hostReceive(host, defs, spec, 'g1', msg, { stations: ['werkbank'] });
    expect(r.state.queue?.jobs).toHaveLength(1);
    const run = runSharedQueue(r.state, defs, spec, 2);
    expect(run.changed).toBe(true);
    expect(countOf(run.state.containers, 'stuhl')).toBe(1);
    // Ein Gast darf nicht aus seinem eigenen Beutel an der geteilten Werkbank arbeiten.
    expect(validateIntentFromPeer(spec, { env: env({ type: 'craft', recipe: 'stuhl', times: 1, from: ['beutel'], to: 'kiste' }, 2, 'g1') }, 'g1')).toEqual({ ok: false, reason: 'forbidden' });
  });

  it('Gleichstand: zwei Gäste, verzögerte und doppelte Zustellung, am Ende alle gleich und nichts verloren', () => {
    // Läuft auch in Punkt 9 von hudContractChecks; hier mit eigener Zufallsfolge und mehr Schritten.
    const check = hudContractChecks(spec, { seed: 'gleichstand-2', steps: 900 }).find((c) => c.name.startsWith('HUD 9'))!;
    expect(() => check.run()).not.toThrow();
  });

  it('Abgleich ohne eigenen Umschlag ändert nur den bestätigten Stand', () => {
    const host = createSharedState(hostOnly());
    const client = createSharedClient(host);
    const other = hostOwnIntent(host, defs, spec, 'g2', { type: 'quick', from: { container: 'beutel', index: 0 } }, [{ item: 'stein', count: 2 }]);
    const sync: SharedSync = { state: other.state, ack: other.ack };
    const r = receiveShared(client, sync, 'g1');
    expect(r.acks).toEqual([]);
    expect(countOf(r.client.confirmed.containers, 'stein')).toBe(2);
  });
});
