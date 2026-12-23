import { describe, expect, it, vi } from 'vitest';
import type { ClientMessage, LobbySeat } from '@brett-und-blatt/online';
import { canFillWithBots, fillWithBotsAndStart } from '../src/lib/botFill';
import { findCodeTarget, readCode } from '../src/lib/codeTarget';
import { setPendingRoomGame, takePendingRoomSetup } from '../src/lib/pendingRoomGame';
import { joinTextFromQr } from '../src/lib/qrScan';
import { roomOptions } from '../src/lib/roomOptions';
import { parseRoute, paths } from '../src/lib/router';

const CODE = '🦊🍎🚀🎈';
const exists = (...kinds: string[]) => ({
  room: vi.fn(async () => kinds.includes('room')),
  party: vi.fn(async () => kinds.includes('party')),
  tournament: vi.fn(async () => kinds.includes('tournament')),
});

describe('ein Codefeld für Raum, Party und Turnier', () => {
  it('liest Codes und Links', () => {
    expect(readCode(CODE)).toEqual({ kind: 'room', code: CODE, linked: false });
    expect(readCode(`https://x.de/${paths.partyJoin(CODE)}`)).toEqual({ kind: 'party', code: CODE, linked: true });
    expect(readCode('abcd2345')).toEqual({ kind: 'tournament', code: 'ABCD2345', linked: false });
    expect(readCode('https://x.de/#/turnier/ABCD2345')).toEqual({ kind: 'tournament', code: 'ABCD2345', linked: true });
    expect(readCode('unsinn')).toBeNull();
    expect(joinTextFromQr(`https://x.de/${paths.partyJoin(CODE)}`)).not.toBeNull();
  });

  it('sucht ohne Raum nach einer Party, nicht bei Raum-Links', async () => {
    expect(await findCodeTarget(readCode(CODE)!, exists('room', 'party'))).toEqual({ kind: 'room', code: CODE });
    expect(await findCodeTarget(readCode(CODE)!, exists('party'))).toEqual({ kind: 'party', code: CODE });
    expect(await findCodeTarget(readCode(`https://x.de/${paths.room(CODE)}`)!, exists('party'))).toBeNull();
    expect(await findCodeTarget(readCode(CODE)!, exists())).toBeNull();
  });

  it('kennt die Einladungsroute der Party', () => {
    expect(parseRoute(paths.partyJoin(CODE))).toEqual({ name: 'party', code: CODE });
    expect(parseRoute(paths.party)).toEqual({ name: 'party' });
  });
});

describe('neuer Raum von der Spielseite', () => {
  it('nimmt nur Abweichungen vom Standard mit, die der Server annimmt', () => {
    const specs = [
      { id: 'size', label: '', default: '3', choices: [{ value: '3', label: '' }, { value: '5', label: '' }] },
      { id: 'pack', label: '', default: '', hidden: true, choices: [] },
      { id: 'own', label: '', default: '', choices: [] },
    ];
    expect(roomOptions(specs, { size: '5', pack: 'x', own: 'y' })).toEqual({ size: '5', pack: 'x' });
    expect(roomOptions(specs, { size: '3', pack: '' })).toEqual({});
    expect(roomOptions(specs, { size: '5' }, { size: 'schalter' })).toEqual({});
  });

  it('merkt Zeit und Einladung', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) } as unknown as Storage;
    setPendingRoomGame('abc', 'chess', 0, storage, {}, { time: 'fast', invite: true });
    expect(takePendingRoomSetup('abc', 1, storage)).toEqual({ gameId: 'chess', options: {}, time: 'fast', invite: true });
  });
});

describe('mit Computern auffüllen', () => {
  const lobby = { openSeats: 2, unseatedConnected: 0, humansMissing: 0 };
  it('nur für die Leitung, bei freien Plätzen und ohne Wartende', () => {
    expect(canFillWithBots(true, {}, 1, lobby)).toBe(true);
    expect(canFillWithBots(false, {}, 1, lobby)).toBe(false);
    expect(canFillWithBots(true, {}, 0, lobby)).toBe(false);
    expect(canFillWithBots(true, { hostSeat: true }, 1, lobby)).toBe(false);
    expect(canFillWithBots(true, {}, 1, { ...lobby, unseatedConnected: 1 })).toBe(false);
  });

  it('besetzt nur freie Plätze und startet dann', () => {
    const sent: ClientMessage[] = [];
    const seats: LobbySeat[] = [{ kind: 'human', memberId: 'a' }, { kind: 'human', memberId: null }, { kind: 'bot', level: 'easy' }];
    fillWithBotsAndStart(seats, (m) => sent.push(m));
    expect(sent).toEqual([{ type: 'setSeat', index: 1, seat: { bot: 'medium' } }, { type: 'start' }]);
  });
});
