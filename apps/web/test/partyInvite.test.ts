import { PARTY_INVITE_TTL_MS, PARTY_MAX_MEMBERS, type RoomMessage } from '@brett-und-blatt/online';
import { describe, expect, it, vi } from 'vitest';
import type { PartyState } from '../src/lib/party';
import { incomingInvitation, sendPartyInvite, type InviteParty } from '../src/lib/partyInvite';

const room = (patch: Record<string, unknown> = {}) => ({ partyInvites: true, members: [{ id: 'm1', name: 'Lena' }], ...patch }) as unknown as RoomMessage;
const message = { from: 'm1', party: 'P', ttlMs: 999_999_999 };
const context = { room: room(), hidden: new Set<string>(), calm: false, currentParty: null, now: 1000 };

describe('Einladung in die Party (Web)', () => {
  it('zeigt sie mit Name und begrenzter Dauer', () => {
    expect(incomingInvitation(message, context)).toEqual({ from: 'm1', name: 'Lena', party: 'P', until: 1000 + PARTY_INVITE_TTL_MS });
  });

  it.each([
    ['ausgeblendet', { hidden: new Set(['m1']) }],
    ['Ruhemodus', { calm: true }],
    ['schon in dieser Party', { currentParty: 'P' }],
    ['Raum ohne Einladungen (öffentlich, Klasse)', { room: room({ partyInvites: undefined }) }],
    ['Absender nicht im Raum', { room: room({ members: [] }) }],
  ])('verwirft still: %s', (_, patch) => {
    expect(incomingInvitation(message, { ...context, ...patch })).toBeNull();
  });

  function fakeParty(state: Partial<PartyState>) {
    let current = { code: null, status: 'none', view: null, ...state } as PartyState;
    const listeners = new Set<() => void>();
    const set = (patch: Partial<PartyState>) => {
      current = { ...current, ...patch };
      listeners.forEach((l) => l());
    };
    const create = vi.fn(async () => {
      set({ code: 'NEU', status: 'connecting' });
      return 'NEU';
    });
    const service: InviteParty = { getState: () => current, subscribe: (l) => (listeners.add(l), () => listeners.delete(l)), create };
    return { service, set, create };
  }

  it('legt ohne Party erst eine an und sendet erst, wenn man drin ist', async () => {
    const p = fakeParty({});
    const send = vi.fn();
    const result = sendPartyInvite(p.service, send);
    await Promise.resolve();
    await Promise.resolve();
    expect(send).not.toHaveBeenCalled();
    p.set({ status: 'open' });
    expect(await result).toBe('sent');
    expect(send).toHaveBeenCalledWith('NEU');
  });

  it('nimmt die bestehende Party und lädt nicht in eine volle ein', async () => {
    const view = { members: Array.from({ length: PARTY_MAX_MEMBERS }, () => ({})) } as unknown as PartyState['view'];
    const full = fakeParty({ code: 'ALT', status: 'open', view });
    const send = vi.fn();
    expect(await sendPartyInvite(full.service, send)).toBe('full');
    expect(send).not.toHaveBeenCalled();
    expect(full.create).not.toHaveBeenCalled();
  });
});
