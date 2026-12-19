import { describe, expect, it } from 'vitest';
import { TAVERN_CODES } from '@brett-und-blatt/online';
import { parseIceProof } from '../src/iceProof';

describe('TURN-Nachweis (Audit SRV-B-09)', () => {
  const token = 'token-0123456789abcdef';
  it('nimmt Raumcode und Token an', () => {
    expect(parseIceProof(JSON.stringify({ room: TAVERN_CODES[0], token }))).toEqual({ code: TAVERN_CODES[0], token, party: false });
    expect(parseIceProof(JSON.stringify({ room: TAVERN_CODES[0], token, party: true }))?.party).toBe(true);
  });
  it('lehnt fehlende, kurze und kaputte Nachweise ab (dann gibt es nur STUN)', () => {
    expect(parseIceProof('')).toBeNull();
    expect(parseIceProof('kein json')).toBeNull();
    expect(parseIceProof('null')).toBeNull();
    expect(parseIceProof(JSON.stringify({ room: TAVERN_CODES[0], token: 'kurz' }))).toBeNull();
    expect(parseIceProof(JSON.stringify({ room: 'kein-code', token }))).toBeNull();
    expect(parseIceProof(JSON.stringify({ token }))).toBeNull();
  });
});
