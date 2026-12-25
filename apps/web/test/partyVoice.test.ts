import { describe, expect, it } from 'vitest';
import { partyVoiceCovers, silentPartyRoom, type PartyState } from '../src/lib/party';

const state = (joined: boolean, members: number): PartyState => ({
  code: 'ABCD',
  status: 'open',
  error: null,
  emote: null,
  voiceResumed: false,
  voice: { joined, muted: false, silenced: [], speaking: [], error: null },
  view: { code: 'ABCD', you: 'a', leader: 'a', game: null, room: null, members: Array.from({ length: members }, (_, i) => ({ id: `m${i}`, name: 'x', avatar: '', connected: true })) },
});
const room = (party: string | undefined, members: number) => ({ party, members: Array.from({ length: members }, () => ({ connected: true })) });

describe('Party-Sprachchat ersetzt den Raum-Sprachchat', () => {
  it('im Raum der eigenen Party, wenn das Party-Mikrofon an ist', () => {
    expect(partyVoiceCovers(state(true, 3), room('ABCD', 3))).toBe(true);
    expect(partyVoiceCovers(state(true, 3), room('ABCD', 2))).toBe(true);
  });
  it('nicht ohne Party-Mikrofon, in fremden Räumen oder mit Gästen außerhalb der Party', () => {
    expect(partyVoiceCovers(state(false, 3), room('ABCD', 3))).toBe(false);
    expect(partyVoiceCovers(state(true, 3), room('WXYZ', 3))).toBe(false);
    expect(partyVoiceCovers(state(true, 3), room(undefined, 3))).toBe(false);
    expect(partyVoiceCovers(state(true, 3), room('ABCD', 4))).toBe(false);
  });
});

describe('Stille Party vom Schwarzen Brett', () => {
  const silent = (view: { silent?: true; room?: string | null }): PartyState => {
    const base = state(false, 2);
    return { ...base, view: { ...base.view!, ...view } };
  };
  it('bekommt am Tisch der Party keinen Sprachknopf', () => {
    expect(silentPartyRoom(silent({ silent: true }), 'RAUM', 'ABCD')).toBe(true);
    expect(silentPartyRoom(silent({ silent: true, room: 'RAUM' }), 'RAUM')).toBe(true);
  });
  it('andere Tische und Partys unter Freunden bleiben, wie sie sind', () => {
    expect(silentPartyRoom(silent({ silent: true }), 'RAUM', 'WXYZ')).toBe(false);
    expect(silentPartyRoom(silent({ silent: true }), 'RAUM')).toBe(false);
    expect(silentPartyRoom(silent({ room: 'RAUM' }), 'RAUM', 'ABCD')).toBe(false);
  });
});
