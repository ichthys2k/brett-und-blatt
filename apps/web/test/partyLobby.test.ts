import type { LobbySeat, MemberInfo } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { allSeated, countdownLeft, lobbyFacts, partyColumns, seatOfMember, waitingMembers, wanderPath } from '../src/lib/partyLobby';

const member = (id: string, connected = true): MemberInfo => ({ id, name: id, avatar: '🦊', connected }) as MemberInfo;

describe('Party-Lobby (#1399)', () => {
  const seats: LobbySeat[] = [
    { kind: 'human', memberId: 'a', team: 0 },
    { kind: 'human', memberId: null, team: 1 },
    { kind: 'bot', level: 'easy', team: 1 },
    { kind: 'human', memberId: 'b', team: 0 },
  ];

  it('teilt Plätze in Spalten je Team, ohne Teams in eine', () => {
    expect(partyColumns(seats, 2)).toEqual([
      { team: 0, seats: [0, 3] },
      { team: 1, seats: [1, 2] },
    ]);
    expect(partyColumns(seats, 0)).toEqual([{ team: null, seats: [0, 1, 2, 3] }]);
  });

  it('kennt Wartende, Plätze und volle Tische', () => {
    const members = [member('a'), member('b'), member('c'), member('d', false)];
    expect(waitingMembers(seats, members).map((m) => m.id)).toEqual(['c']);
    expect(seatOfMember(seats, 'b')).toBe(3);
    expect(seatOfMember(seats, 'c')).toBe(-1);
    expect(allSeated(seats)).toBe(false);
    expect(allSeated(seats.map((s) => (s.kind === 'human' ? { ...s, memberId: s.memberId ?? 'c' } : s)))).toBe(true);
    expect(allSeated([])).toBe(false);
  });

  it('lässt denselben Avatar immer gleich laufen und verteilt mehrere über die Breite', () => {
    expect(wanderPath('m1', 0, 3)).toEqual(wanderPath('m1', 0, 3));
    const xs = ['m1', 'm2', 'm3'].map((id, slot) => wanderPath(id, slot, 3).x);
    expect(xs[0]).toBeLessThan(xs[1]!);
    expect(xs[1]).toBeLessThan(xs[2]!);
    for (const x of xs) expect(x).toBeGreaterThanOrEqual(0), expect(x).toBeLessThanOrEqual(100);
  });

  it('zählt den Countdown in Serverzeit herunter', () => {
    expect(countdownLeft(undefined, 0, 1000)).toBeNull();
    // Gerät geht 2 s nach: Serverzeit = Gerätezeit + 2000.
    expect(countdownLeft(10_000, 2000, 3000)).toBe(5);
    expect(countdownLeft(10_000, 2000, 7_100)).toBe(1);
    expect(countdownLeft(10_000, 2000, 8_500)).toBe(0);
    expect(countdownLeft(10_000, 2000, 10_000)).toBeNull();
  });
});

describe('Beamer-Lobby: Leitung, Regeln, Zeit, Anklopfende (#1971)', () => {
  const specs = [
    { id: 'variante', label: 'Variante', choices: [{ value: 'a', label: 'Klassisch' }, { value: 'b', label: 'Schnell' }], default: 'a' },
    { id: 'versteckt', label: 'Geheim', choices: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }], default: 'x', hidden: true },
  ];
  const base = { hostId: 'a', members: [member('a'), { ...member('b'), xr: true as const, voice: true as const }, { ...member('c', false), xr: true as const }], knocks: [{ name: 'Tom' }], options: {}, time: 'normal' as const, optionSpecs: specs, hasClock: true };

  it('nennt Leitung, Anklopfende, VR und Sprache; Getrennte zählen nicht', () => {
    const facts = lobbyFacts(base);
    expect(facts).toMatchObject({ leader: 'a', knockers: ['Tom'], vr: 1, voice: 1, time: 'normal', rules: [] });
  });

  it('zeigt nur Abweichungen vom Standard und keine verborgenen Optionen', () => {
    expect(lobbyFacts({ ...base, options: { variante: 'b', versteckt: 'y' } }).rules).toEqual(['Variante: Schnell']);
  });

  it('ohne Uhr keine Zeitvorgabe, ohne Leitung kein Name', () => {
    const facts = lobbyFacts({ ...base, hasClock: false, hostId: null });
    expect(facts.time).toBeNull();
    expect(facts.leader).toBeNull();
  });
});
