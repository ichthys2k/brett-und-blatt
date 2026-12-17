import { describe, expect, it } from 'vitest';
import {
  ENCOUNTERS,
  ENCOUNTER_COOLDOWN_MS,
  ENCOUNTER_TTL_MS,
  answerEncounter,
  blockEncounters,
  cancelEncounter,
  emptyEncounters,
  encounterClipIsPartner,
  expireEncounters,
  proposeEncounter,
  sanitizeEncounters,
  unblockEncounters,
} from '../src';

const ask = (s = emptyEncounters(), from = 'anna', to = 'ben', nowMs = 1000, kind = 'high_five') => proposeEncounter(s, { from, to, kind, nowMs });

describe('Begegnungen mit Zustimmung', () => {
  it('jede Art zeigt auf einen Partner-Clip', () => {
    expect(ENCOUNTERS.length).toBeGreaterThan(0);
    for (const kind of ENCOUNTERS) expect(encounterClipIsPartner(kind), kind.id).toBe(true);
  });

  it('Anfrage, Zustimmung, Start', () => {
    const a = ask();
    expect(a.event).toMatchObject({ type: 'requested', expiresMs: 1000 + ENCOUNTER_TTL_MS });
    const b = answerEncounter(a.state, { from: 'anna', to: 'ben', by: 'ben', accept: true, nowMs: 3000 });
    expect(b.event).toEqual({ type: 'started', start: { a: 'anna', b: 'ben', kind: 'high_five', atMs: 3000 } });
    expect(b.state.requests).toEqual([]);
  });

  it('Ablehnung sagt dem Absender nur "declined", ohne den Empfänger', () => {
    const b = answerEncounter(ask().state, { from: 'anna', to: 'ben', by: 'ben', accept: false, nowMs: 2000 });
    expect(b.event).toEqual({ type: 'declined', from: 'anna', kind: 'high_five' });
    expect(JSON.stringify(b.event)).not.toContain('ben');
    expect(b.state.requests).toEqual([]);
  });

  it('Frist läuft ab', () => {
    const a = ask();
    const e = expireEncounters(a.state, 1000 + ENCOUNTER_TTL_MS);
    expect(e.event.type).toBe('expired');
    expect(e.state.requests).toEqual([]);
    expect(expireEncounters(a.state, 1000 + ENCOUNTER_TTL_MS - 1).state.requests).toHaveLength(1);
    const late = answerEncounter(a.state, { from: 'anna', to: 'ben', by: 'ben', accept: true, nowMs: 1000 + ENCOUNTER_TTL_MS + 1 });
    expect(late.event.type).toBe('expired');
    expect(late.state.requests).toEqual([]);
  });

  it('Selbstanfrage und unbekannte Art werden abgelehnt', () => {
    expect(ask(emptyEncounters(), 'anna', 'anna').event).toEqual({ type: 'rejected', reason: 'self' });
    expect(ask(emptyEncounters(), 'anna', 'ben', 0, 'kuss').event).toEqual({ type: 'rejected', reason: 'unknownKind' });
  });

  it('Doppelanfragen: je Absender und je Empfänger eine', () => {
    const a = ask();
    const sameSender = ask(a.state, 'anna', 'cora', 1000 + ENCOUNTER_COOLDOWN_MS);
    expect(sameSender.event).toEqual({ type: 'rejected', reason: 'busySender' });
    const sameRecipient = ask(a.state, 'dirk', 'ben', 2000);
    expect(sameRecipient.event).toEqual({ type: 'rejected', reason: 'busyRecipient' });
  });

  it('Blockierung verwirft still, ohne Anfrage', () => {
    const s = blockEncounters(emptyEncounters(), 'ben', 'anna');
    const a = ask(s);
    expect(a.event).toEqual({ type: 'silent' });
    expect(a.state.requests).toEqual([]);
    // Andere dürfen weiter fragen.
    expect(ask(s, 'cora', 'ben').event.type).toBe('requested');
    // Aufheben.
    expect(ask(unblockEncounters(s, 'ben', 'anna')).event.type).toBe('requested');
    // Offene Anfrage verschwindet beim Blockieren.
    expect(blockEncounters(ask().state, 'ben', 'anna').requests).toEqual([]);
  });

  it('Ratenbegrenzung je Absender, auch nach stiller Verwerfung', () => {
    const a = ask();
    const declined = answerEncounter(a.state, { from: 'anna', to: 'ben', by: 'ben', accept: false, nowMs: 1500 });
    expect(ask(declined.state, 'anna', 'cora', 1000 + ENCOUNTER_COOLDOWN_MS - 1).event).toEqual({ type: 'rejected', reason: 'tooFast' });
    expect(ask(declined.state, 'anna', 'cora', 1000 + ENCOUNTER_COOLDOWN_MS).event.type).toBe('requested');
    const silent = ask(blockEncounters(emptyEncounters(), 'ben', 'anna'));
    expect(ask(silent.state, 'anna', 'cora', 2000).event).toEqual({ type: 'rejected', reason: 'tooFast' });
  });

  it('nur der Empfänger darf antworten', () => {
    const a = ask();
    expect(answerEncounter(a.state, { from: 'anna', to: 'ben', by: 'anna', accept: true, nowMs: 2000 }).event).toEqual({ type: 'rejected', reason: 'notRecipient' });
    expect(answerEncounter(a.state, { from: 'anna', to: 'ben', by: 'cora', accept: true, nowMs: 2000 }).state.requests).toHaveLength(1);
    expect(answerEncounter(a.state, { from: 'anna', to: 'cora', by: 'cora', accept: true, nowMs: 2000 }).event).toEqual({ type: 'rejected', reason: 'notFound' });
  });

  it('Absender kann zurückziehen', () => {
    const c = cancelEncounter(ask().state, { from: 'anna' });
    expect(c.event.type).toBe('cancelled');
    expect(c.state.requests).toEqual([]);
    expect(cancelEncounter(c.state, { from: 'anna' }).event).toEqual({ type: 'rejected', reason: 'notFound' });
  });

  it('Zustand bleibt unverändert (rein)', () => {
    const s = ask().state;
    const copy = JSON.stringify(s);
    answerEncounter(s, { from: 'anna', to: 'ben', by: 'ben', accept: true, nowMs: 2000 });
    expect(JSON.stringify(s)).toBe(copy);
  });

  it('sanitizeEncounters verwirft Unbekanntes und Fehlerhaftes', () => {
    expect(sanitizeEncounters(null)).toEqual(emptyEncounters());
    expect(sanitizeEncounters('x')).toEqual(emptyEncounters());
    const s = sanitizeEncounters({
      extra: 1,
      requests: [
        { from: 'a', to: 'b', kind: 'high_five', atMs: 5, extra: true },
        { from: 'a', to: 'c', kind: 'high_five', atMs: 6 },
        { from: 'x', to: 'x', kind: 'high_five', atMs: 1 },
        { from: 'y', to: 'z', kind: 'kuss', atMs: 1 },
        { from: 'y', to: 'z', kind: 'verbeugen', atMs: NaN },
        { from: 'd', to: 'e', kind: 'verbeugen', atMs: 7 },
      ],
      blocked: { b: ['a', 'a', 3], c: 'nope' },
      lastSent: { a: 5, b: 'x' },
    });
    expect(s).toEqual({
      requests: [
        { from: 'a', to: 'b', kind: 'high_five', atMs: 5 },
        { from: 'd', to: 'e', kind: 'verbeugen', atMs: 7 },
      ],
      blocked: { b: ['a'] },
      lastSent: { a: 5 },
    });
  });
});
