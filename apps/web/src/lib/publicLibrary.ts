import { APKG_MAX_BYTES, isBlockedText, learnItemsOf, withoutScheduling, type ApkgData } from '@brett-und-blatt/engine';
import { PUBLIC_LICENSE, PUBLIC_PACK_MAX_BYTES, type PublicListing, type PublicStatus } from '@brett-und-blatt/online';
import { exportApkg, importApkg } from './ankiPackage';
import { loadPack, savePack } from './ankiStore';
import { addPackToClass } from './classLearning';
import { downloadFile, safeFileName } from './download';
import { GAME_SERVER } from './server';
import { storage } from './storage';

/*
 * Öffentliche Lernpakete-Bibliothek (#1144): finden, ansehen, holen, einreichen. Die Pakete liegen dort unverschlüsselt und sind
 * erst nach der Freigabe durch den Betreiber sichtbar.
 */

export type OwnPublicPack = PublicListing & { status: PublicStatus; reason?: string };
export type OperatorPublicPack = PublicListing & { status: PublicStatus; school: string };

const NO_SERVER = 'Es gibt gerade keinen Spieleserver.';
const NO_CONNECTION = 'Keine Verbindung zum Spieleserver.';

async function call(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!GAME_SERVER) throw new Error(NO_SERVER);
  let response: Response;
  try {
    response = await fetch(`${GAME_SERVER}/bibliothek`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, token: storage.deviceToken() }) });
  } catch {
    throw new Error(NO_CONNECTION);
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new Error(data.error === 'rate' ? 'Zu viele Versuche. Bitte später noch einmal.' : typeof data.error === 'string' ? data.error : 'Das hat nicht geklappt.');
  return data;
}

export async function listPublicPacks(): Promise<PublicListing[]> {
  if (!GAME_SERVER) throw new Error(NO_SERVER);
  const response = await fetch(`${GAME_SERVER}/bibliothek`).catch(() => null);
  if (!response?.ok) throw new Error(NO_CONNECTION);
  return ((await response.json()) as { packs?: PublicListing[] }).packs ?? [];
}

export const ownPublicPacksFromServer = async (): Promise<OwnPublicPack[]> => ((await call({ action: 'mine' })).packs as OwnPublicPack[] | undefined) ?? [];
export const withdrawPublicPack = async (id: string): Promise<void> => void (await call({ action: 'withdraw', id }));

/** Das Paket einer Bibliothekskarte; mit `operatorKey` auch Wartendes. */
export async function fetchPublicFile(id: string, operatorKey?: string): Promise<Uint8Array> {
  if (!GAME_SERVER) throw new Error(NO_SERVER);
  const path = operatorKey ? `betreiber/bibliothek/${id}/datei` : `bibliothek/${id}/datei`;
  const response = await fetch(`${GAME_SERVER}/${path}`, operatorKey ? { headers: { Authorization: `Bearer ${operatorKey}` } } : {}).catch(() => null);
  if (!response) throw new Error(NO_CONNECTION);
  if (!response.ok) throw new Error(response.status === 404 ? 'Das Paket gibt es nicht mehr.' : 'Das Paket ließ sich nicht laden.');
  // Größe schon vor dem Lesen prüfen, damit ein falsch begrenzender Server den Tab nicht füllt (WEB-K-9).
  if (Number(response.headers.get('content-length') ?? 0) > APKG_MAX_BYTES + 4096) throw new Error('Das Paket ist zu groß.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > APKG_MAX_BYTES + 4096) throw new Error('Das Paket ist zu groß.');
  return bytes;
}

const plain = (html: string): string => html.replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, '[$1]').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export interface PackPreview {
  notes: { front: string; back: string; flagged: boolean }[];
  total: number;
  flagged: number;
  media: { name: string; bytes: Uint8Array }[];
  mediaCount: number;
}

/** Was in einem Paket steht, als reiner Text; auffällige Wörter werden markiert. */
export function previewOf(data: Pick<ApkgData, 'collection' | 'media'>, max = 30): PackPreview {
  const all = data.collection.notes.map((n) => {
    const fields = n.fields.map(plain).filter(Boolean);
    return { front: fields[0] ?? '', back: fields.slice(1).join(' · '), flagged: fields.some(isBlockedText) };
  });
  // Markiertes zuerst, damit niemand es übersieht.
  const notes = [...all.filter((n) => n.flagged), ...all.filter((n) => !n.flagged)].slice(0, max);
  const images = [...data.media].filter(([name]) => /\.(png|jpe?g|webp|gif)$/i.test(name));
  return { notes, total: all.length, flagged: all.filter((n) => n.flagged).length, media: images.slice(0, 12).map(([name, bytes]) => ({ name, bytes })), mediaCount: data.media.size };
}

export const loadPublicPreview = async (id: string, operatorKey?: string, max?: number): Promise<PackPreview> => previewOf(await importApkg(await fetchPublicFile(id, operatorKey)), max);

/** In die eigenen Pakete holen (der Lernstand beginnt neu). */
export async function adoptPublicPack(pack: Pick<PublicListing, 'id' | 'name'>): Promise<string> {
  const data = await importApkg(await fetchPublicFile(pack.id));
  return savePack(pack.name, withoutScheduling(data));
}

export async function downloadPublicPack(pack: Pick<PublicListing, 'id' | 'name'>): Promise<void> {
  downloadFile(`${safeFileName(pack.name)}.apkg`, (await fetchPublicFile(pack.id)) as BlobPart, 'application/octet-stream');
}

/** In eine eigene Klasse: erst in die eigenen Pakete, dann wie jedes Paket verschlüsselt in die Klasse. */
export async function publicPackToClass(pack: Pick<PublicListing, 'id' | 'name'>, classCode: string): Promise<void> {
  const local = await adoptPublicPack(pack);
  const result = await addPackToClass(classCode, local, pack.name);
  if (!result.ok) throw new Error(result.error);
}

export interface PublicSubmitInput {
  localId: string;
  school: string;
  name: string;
  subject: string;
  level: string;
  topic: string;
  author: string;
  confirmed: boolean;
}

/** Ein eigenes Anki-Paket einreichen: Angaben prüft der Server, dann geht die Datei hoch (ohne Lernstand). */
export async function submitToPublicLibrary(input: PublicSubmitInput): Promise<void> {
  const stored = await loadPack(input.localId);
  if (!stored) throw new Error('Das Paket gibt es nicht mehr.');
  const bytes = await exportApkg({ collection: stored.pack.collection, media: stored.media, conf: stored.pack.conf, dconf: stored.pack.dconf }, { scheduling: false, media: true });
  if (bytes.length > PUBLIC_PACK_MAX_BYTES) throw new Error(`Das Paket ist zu groß (höchstens ${PUBLIC_PACK_MAX_BYTES / 1024 / 1024} MB).`);
  const kinds = [...new Set(learnItemsOf(stored.pack.collection).map((i) => i.kind))];
  const { id } = (await call({
    action: 'submit',
    school: input.school,
    name: input.name,
    subject: input.subject,
    level: input.level,
    topic: input.topic,
    author: input.author,
    kinds,
    cards: stored.pack.collection.notes.length,
    license: input.confirmed ? PUBLIC_LICENSE : '',
  })) as { id: string };
  const response = await fetch(`${GAME_SERVER}/bibliothek/${id}/datei`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${storage.deviceToken()}` }, body: bytes as BodyInit }).catch(() => null);
  if (!response?.ok) {
    await withdrawPublicPack(id).catch(() => undefined);
    throw new Error('Die Datei ließ sich nicht hochladen. Bitte noch einmal versuchen.');
  }
}
