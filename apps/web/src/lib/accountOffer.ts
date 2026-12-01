/*
 * Angebot „Mit deinem Schulkonto verknüpfen?“ (#731, Plan `docs/spiele/pass-anmeldung.md`, Abschnitt 7): Hat sich ein
 * Pass zum ersten Mal auf einem Gerät geöffnet (Rettungscode, Spielercode mit PIN, später Klassen-Login) und ist noch
 * kein Konto verknüpft, fragt der Pass einmal nach. „Später“ fragt nach sieben Tagen wieder, „Nie“ nie mehr.
 * Gespeichert je Pass unter `brett-und-blatt:konto-angebot`.
 */

export type AccountOffer = { state: 'offen' } | { state: 'spaeter'; until: number } | { state: 'nie' };

export const OFFER_LATER_MS = 7 * 24 * 60 * 60 * 1000;

/** Liest einen gespeicherten Wert; Unbekanntes zählt als „kein Angebot“. */
export function parseOffer(value: unknown): AccountOffer | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (record.state === 'offen' || record.state === 'nie') return { state: record.state };
  if (record.state === 'spaeter' && typeof record.until === 'number' && Number.isFinite(record.until)) return { state: 'spaeter', until: record.until };
  return null;
}

/** Soll das Angebot jetzt erscheinen? Nur mit eingerichtetem Anbieter und ohne verknüpftes Konto. */
export function offerDue(offer: AccountOffer | null, linked: number, providers: number, now: number): boolean {
  if (!offer || linked > 0 || providers === 0) return false;
  if (offer.state === 'offen') return true;
  if (offer.state === 'spaeter') return now >= offer.until;
  return false;
}

/** Nach einer Anmeldung auf diesem Gerät: Angebot öffnen, außer der Pass hat „Nie“ gesagt. */
export function afterLogin(offer: AccountOffer | null): AccountOffer {
  return offer?.state === 'nie' ? offer : { state: 'offen' };
}

/**
 * Nach dem ersten gewerteten Spielfortschritt (#1081): Das Angebot erscheint, wenn noch nie gefragt wurde. Wer „Später“
 * oder „Nie“ gesagt hat, wird dadurch nicht erneut gefragt.
 */
export function afterProgress(offer: AccountOffer | null): AccountOffer {
  return offer ?? { state: 'offen' };
}

export const later = (now: number): AccountOffer => ({ state: 'spaeter', until: now + OFFER_LATER_MS });
export const never = (): AccountOffer => ({ state: 'nie' });
