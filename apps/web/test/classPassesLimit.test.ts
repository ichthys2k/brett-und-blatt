import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHILD_PASSES_MAX, childPassRoomProblem, mergeChildPasses, sanitizeChildPasses, type ChildPass } from '../src/lib/classPassesCore';

const child = (n: number, over: Partial<ChildPass> = {}): ChildPass => ({
  classCode: 'K',
  name: `Kind ${n}`,
  avatar: '🦊',
  playerCode: `code-${n}`,
  syncCode: 'ABCDEFGH23456789',
  passKey: 'k'.repeat(43),
  token: `token-${n}`.padEnd(32, 't'),
  pin: '123456',
  at: 1,
  ...over,
});
const many = (count: number, from = 0) => Array.from({ length: count }, (_, i) => child(from + i));

describe('Obergrenze der Klassenausweise', () => {
  it('das Zusammenführen lässt keinen Ausweis fallen, auch nicht über der Anlege-Grenze', () => {
    const merged = mergeChildPasses(many(CHILD_PASSES_MAX), [child(999)]);
    expect(merged).toHaveLength(CHILD_PASSES_MAX + 1);
    expect(merged.some((c) => c.playerCode === 'code-999')).toBe(true);
    // Zwei volle Listen verschiedener Geräte: alle bleiben, und das erneute Lesen kürzt nicht.
    const both = mergeChildPasses(many(CHILD_PASSES_MAX), many(CHILD_PASSES_MAX, 500));
    expect(both).toHaveLength(2 * CHILD_PASSES_MAX);
    expect(sanitizeChildPasses(JSON.parse(JSON.stringify(both)))).toHaveLength(2 * CHILD_PASSES_MAX);
  });

  it('sagt vor dem Anlegen, wenn der Platz nicht reicht', () => {
    expect(childPassRoomProblem(0, CHILD_PASSES_MAX)).toBeNull();
    expect(childPassRoomProblem(CHILD_PASSES_MAX - 3, 3)).toBeNull();
    expect(childPassRoomProblem(CHILD_PASSES_MAX - 3, 4)).toMatch(/noch Platz für 3 weitere.*kein Ausweis angelegt/);
    expect(childPassRoomProblem(CHILD_PASSES_MAX, 1)).toMatch(/kein Platz mehr frei/);
  });
});

describe('Anlegen an der Obergrenze', () => {
  const data = new Map<string, string>();
  const fetchSpy = vi.fn(async () => new Response('{}', { status: 500 }));

  beforeEach(() => {
    data.clear();
    fetchSpy.mockClear();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), key: () => null, length: 0 }, addEventListener: () => undefined, removeEventListener: () => undefined });
    vi.stubGlobal('fetch', fetchSpy);
  });

  it('legt kein Kind am Server an, wenn nicht alle Ausweise Platz haben, und kürzt die vorhandene Liste nicht', async () => {
    const { CHILD_PASSES_KEY, createClassPasses, loadChildPasses } = await import('../src/lib/classPasses');
    data.set(CHILD_PASSES_KEY, JSON.stringify(many(CHILD_PASSES_MAX - 1)));
    const progress = vi.fn();
    const result = await createClassPasses('K', ['Ada', 'Ben'], progress);
    expect(result.created).toEqual([]);
    expect(result.error).toMatch(/höchstens 120 Klassenausweise/);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(progress).not.toHaveBeenCalled();
    expect(loadChildPasses()).toHaveLength(CHILD_PASSES_MAX - 1);
  });
});
