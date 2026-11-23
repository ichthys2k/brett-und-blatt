/*
 * Der Spielercode läuft als Schlüssel aus (#737, Plan `docs/spiele/pass-anmeldung.md`, Abschnitt 11): Neue Pässe bekommen
 * keinen mehr; vorhandene öffnen noch drei Monate (Entscheidung Cornelius, 23.11.2026), danach nimmt die App keine
 * Spielercodes mehr an. Rettungskarte, QR-Code, Klasse, Konto und Passkey bleiben.
 */

/** Stichtag: ab dem 23.2.2027 (00:00 Uhr deutscher Zeit) öffnet ein Spielercode nichts mehr. */
export const PLAYER_CODE_SUNSET = Date.UTC(2027, 1, 22, 23, 0, 0);

export const PLAYER_CODE_SUNSET_LABEL = '23.2.2027';

/** Nimmt die App Spielercodes noch an? */
export const playerCodeAccepted = (now: number = Date.now()): boolean => now < PLAYER_CODE_SUNSET;

export const PLAYER_CODE_GONE = `Spielercodes gelten seit dem ${PLAYER_CODE_SUNSET_LABEL} nicht mehr. Hol deinen Pass mit dem QR-Code von einem anderen Gerät, mit deiner Rettungs- oder Klassenkarte, über deine Klasse oder mit deinem Konto.`;
