import { WELT_ID, WELT_SEED } from '@brett-und-blatt/world-mutschelbach';
import { istLeer, lesenAusText, schreiben, type Gelesen, type WeltBau } from '@brett-und-blatt/weltbau';
import { GAME_SERVER } from './server';

/*
 * Standardstadt von Mutschelbach (#2116): der vom Betreiber im Welt-Editor veröffentlichte Bau, den alle in der Mehrspieler-Welt sehen.
 * Er liegt im Klartext auf dem Server (`/welt-standard/mutschelbach`, ohne Personenbezug); Lesen darf jede Seite der eigenen Web-App, Schreiben nur der
 * Betreiber-Schlüssel (`OPERATOR_KEY`), den der Editor einmal abfragt und nie speichert. Gelesene Daten gehen durch `lesen` wie jede fremde Datei.
 */

const URL_STANDARD = (): string => `${GAME_SERVER}/welt-standard/mutschelbach`;

/** Der veröffentlichte Stand; `null`, wenn es keinen gibt oder der Server nicht erreichbar ist. */
export async function holeStandardBau(): Promise<Gelesen | null> {
  if (!GAME_SERVER) return null;
  try {
    const response = await fetch(URL_STANDARD());
    if (!response.ok) return null;
    const r = lesenAusText(await response.text(), WELT_ID, WELT_SEED);
    return istLeer(r.doc) ? null : r;
  } catch {
    return null;
  }
}

export type VeroeffentlichenErgebnis = 'ok' | 'schluessel' | 'gross' | 'fehler';

async function betreiberAufruf(schluessel: string, method: 'PUT' | 'DELETE', body?: string): Promise<VeroeffentlichenErgebnis> {
  if (!GAME_SERVER) return 'fehler';
  try {
    const response = await fetch(URL_STANDARD(), { method, headers: { Authorization: `Bearer ${schluessel.trim()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body } : {}) });
    if (response.ok) return 'ok';
    if (response.status === 401 || response.status === 404) return 'schluessel';
    if (response.status === 413) return 'gross';
    return 'fehler';
  } catch {
    return 'fehler';
  }
}

export function veroeffentlicheStandardBau(doc: WeltBau, schluessel: string): Promise<VeroeffentlichenErgebnis> {
  const text = schreiben(doc);
  return text === null ? Promise.resolve('gross') : betreiberAufruf(schluessel, 'PUT', text);
}

export const zieheStandardBauZurueck = (schluessel: string): Promise<VeroeffentlichenErgebnis> => betreiberAufruf(schluessel, 'DELETE');
