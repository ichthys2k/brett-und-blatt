import { cardId, type CardId } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src/index.js';
import { announcementOptions, applyMove, legalMoves, scoreGame, setup, type DokoAnnouncement, type DokoState } from '../src/rules.js';

const C = (suit: 'C' | 'S' | 'H' | 'D', rank: number, copy = 1): CardId => cardId(suit, rank as never, copy as never);

type Call = [team: 're' | 'kontra', call: DokoAnnouncement];

/** Fertiges Normalspiel: Re = 0 und 2, `reTricks` Stiche für Re, Augen frei gesetzt. */
function finished(reEyes: number, calls: Call[] = [], opts: { reTricks?: number; tricks?: DokoState['completedTricks'] } = {}): DokoState {
  const s0 = setup(4, {}, 'wertung');
  const reTricks = opts.reTricks ?? 6;
  const tricks = opts.tricks ?? Array.from({ length: 12 }, (_, i) => ({ winner: i < reTricks ? 0 : 1, cards: [], points: 0 }));
  return {
    ...s0,
    phase: 'play',
    contract: { type: 'normal' },
    reTeam: [0, 2],
    reEyes,
    kontraEyes: 240 - reEyes,
    completedTricks: tricks,
    announcements: calls.map(([team, call]) => ({ seat: team === 're' ? 0 : 1, team, call })),
  } as DokoState;
}

describe('Gewinnschwellen nach TSR 7.1 (SPL-3-2)', () => {
  it('ohne Ansage: Re ab 121, sonst Kontra', () => {
    expect(scoreGame(finished(121)).winner).toBe('re');
    expect(scoreGame(finished(120)).winner).toBe('kontra');
  });

  it('nur Kontra angesagt: Re genügen 120', () => {
    expect(scoreGame(finished(120, [['kontra', 'kontra']])).winner).toBe('re');
    expect(scoreGame(finished(119, [['kontra', 'kontra']])).winner).toBe('kontra');
  });

  it('Re mit „keine 90“ braucht 151, sonst gewinnt Kontra schon mit 90', () => {
    const calls: Call[] = [['re', 're'], ['re', 'no90']];
    expect(scoreGame(finished(151, calls)).winner).toBe('re');
    expect(scoreGame(finished(150, calls)).winner).toBe('kontra');
  });

  it('Re mit „keine 60“ braucht 181, „keine 30“ 211', () => {
    expect(scoreGame(finished(180, [['re', 're'], ['re', 'no90'], ['re', 'no60']])).winner).toBe('kontra');
    expect(scoreGame(finished(181, [['re', 're'], ['re', 'no90'], ['re', 'no60']])).winner).toBe('re');
    const no30: Call[] = [['re', 're'], ['re', 'no90'], ['re', 'no60'], ['re', 'no30']];
    expect(scoreGame(finished(210, no30)).winner).toBe('kontra');
    expect(scoreGame(finished(211, no30)).winner).toBe('re');
  });

  it('„schwarz“: alle Stiche nötig, ein Stich der Gegenpartei genügt ihr', () => {
    const calls: Call[] = [['re', 're'], ['re', 'no90'], ['re', 'no60'], ['re', 'no30'], ['re', 'schwarz']];
    expect(scoreGame(finished(240, calls, { reTricks: 12 })).winner).toBe('re');
    expect(scoreGame(finished(240, calls, { reTricks: 11 })).winner).toBe('kontra');
  });

  it('Kontra mit „keine 90“: Re gewinnt mit 90 Augen', () => {
    const calls: Call[] = [['kontra', 'kontra'], ['kontra', 'no90']];
    expect(scoreGame(finished(90, calls)).winner).toBe('re');
    expect(scoreGame(finished(89, calls)).winner).toBe('kontra');
  });

  it('beide Absagen verfehlt: keine Partei gewinnt, nur Zusatzpunkte gegen Absagen zählen', () => {
    // Re: keine 90 (braucht 151), Kontra: keine 90 (braucht 151); 130 : 110.
    const calls: Call[] = [['re', 're'], ['re', 'no90'], ['kontra', 'kontra'], ['kontra', 'no90']];
    const r = scoreGame(finished(130, calls));
    expect(r.winner).toBeNull();
    // Re hat 120 gegen „keine 90“ erreicht, Kontra nicht.
    expect(r.value).toBe(1);
  });
});

describe('Spielwert nach TSR 7.2 (SPL-3-2)', () => {
  it('Absagen zählen: Re gewinnt mit „keine 90“ bei 160 Augen', () => {
    // 1 gewonnen + 1 unter 90 + 2 Re + 1 keine 90 = 5
    expect(scoreGame(finished(160, [['re', 're'], ['re', 'no90']])).value).toBe(5);
  });

  it('Ansage der Verliererpartei zählt für den Gewinner mit', () => {
    // Kontra sagt an, Re gewinnt mit 130: 1 + 2 (Kontra angesagt) = 3
    expect(scoreGame(finished(130, [['kontra', 'kontra']])).value).toBe(3);
  });

  it('120 gegen „keine 90“ bringt dem Gewinner einen Zusatzpunkt', () => {
    // Re sagt keine 90 und verliert mit 120 : 120. Kontra: 1 + 1 (gegen die Alten) + 2 (Re) + 1 (keine 90) + 1 (120 gegen keine 90) = 6
    const r = scoreGame(finished(120, [['re', 're'], ['re', 'no90']]));
    expect(r.winner).toBe('kontra');
    expect(r.value).toBe(-6);
  });

  it('unter 60, unter 30 und schwarz gespielt', () => {
    expect(scoreGame(finished(185, [], { reTricks: 10 })).value).toBe(1 + 2); // unter 90, unter 60
    expect(scoreGame(finished(240, [], { reTricks: 12 })).value).toBe(1 + 4);
  });
});

describe('Ansagefristen (SPL-3-2)', () => {
  function playing(handSize: number, calls: Call[] = []): DokoState {
    const s0 = setup(4, {}, 'fristen');
    const hand = Array.from({ length: handSize }, (_, i) => C('S', 9, (i % 2) + 1));
    return {
      ...s0,
      phase: 'play',
      contract: { type: 'normal' },
      reTeam: [0, 2],
      hands: { 0: hand, 1: hand, 2: hand, 3: hand },
      announcements: calls.map(([team, call]) => ({ seat: team === 're' ? 0 : 1, team, call })),
    } as DokoState;
  }

  it('Re bis 11 Karten, keine 90 bis 10, keine 60 bis 9, keine 30 bis 8, schwarz bis 7', () => {
    expect(announcementOptions(playing(11), 0)).toEqual(['re']);
    expect(announcementOptions(playing(10), 0)).toEqual([]);
    expect(announcementOptions(playing(10, [['re', 're']]), 0)).toEqual(['no90']);
    expect(announcementOptions(playing(9, [['re', 're']]), 0)).toEqual([]);
    expect(announcementOptions(playing(9, [['re', 're'], ['re', 'no90']]), 0)).toEqual(['no60']);
    expect(announcementOptions(playing(8, [['re', 're'], ['re', 'no90'], ['re', 'no60']]), 0)).toEqual(['no30']);
    expect(announcementOptions(playing(7, [['re', 're'], ['re', 'no90'], ['re', 'no60'], ['re', 'no30']]), 0)).toEqual(['schwarz']);
    expect(announcementOptions(playing(6, [['re', 're'], ['re', 'no90'], ['re', 'no60'], ['re', 'no30']]), 0)).toEqual([]);
  });

  it('Erwiderung eine Karte später, danach keine Absage', () => {
    expect(announcementOptions(playing(10, [['re', 're']]), 1)).toEqual(['kontra']);
    expect(announcementOptions(playing(9, [['re', 're']]), 1)).toEqual([]);
    // Auf „keine 90“ (10 Karten) darf Kontra noch mit 9 Karten erwidern.
    expect(announcementOptions(playing(9, [['re', 're'], ['re', 'no90']]), 1)).toEqual(['kontra']);
    let s = playing(10, [['re', 're']]);
    s = applyMove(s, 1, { type: 'announce', call: 'kontra' }).state;
    expect(s.announcements.at(-1)!.late).toBe(true);
    expect(announcementOptions(s, 1)).toEqual([]);
  });

  it('Absagen lassen sich im selben Zug stufenweise überspringen', () => {
    let s = playing(10, [['re', 're']]);
    s = { ...s, leaderSeat: 0, currentTrick: [] };
    expect(legalMoves(s, 0)).toContainEqual({ type: 'announce', call: 'no90' });
    s = applyMove(s, 0, { type: 'announce', call: 'no90' }).state;
    // Mit 10 Karten ist „keine 60“ (Frist 9) ebenfalls noch offen.
    expect(legalMoves(s, 0)).toContainEqual({ type: 'announce', call: 'no60' });
  });

  it('Hochzeit: keine Ansage vor dem Klärungsstich, danach verschobene Fristen', () => {
    const base = { ...playing(10), contract: { type: 'hochzeit' as const, soloist: 0 }, hochzeitSeat: 0 };
    expect(announcementOptions({ ...base, reTeam: [0], hochzeitTrickCount: 2 }, 0)).toEqual([]);
    // Klärung im 2. Stich: Re mit 10 Karten noch erlaubt (11 − 1).
    expect(announcementOptions({ ...base, reTeam: [0, 2], hochzeitTrickCount: 2 }, 0)).toEqual(['re']);
    // Klärung im 1. Stich: Fristen bleiben, mit 10 Karten zu spät.
    expect(announcementOptions({ ...base, reTeam: [0, 2], hochzeitTrickCount: 1 }, 0)).toEqual([]);
  });
});

describe('Sonderpunkte bei der Hochzeit (SPL-3-4)', () => {
  it('Fuchs vor dem Klärungsstich zählt für die endgültigen Parteien, Gegen die Alten gilt', () => {
    const fox = { winner: 1, cards: [{ player: 0, card: C('D', 1) }, { player: 1, card: C('H', 10) }, { player: 2, card: C('D', 9) }, { player: 3, card: C('D', 9, 2) }], points: 21 };
    const rest = Array.from({ length: 11 }, () => ({ winner: 3, cards: [], points: 0 }));
    const s = { ...finished(100, [], { tricks: [fox, ...rest] }), contract: { type: 'hochzeit' as const, soloist: 0 }, hochzeitSeat: 0, reTeam: [0, 1] };
    const r = scoreGame(s);
    expect(r.winner).toBe('kontra');
    // Partner 1 fängt den Fuchs des Hochzeiters: kein Sonderpunkt. Gegen die Alten: +1 Kontra.
    expect(r.extra).toEqual({ re: 0, kontra: 1 });
    expect(r.value).toBe(-(1 + 1)); // gewonnen, Gegen die Alten
  });

  it('Fuchs gefangen und Karlchen werden gegen den Gewinn verrechnet', () => {
    const fox = { winner: 1, cards: [{ player: 0, card: C('D', 1) }, { player: 1, card: C('H', 10) }, { player: 2, card: C('D', 9) }, { player: 3, card: C('D', 9, 2) }], points: 21 };
    const rest = Array.from({ length: 10 }, () => ({ winner: 0, cards: [], points: 0 }));
    const last = { winner: 3, cards: [{ player: 3, card: C('C', 11) }, { player: 0, card: C('S', 9) }, { player: 1, card: C('S', 9, 2) }, { player: 2, card: C('H', 9) }], points: 2 };
    const s = { ...finished(130, [], { tricks: [fox, ...rest, last] }), contract: { type: 'hochzeit' as const, soloist: 0 }, hochzeitSeat: 0, reTeam: [0, 2] };
    const r = scoreGame(s);
    expect(r.winner).toBe('re');
    expect(r.extra).toEqual({ re: 0, kontra: 2 });
    expect(r.value).toBe(1 - 2);
  });

  it('Hochzeit ohne Partner wird wie ein Solo ohne Sonderpunkte gewertet', () => {
    const s = { ...finished(130), contract: { type: 'hochzeit' as const, soloist: 0 }, hochzeitSeat: 0, reTeam: [0] };
    expect(scoreGame(s).extra).toBeNull();
  });
});

describe('Vorbehalt: Solo vor Hochzeit (SPL-3-6)', () => {
  it('wählt der erste eine Hochzeit, spielt der zweite Vorbehalt sein Solo', () => {
    let s = setup(4, {}, 'vorbehalt');
    const queens = [C('C', 12, 1), C('C', 12, 2)];
    const seats = s.activeSeats;
    const first = seats[0]!;
    const second = seats[2]!;
    // Platz `first` erhält beide Kreuz-Damen (Tausch mit den Haltern).
    const hands = Object.fromEntries(Object.entries(s.hands).map(([k, h]) => [k, [...h]])) as Record<number, CardId[]>;
    for (const q of queens) {
      const holder = Number(Object.keys(hands).find((k) => hands[Number(k)]!.includes(q)));
      if (holder === first) continue;
      const give = hands[first]!.find((c) => !queens.includes(c))!;
      hands[holder] = hands[holder]!.map((c) => (c === q ? give : c));
      hands[first] = hands[first]!.map((c) => (c === give ? q : c));
    }
    s = { ...s, hands, reTeam: [first] };
    for (const seat of seats) {
      s = gameModule.applyMove(s, seat, seat === first || seat === second ? { type: 'reservation' } : { type: 'healthy' }).state;
    }
    expect(s.phase).toBe('chooseSolo');
    expect(gameModule.currentPlayers(s)).toEqual([first]);
    s = gameModule.applyMove(s, first, { type: 'chooseContract', contract: { type: 'hochzeit', soloist: first } }).state;
    expect(s.phase).toBe('chooseSolo');
    expect(gameModule.currentPlayers(s)).toEqual([second]);
    const options = gameModule.legalMoves(s, second);
    expect(options.every((m) => m.type === 'chooseContract' && m.contract.type !== 'hochzeit')).toBe(true);
    s = gameModule.applyMove(s, second, { type: 'chooseContract', contract: { type: 'damensolo', soloist: second } }).state;
    expect(s.phase).toBe('play');
    expect(s.contract).toMatchObject({ type: 'damensolo', soloist: second });
    expect(s.hochzeitSeat).toBeNull();
  });
});
