/** Gemeinsame Spielsachen in der Taverne (#1121): Nachrichten, Prüfung, Vorrang und Abgleich. */
import { describe, expect, it } from 'vitest';
import { MessageBudget, ToySync, decodeToyMessage, encodeToyMessage, remoteWins, type ToyPose } from '../apps/xr/src/toy-sync';
import { TOYS, toyRestCenter, toyStore } from '../apps/xr/src/toys';

const die = TOYS.find((t) => t.id === 'wuerfel-1')!;
const at = (dy = 0.1): ToyPose => {
  const [x, y, z] = toyRestCenter(die);
  return { id: die.id, p: [x, y + dy, z], q: [0, 0, 0, 1], rest: false };
};

/** Zwei Geräte, die sich ihre Nachrichten direkt zustellen (statt über den Datenkanal). */
function pair() {
  const a = new ToySync();
  const b = new ToySync();
  const sent: { from: string; to?: string; text: string }[] = [];
  a.connect('a', (text, to) => sent.push({ from: 'a', to, text }));
  b.connect('b', (text, to) => sent.push({ from: 'b', to, text }));
  const deliver = async () => {
    await Promise.resolve();
    const out: (string | null)[] = [];
    for (const m of sent.splice(0)) out.push((m.from === 'a' ? b : a).receive(m.from, m.text, Date.now()));
    return out;
  };
  return { a, b, sent, deliver };
}

describe('Spielsachen-Abgleich: Nachrichten', () => {
  it('kodiert und liest Lagen und Aufräumen', () => {
    const text = encodeToyMessage({ kind: 'poses', poses: [{ ...at(), rest: true }] });
    const back = decodeToyMessage(text);
    expect(back?.kind).toBe('poses');
    if (back?.kind !== 'poses') return;
    expect(back.poses[0]!.id).toBe('wuerfel-1');
    expect(back.poses[0]!.rest).toBe(true);
    expect(back.poses[0]!.p[1]).toBeCloseTo(at().p[1], 3);
    expect(decodeToyMessage(encodeToyMessage({ kind: 'tidy' }))).toEqual({ kind: 'tidy' });
  });

  it('verwirft Unbrauchbares: fremde Kennungen, wilde Lagen, kaputte Drehungen, doppelte Einträge', () => {
    const one = (entry: unknown) => decodeToyMessage(JSON.stringify({ t: 'z', s: [entry] }));
    const [x, y, z] = toyRestCenter(die);
    expect(one(['gibts-nicht', [x, y, z], [0, 0, 0, 1], 0])).toBeNull();
    expect(one([die.id, [x + 50, y, z], [0, 0, 0, 1], 0])).toBeNull();
    expect(one([die.id, [x, y, z], [0, 0, 0, 0], 0])).toBeNull();
    expect(one([die.id, [x, 'oben', z], [0, 0, 0, 1], 0])).toBeNull();
    expect(one([die.id, [x, y, z], [0, 0, 0, 1], 2])).toBeNull();
    expect(decodeToyMessage(JSON.stringify({ t: 'z', s: [[die.id, [x, y, z], [0, 0, 0, 1], 0], [die.id, [x, y, z], [0, 0, 0, 1], 0]] }))).toBeNull();
    expect(decodeToyMessage('{kaputt')).toBeNull();
    expect(decodeToyMessage('{"t":"x"}')).toBeNull();
    // Drehungen werden auf Länge 1 gebracht.
    const ok = one([die.id, [x, y, z], [0, 0, 0, 1.2], 0]);
    expect(ok?.kind === 'poses' && ok.poses[0]!.q[3]).toBeCloseTo(1);
  });

  it('Vorrang bei gleichzeitigem Wurf: auf beiden Seiten gewinnt dieselbe (kleinere Kennung)', () => {
    expect(remoteWins('b', 'a', true)).toBe(true);
    expect(remoteWins('a', 'b', true)).toBe(false);
    expect(remoteWins('a', 'b', false)).toBe(true);
  });

  it('Ratenbremse lässt je Absender nur begrenzt viele Nachrichten durch', () => {
    const budget = new MessageBudget(10, 5);
    const passed = Array.from({ length: 20 }, () => budget.take('x', 1000)).filter(Boolean).length;
    expect(passed).toBe(5);
    expect(budget.take('y', 1000)).toBe(true);
    expect(budget.take('x', 1500)).toBe(true);
  });
});

describe('Spielsachen-Abgleich: zwei Geräte', () => {
  it('der Werfende sendet, der andere folgt; die letzte Lage gilt für beide', async () => {
    const { a, b, deliver } = pair();
    a.claim(die.id);
    a.report(at(0.1));
    expect(await deliver()).toEqual(['load']);
    expect(b.follow.get(die.id)?.from).toBe('a');
    expect(b.owner.get(die.id)).toBe('a');
    a.report({ ...at(0), q: [0, 0.7071, 0, 0.7071], rest: true });
    await deliver();
    expect(a.isMine(die.id)).toBe(false);
    expect(b.owner.has(die.id)).toBe(false);
    expect(b.follow.get(die.id)?.rest).toBe(true);
    expect(b.rest.get(die.id)?.q[1]).toBeCloseTo(0.7071, 3);
    b.release(die.id);
    expect(b.follow.has(die.id)).toBe(false);
  });

  it('bündelt alle Lagen eines Bildes in einer Nachricht', async () => {
    const { a, sent } = pair();
    for (const toy of TOYS.slice(0, 3)) {
      a.claim(toy.id);
      a.report({ id: toy.id, p: toyRestCenter(toy), q: [0, 0, 0, 1], rest: false });
    }
    await Promise.resolve();
    expect(sent).toHaveLength(1);
  });

  it('meldet nur eigene Spielsachen', async () => {
    const { a, sent } = pair();
    a.report(at());
    await Promise.resolve();
    expect(sent).toHaveLength(0);
  });

  it('werfen beide gleichzeitig, rechnet am Ende nur einer', async () => {
    const { a, b, deliver } = pair();
    a.claim(die.id);
    b.claim(die.id);
    a.report(at(0.1));
    b.report(at(0.2));
    await deliver();
    expect(a.isMine(die.id)).toBe(true);
    expect(a.follow.has(die.id)).toBe(false);
    expect(b.isMine(die.id)).toBe(false);
    expect(b.follow.get(die.id)?.from).toBe('a');
  });

  it('Aufräumen gilt für alle', async () => {
    const { a, b, deliver } = pair();
    a.claim(die.id);
    a.report({ ...at(), rest: true });
    await deliver();
    expect(b.rest.has(die.id)).toBe(true);
    b.tidyLocal();
    expect(await deliver()).toEqual(['tidy']);
    expect(a.rest.size + a.lastOwner.size + b.rest.size).toBe(0);
  });

  it('wer neu dazukommt, erfährt, wo die zuletzt geworfenen Spielsachen liegen', async () => {
    const { a, b, sent, deliver } = pair();
    a.claim(die.id);
    a.report({ ...at(), rest: true });
    await Promise.resolve();
    sent.length = 0;
    a.greet('b');
    expect(sent[0]?.to).toBe('b');
    await deliver();
    expect(b.rest.get(die.id)?.p[1]).toBeCloseTo(at().p[1], 3);
    // Wer nichts selbst geworfen hat, schickt nichts.
    b.greet('a');
    expect(sent).toHaveLength(0);
  });

  it('nach dem Trennen bleibt nichts Fremdes hängen; ein alter Raum trennt keinen neuen', () => {
    const s = new ToySync();
    const first = () => {};
    const second = () => {};
    s.connect('a', first);
    s.receive('b', encodeToyMessage({ kind: 'poses', poses: [at()] }), 0);
    s.disconnect(first);
    expect(s.follow.size).toBe(0);
    expect(s.owner.size).toBe(0);
    s.connect('a', second);
    s.disconnect(first);
    s.claim(die.id);
    expect(s.isMine(die.id)).toBe(true);
  });

  it('Aufräumen am Gerät meldet sich beim Abgleich (Haken in toys.ts)', () => {
    expect(toyStore.afterLocalTidy).toBeTypeOf('function');
  });
});
