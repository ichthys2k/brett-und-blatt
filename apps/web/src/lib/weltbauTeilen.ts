import { WELT_ID, WELT_SEED } from '@brett-und-blatt/world-mutschelbach';
import { lesenAusText, schreiben, type Gelesen, type WeltBau } from '@brett-und-blatt/weltbau';
import { KEY_PATTERN, openBytes, sealBytes, shareId } from './passShareCore';
import { GAME_SERVER } from './server';

/*
 * Einen Bau aus dem Welt-Editor per Link teilen (#2116, E4): Das Änderungsdokument wird im Browser mit einem Zufallsschlüssel verschlüsselt und
 * als eine Datei unter `/pakete/<Kennung>` abgelegt (dieselbe Ablage wie bei geteilten Lernpaketen: der Server sieht nur Datensalat). Der Schlüssel
 * steht nur im Link hinter dem `?k=`, das Schreibgeheimnis bleibt auf diesem Gerät (nicht im Pass, nicht synchronisiert). Wer den Link hat, kann den Bau
 * ansehen und als eigenen laden; nur das Gerät des Teilenden kann ihn ersetzen oder löschen. Nach einem Jahr ohne Abruf löscht ihn der Server.
 */

const KEY = `brett-und-blatt:weltbau:teilen:${WELT_ID}`;

interface Eintrag {
  key: string;
  secret: string;
  at: number;
}

const zufall = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

function laden(): Eintrag | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Eintrag> | null;
    return v && typeof v.key === 'string' && KEY_PATTERN.test(v.key) && typeof v.secret === 'string' && v.secret.length > 0 && v.secret.length < 200 ? { key: v.key, secret: v.secret, at: Number(v.at) || 0 } : null;
  } catch {
    return null;
  }
}

export const weltbauLink = (key: string): string => `${window.location.origin}${window.location.pathname}#/mutschelbach/bauen?k=${key}`;

/** Der Link, wenn der eigene Bau gerade geteilt wird. */
export const aktuellerWeltbauLink = (): string | null => {
  const e = laden();
  return e ? weltbauLink(e.key) : null;
};

/** Legt den Bau ab (oder ersetzt den Stand); der Link bleibt bei erneutem Teilen gleich. */
export async function teileWeltbau(doc: WeltBau): Promise<string> {
  if (!GAME_SERVER) throw new Error('server');
  const text = schreiben(doc);
  if (text === null) throw new Error('gross');
  const e: Eintrag = { key: laden()?.key ?? zufall(), secret: laden()?.secret ?? zufall(), at: Date.now() };
  const response = await fetch(`${GAME_SERVER}/pakete/${await shareId(e.key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Geheimnis': e.secret },
    body: (await sealBytes(e.key, new TextEncoder().encode(text))) as BodyInit,
  });
  if (!response.ok) throw new Error(`server ${response.status}`);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(e));
  } catch {
    /* ohne Speicher gilt der Link nur, solange der Server ihn hält; Ersetzen und Löschen gehen dann nicht mehr */
  }
  return weltbauLink(e.key);
}

export async function beendeWeltbauTeilen(): Promise<void> {
  const e = laden();
  if (!e || !GAME_SERVER) return;
  const response = await fetch(`${GAME_SERVER}/pakete/${await shareId(e.key)}/loeschen`, { method: 'POST', headers: { 'X-Geheimnis': e.secret } });
  if (!response.ok && response.status !== 404) throw new Error(`server ${response.status}`);
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nichts zu tun */
  }
}

/** Ruft einen geteilten Bau ab; `lesen` bereinigt ihn wie jede fremde Datei. */
export async function holeGeteiltenWeltbau(key: string): Promise<Gelesen | 'missing' | 'error'> {
  if (!KEY_PATTERN.test(key) || !GAME_SERVER) return 'missing';
  try {
    const response = await fetch(`${GAME_SERVER}/pakete/${await shareId(key)}`);
    if (response.status === 404) return 'missing';
    if (!response.ok) return 'error';
    const body = new Uint8Array(await response.arrayBuffer());
    if (body.length > 2_000_000) return 'error';
    const plain = await openBytes(key, body);
    return plain ? lesenAusText(new TextDecoder().decode(plain), WELT_ID, WELT_SEED) : 'error';
  } catch {
    return 'error';
  }
}
