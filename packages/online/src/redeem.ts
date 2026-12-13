/*
 * Backzeit-Gutscheine aus den Hausaufträgen (Plan `docs/spiele/hausauftraege-backzeit.md`): Home Assistant erzeugt für
 * erledigte Aufgaben einen Code mit einer Unterschrift (HMAC-SHA256 mit einem Schlüssel, den nur Home Assistant und der
 * Spieleserver kennen). Der Server prüft die Unterschrift und merkt sich jede Gutschein-Kennung, damit jeder Code nur
 * einmal gilt. Der Browser kennt den Schlüssel nie; er prüft nur die Form des Codes und bucht nach der Zusage des Servers.
 *
 * Form: `b1.<Minuten>.<Kennung>.<Unterschrift>`
 *   - `b1`: Fassung (Backzeit, Fassung 1)
 *   - Minuten: ganze Zahl von 1 bis `REDEEM_MAX_MINUTES`, ohne führende Null
 *   - Kennung: 16 Hex-Zeichen (64 Bit Zufall aus Home Assistant)
 *   - Unterschrift: die ersten 32 Hex-Zeichen (128 Bit) von HMAC-SHA256(Schlüssel, `REDEEM_DOMAIN` + `b1.<Minuten>.<Kennung>`)
 * Der Schlüssel sind 32 zufällige Bytes, geschrieben als 64 Hex-Zeichen.
 *
 * Keine Verfallsfrist, keine Bindung an einen Pass, keine Namen: Der Code sagt nur „so viele Minuten Backzeit“.
 */

export const REDEEM_VERSION = 'b1';
/** Trennt diese Unterschriften von allen anderen, die derselbe Schlüssel je machen könnte. */
export const REDEEM_DOMAIN = 'brett-und-blatt:backzeit:';
/** Höchstens so viel Backzeit je Gutschein (Minuten); die Tagesration in Brezelbach beträgt 180 Minuten. */
export const REDEEM_MAX_MINUTES = 60;
const MAC_HEX = 32;

export interface RedeemCode {
  version: typeof REDEEM_VERSION;
  minutes: number;
  /** Kennung des Gutscheins (16 Hex-Zeichen); der Server merkt sie sich nach dem Einlösen. */
  id: string;
  mac: string;
  /** Der unterschriebene Teil ohne Domäne: `b1.<Minuten>.<Kennung>`. */
  signed: string;
}

const CODE_PATTERN = /^b1\.([1-9][0-9]{0,2})\.([0-9a-f]{16})\.([0-9a-f]{32})$/;

/**
 * Liest einen Code (auch aus einem ganzen Link `…#/einloesen/<Code>`, mit Leerzeichen oder Großbuchstaben).
 * Prüft nur die Form, nicht die Unterschrift. `null`, wenn es kein Gutschein-Code ist.
 */
export function parseRedeemCode(input: string): RedeemCode | null {
  let text = String(input ?? '').trim();
  const marker = text.lastIndexOf('einloesen/');
  if (marker >= 0) text = text.slice(marker + 'einloesen/'.length);
  try {
    text = decodeURIComponent(text);
  } catch {
    return null;
  }
  text = text.replace(/\s+/g, '').toLowerCase();
  if (text.length > 80) return null;
  const match = CODE_PATTERN.exec(text);
  if (!match) return null;
  const minutes = Number(match[1]);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > REDEEM_MAX_MINUTES) return null;
  const id = match[2]!;
  return { version: REDEEM_VERSION, minutes, id, mac: match[3]!, signed: `${REDEEM_VERSION}.${minutes}.${id}` };
}

const enc = new TextEncoder();

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Ist das ein brauchbarer Schlüssel (64 Hex-Zeichen = 32 Bytes)? */
export function validRedeemKey(key: string | undefined | null): key is string {
  return typeof key === 'string' && /^[0-9a-f]{64}$/i.test(key.trim());
}

/** HMAC-SHA256 über `REDEEM_DOMAIN + signed`, gekürzt auf 32 Hex-Zeichen. */
export async function redeemMac(keyHex: string, signed: string): Promise<string> {
  if (!validRedeemKey(keyHex)) throw new Error('Ungültiger Gutschein-Schlüssel');
  const key = await crypto.subtle.importKey('raw', hexToBytes(keyHex.trim().toLowerCase()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(REDEEM_DOMAIN + signed)));
  return bytesToHex(sig).slice(0, MAC_HEX);
}

/** Vergleich ohne Zeitunterschied (gleich lange Hex-Zeichenketten). */
function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Prüft die Unterschrift eines gelesenen Codes. Nur auf dem Server aufrufen – dort liegt der Schlüssel. */
export async function verifyRedeemCode(code: RedeemCode, keyHex: string): Promise<boolean> {
  if (!validRedeemKey(keyHex)) return false;
  return sameHex(await redeemMac(keyHex, code.signed), code.mac);
}

/**
 * Erzeugt einen Code – nur für Tests und als Gegenstück zum Referenzskript für Home Assistant
 * (`scripts/hausauftraege/einloese_code.py`). In der App wird nie ein Code erzeugt.
 */
export async function makeRedeemCode(keyHex: string, minutes: number, id: string): Promise<string> {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > REDEEM_MAX_MINUTES) throw new Error('Minuten außerhalb des erlaubten Bereichs');
  if (!/^[0-9a-f]{16}$/.test(id)) throw new Error('Kennung muss aus 16 Hex-Zeichen bestehen');
  const signed = `${REDEEM_VERSION}.${minutes}.${id}`;
  return `${signed}.${await redeemMac(keyHex, signed)}`;
}

/*
 * Einmal einlösen: Der Server merkt sich je Kennung, wann sie eingelöst wurde, und den Hash eines zufälligen
 * Quittungs-Werts (`claim`), den das einlösende Gerät mitschickt. Fragt dasselbe Gerät nach einem Absturz noch einmal
 * mit demselben Quittungs-Wert, bekommt es die Zusage erneut (`again`) – jedes andere Gerät hört „schon eingelöst“.
 * Der Quittungs-Wert ist Zufall und verrät weder Pass noch Gerät.
 */

export interface RedeemEntry {
  /** Zeitpunkt des Einlösens (ms). */
  at: number;
  /** SHA-256 (Hex) des Quittungs-Werts. */
  claim: string;
}

export type RedeemOutcome = 'ok' | 'again' | 'used';

/** Ist das ein brauchbarer Quittungs-Wert (32 Hex-Zeichen Zufall)? */
export function validClaim(claim: unknown): claim is string {
  return typeof claim === 'string' && /^[0-9a-f]{32}$/.test(claim);
}

export async function claimHash(claim: string): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`quittung:${claim}`))));
}

/** Entscheidung für eine Kennung: neu → `ok` (und merken), gleiche Quittung → `again`, sonst `used`. Rein. */
export function decideRedeem(existing: RedeemEntry | undefined, hashedClaim: string): RedeemOutcome {
  if (!existing) return 'ok';
  return sameHex(existing.claim, hashedClaim) ? 'again' : 'used';
}

/** Antwort des Servers auf `POST /einloesen`. */
export type RedeemReply = { ok: true; minutes: number; id: string; again?: true } | { ok: false; error: 'aus' | 'invalid' | 'used' | 'rate' | 'body' | 'origin' };
