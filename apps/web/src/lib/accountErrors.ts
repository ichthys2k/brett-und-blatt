/*
 * Verständliche Meldungen nach einer gescheiterten Konto-Anmeldung (#731). Der Spieleserver schickt `fehler` (unsere Art)
 * und `grund` (kurzer Fehlercode des Anbieters, z. B. `invalid_client AADSTS7000215`). Schüler sollen keinen rohen Code
 * lesen müssen; der Code steht nur klein dahinter, damit die Lehrkraft oder der Betreiber ihn nachschlagen kann.
 */

const BASE: Record<string, string> = {
  abgelaufen: 'Die Anmeldung ist abgelaufen. Bitte noch einmal anmelden.',
  abgebrochen: 'Die Anmeldung wurde abgebrochen.',
  anmeldung: 'Die Anmeldung beim Anbieter ist fehlgeschlagen. Bitte noch einmal versuchen.',
  'nicht-eingerichtet': 'Die Anmeldung mit diesem Anbieter ist auf dem Spieleserver noch nicht eingerichtet.',
};

/** Die Schule (der Mandant) muss Brett & Blatt erst freigeben, oder der Mensch darf Apps nicht selbst zulassen. */
const CONSENT = /consent_required|interaction_required|AADSTS65001|AADSTS90094|AADSTS90095|AADSTS50105|AADSTS900941/;
/** Brett & Blatt ist beim Anbieter falsch oder nicht mehr gültig eingerichtet (Geheimnis falsch, abgelaufen, App gelöscht). */
const SETUP = /invalid_client|unauthorized_client|AADSTS7000215|AADSTS7000222|AADSTS700016|AADSTS50011/;
/** Der Mensch hat selbst abgebrochen oder abgelehnt. */
const DENIED = /access_denied|AADSTS65004/;

export const ACCOUNT_CONSENT_TEXT = 'Deine Schule muss Brett & Blatt erst freigeben. Frag deine Lehrkraft.';
export const ACCOUNT_SETUP_TEXT = 'Die Anmeldung ist bei Brett & Blatt gerade falsch eingerichtet. Bitte sag der Lehrkraft oder dem Betreiber Bescheid.';

/** Meldung für `fehler` und `grund` aus der Rücksprungadresse; `null`, wenn es keinen Fehler gab. */
export function accountErrorText(error: string | undefined, reason: string | undefined): string | null {
  if (!error) return null;
  const code = reason?.trim() ?? '';
  const suffix = code ? ` (Code: ${code})` : '';
  if (code && CONSENT.test(code)) return `${ACCOUNT_CONSENT_TEXT}${suffix}`;
  if (code && SETUP.test(code)) return `${ACCOUNT_SETUP_TEXT}${suffix}`;
  if (code && DENIED.test(code)) return `${BASE.abgebrochen}${suffix}`;
  return `${BASE[error] ?? 'Die Anmeldung ist fehlgeschlagen.'}${suffix}`;
}
