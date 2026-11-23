import { describe, expect, it } from 'vitest';
import {
  PAIRING_ALPHABET,
  PAIRING_MAX_ENVELOPE,
  PAIRING_TTL_MS,
  cleanDeviceName,
  createPairing,
  isPairingExpired,
  joinPairing,
  mayCancelPairing,
  pairingPublic,
  pairingStatus,
  parsePairingCode,
  putEnvelope,
  randomPairingCode,
  type PairingState,
} from '../src/pairing';

const KEY_A = 'A'.repeat(87);
const KEY_B = 'B'.repeat(87);
const TOKEN_A = 'tokenA'.padEnd(32, 'a');
const TOKEN_B = 'tokenB'.padEnd(32, 'b');
const now = 1_000_000;

function created(role: 'give' | 'receive'): PairingState {
  const result = createPairing('ABCDEF', { role, key: KEY_A, device: 'Edge · Windows' }, TOKEN_A, now);
  if (!('state' in result)) throw new Error('nicht angelegt');
  return result.state;
}

function joined(role: 'give' | 'receive'): PairingState {
  const result = joinPairing(created(role), { key: KEY_B, device: 'Safari · iPhone' }, TOKEN_B);
  if (!('state' in result)) throw new Error('nicht beigetreten');
  return result.state;
}

describe('Kurzcode (#732)', () => {
  it('hat sechs Zeichen ohne Verwechsler', () => {
    for (let i = 0; i < 50; i++) {
      const code = randomPairingCode();
      expect(code).toHaveLength(6);
      for (const ch of code) expect(PAIRING_ALPHABET).toContain(ch);
    }
    expect(PAIRING_ALPHABET).not.toMatch(/[01IO]/);
  });
  it('liest Eingaben mit Leerzeichen, Bindestrich und Kleinschreibung', () => {
    expect(parsePairingCode('abc-def')).toBe('ABCDEF');
    expect(parsePairingCode(' ABC DEF ')).toBe('ABCDEF');
    expect(parsePairingCode('ABCDE0')).toBeNull();
    expect(parsePairingCode('ABCDEFG')).toBeNull();
    expect(parsePairingCode(42)).toBeNull();
  });
  it('säubert Gerätenamen', () => {
    expect(cleanDeviceName('<b>Edge</b>')).toBe('bEdge/b');
    expect(cleanDeviceName('')).toBe('Unbekanntes Gerät');
    expect(cleanDeviceName('x'.repeat(100))).toHaveLength(60);
  });
});

describe('Kopplungsvorgang (#732)', () => {
  it('verlangt Rolle und gültigen Schlüssel', () => {
    expect(createPairing('ABCDEF', { role: 'stehlen', key: KEY_A }, TOKEN_A, now)).toEqual({ status: 400 });
    expect(createPairing('ABCDEF', { role: 'give', key: 'kurz' }, TOKEN_A, now)).toEqual({ status: 400 });
  });

  it('zeigt öffentlich nur Rolle, Schlüssel, Gerät und ob schon jemand da ist – nie das Geheimnis', () => {
    const view = pairingPublic(created('receive'));
    expect(view).toEqual({ role: 'receive', key: KEY_A, device: 'Edge · Windows', joined: false, expires: now + PAIRING_TTL_MS });
    expect(JSON.stringify(view)).not.toContain(TOKEN_A);
  });

  it('lässt genau einmal beitreten, nicht mit demselben Schlüssel', () => {
    expect(joinPairing(created('receive'), { key: KEY_A }, TOKEN_B)).toEqual({ status: 400 });
    expect(joinPairing(joined('receive'), { key: 'C'.repeat(87) }, 'tokenC'.padEnd(32, 'c'))).toEqual({ status: 409 });
  });

  it('nur die gebende Seite legt den Umschlag ab, erst nach dem Beitritt und nur einmal', () => {
    // Anleger empfängt (neues Gerät zeigt den QR-Code): Der Beitretende gibt.
    expect(putEnvelope(created('receive'), { token: TOKEN_A, envelope: 'abc' })).toEqual({ status: 403 });
    const state = joined('receive');
    expect(putEnvelope(state, { token: TOKEN_A, envelope: 'abc' })).toEqual({ status: 403 });
    expect(putEnvelope(state, { token: 'falsch'.padEnd(32, 'x'), envelope: 'abc' })).toEqual({ status: 401 });
    const done = putEnvelope(state, { token: TOKEN_B, envelope: 'abc.def' });
    expect('state' in done).toBe(true);
    if (!('state' in done)) return;
    expect(putEnvelope(done.state, { token: TOKEN_B, envelope: 'xyz' })).toEqual({ status: 409 });
    // Anleger gibt (Gerät mit Pässen zeigt den QR-Code): vor dem Beitritt geht nichts.
    expect(putEnvelope(created('give'), { token: TOKEN_A, envelope: 'abc' })).toEqual({ status: 409 });
  });

  it('prüft den Umschlag auf Größe und Zeichen', () => {
    const state = joined('give');
    expect(putEnvelope(state, { token: TOKEN_A, envelope: 'a'.repeat(PAIRING_MAX_ENVELOPE + 1) })).toEqual({ status: 400 });
    expect(putEnvelope(state, { token: TOKEN_A, envelope: '<script>' })).toEqual({ status: 400 });
    expect(putEnvelope(state, { token: TOKEN_A, envelope: '' })).toEqual({ status: 400 });
  });

  it('der Stand nennt die andere Seite; den Umschlag bekommt nur die empfangende, danach ist der Vorgang fertig', () => {
    expect(pairingStatus(created('receive'), { token: TOKEN_A })).toEqual({ status: 200, reply: {} });
    const state = joined('receive');
    expect(pairingStatus(state, { token: TOKEN_A })).toEqual({ status: 200, reply: { peer: { key: KEY_B, device: 'Safari · iPhone' } } });
    expect(pairingStatus(state, { token: TOKEN_B })).toEqual({ status: 200, reply: { peer: { key: KEY_A, device: 'Edge · Windows' } } });
    expect(pairingStatus(state, { token: 'falsch'.padEnd(32, 'x') })).toEqual({ status: 401 });
    const withEnvelope = putEnvelope(state, { token: TOKEN_B, envelope: 'umschlag' });
    if (!('state' in withEnvelope)) throw new Error('kein Umschlag');
    expect(pairingStatus(withEnvelope.state, { token: TOKEN_B })).toEqual({ status: 200, reply: { peer: { key: KEY_A, device: 'Edge · Windows' } } });
    expect(pairingStatus(withEnvelope.state, { token: TOKEN_A })).toEqual({ status: 200, reply: { peer: { key: KEY_B, device: 'Safari · iPhone' }, envelope: 'umschlag' }, done: true });
  });

  it('läuft nach drei Minuten ab; abbrechen dürfen nur Beteiligte', () => {
    const state = joined('give');
    expect(isPairingExpired(state, now + PAIRING_TTL_MS - 1)).toBe(false);
    expect(isPairingExpired(state, now + PAIRING_TTL_MS)).toBe(true);
    expect(mayCancelPairing(state, { token: TOKEN_B })).toBe(true);
    expect(mayCancelPairing(state, { token: 'falsch'.padEnd(32, 'x') })).toBe(false);
  });
});
