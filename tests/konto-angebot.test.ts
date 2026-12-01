import { describe, expect, it } from 'vitest';
import { ACCOUNT_CONSENT_TEXT, ACCOUNT_SETUP_TEXT, accountErrorText } from '../apps/web/src/lib/accountErrors';
import { OFFER_LATER_MS, afterLogin, afterProgress, later, never, offerDue, parseOffer } from '../apps/web/src/lib/accountOffer';

describe('Meldungen nach gescheiterter Konto-Anmeldung (#731)', () => {
  it('kein Fehler, keine Meldung', () => {
    expect(accountErrorText(undefined, undefined)).toBeNull();
  });
  it('falsches Client-Geheimnis heißt „falsch eingerichtet“, der Code steht klein dahinter', () => {
    expect(accountErrorText('anmeldung', 'token invalid_client AADSTS7000215')).toBe(`${ACCOUNT_SETUP_TEXT} (Code: token invalid_client AADSTS7000215)`);
    expect(accountErrorText('anmeldung', 'token AADSTS7000222')).toContain(ACCOUNT_SETUP_TEXT);
  });
  it('fehlende Freigabe der Schule schickt zur Lehrkraft', () => {
    expect(accountErrorText('abgebrochen', 'consent_required AADSTS65001')).toContain(ACCOUNT_CONSENT_TEXT);
    expect(accountErrorText('abgebrochen', 'access_denied AADSTS90094')).toContain(ACCOUNT_CONSENT_TEXT);
  });
  it('selbst abgebrochen bleibt „abgebrochen“', () => {
    expect(accountErrorText('abgebrochen', 'access_denied')).toBe('Die Anmeldung wurde abgebrochen. (Code: access_denied)');
    expect(accountErrorText('abgebrochen', undefined)).toBe('Die Anmeldung wurde abgebrochen.');
  });
  it('unbekannte Fehler bekommen einen allgemeinen Satz', () => {
    expect(accountErrorText('etwas', undefined)).toBe('Die Anmeldung ist fehlgeschlagen.');
  });
});

describe('Angebot „Mit deinem Schulkonto verknüpfen?“ (#731)', () => {
  const now = 1_000_000;
  it('erscheint nach der Anmeldung, nur ohne verknüpftes Konto und mit eingerichtetem Anbieter', () => {
    const offer = afterLogin(null);
    expect(offerDue(offer, 0, 1, now)).toBe(true);
    expect(offerDue(offer, 1, 1, now)).toBe(false);
    expect(offerDue(offer, 0, 0, now)).toBe(false);
    expect(offerDue(null, 0, 1, now)).toBe(false);
  });
  it('„Später“ fragt nach sieben Tagen wieder', () => {
    const offer = later(now);
    expect(offerDue(offer, 0, 1, now + OFFER_LATER_MS - 1)).toBe(false);
    expect(offerDue(offer, 0, 1, now + OFFER_LATER_MS)).toBe(true);
    expect(afterLogin(offer)).toEqual({ state: 'offen' });
  });
  it('„Nein, danke“ bleibt, auch nach weiteren Anmeldungen', () => {
    expect(offerDue(never(), 0, 1, now)).toBe(false);
    expect(afterLogin(never())).toEqual({ state: 'nie' });
  });
  it('liest nur gültige gespeicherte Werte', () => {
    expect(parseOffer({ state: 'offen' })).toEqual({ state: 'offen' });
    expect(parseOffer({ state: 'spaeter', until: 5 })).toEqual({ state: 'spaeter', until: 5 });
    expect(parseOffer({ state: 'spaeter' })).toBeNull();
    expect(parseOffer('offen')).toBeNull();
    expect(parseOffer(null)).toBeNull();
  });
});

describe('Angebot nach dem ersten Fortschritt (#1081)', () => {
  const now = 1_000_000;
  it('öffnet sich, wenn noch nie gefragt wurde', () => {
    expect(afterProgress(null)).toEqual({ state: 'offen' });
    expect(offerDue(afterProgress(null), 0, 1, now)).toBe(true);
  });
  it('lässt „Später“ und „Nie“ unberührt', () => {
    expect(afterProgress(later(now))).toEqual(later(now));
    expect(afterProgress(never())).toEqual(never());
    expect(offerDue(afterProgress(never()), 0, 1, now)).toBe(false);
  });
});
