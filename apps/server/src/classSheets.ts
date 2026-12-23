/*
 * Abgaben zum digitalen Arbeitsblatt im Speicher der Klasse (#2247, Weg C): Berechtigungen und Buchführung stehen in
 * `packages/online/src/classroom.ts`, hier nur die Speichereinträge. Jede Abgabe ist ein eigener Eintrag mit dem vom Browser für
 * die Leitung verschlüsselten Block; der Server kann ihn nicht öffnen. Ohne Durable Object testbar (`test/classSheets.test.ts`).
 * Den Schalter `blatt-abgabe` prüft vorher `classFeatureBlocked`.
 */
import { addClassSheet, mayDissolve, pruneClassSheets, removeClassSheet, sheetStorageKey, submitClassSheet, withdrawClassSheet, type ClassState, type Outcome } from '@brett-und-blatt/online';

export interface SheetStorage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(keys: string[]): Promise<unknown>;
}

/** Durable Objects löschen höchstens 128 Schlüssel je Aufruf. */
async function drop(storage: SheetStorage, keys: string[]): Promise<void> {
  for (let i = 0; i < keys.length; i += 128) await storage.delete(keys.slice(i, i + 128));
}

export async function sweepClassSheets(state: ClassState, storage: SheetStorage, now: number): Promise<void> {
  const keys = pruneClassSheets(state, now);
  if (keys.length === 0) return;
  await drop(storage, keys);
  await storage.put('class', state);
}

export async function classSheetChange(state: ClassState, body: Record<string, unknown>, storage: SheetStorage, now: number): Promise<Outcome> {
  const { token, id } = body;
  if (body.action === 'sheetAdd') return addClassSheet(state, token, { name: body.name, key: body.key, version: body.version }, now);
  if (body.action === 'sheetSubmit') {
    const result = submitClassSheet(state, token, id, body.blob, now);
    if ('error' in result) return result;
    await storage.put(result.storageKey, { at: now, blob: body.blob as string });
    return { ok: true };
  }
  const result = body.action === 'sheetRemove' ? removeClassSheet(state, token, id) : withdrawClassSheet(state, token, id);
  if ('error' in result) return result;
  await drop(storage, result.drop);
  return { ok: true };
}

/** Nur die Leitung bekommt die verschlüsselten Abgaben eines Blatts, ohne Zeitpunkte. */
export async function classSheetAnswers(state: ClassState, body: Record<string, unknown>, storage: SheetStorage): Promise<{ status: number; value: Record<string, unknown> }> {
  if (!mayDissolve(state, body.token)) return { status: 403, value: { error: 'Das darf nur die Leitung.' } };
  const sheet = state.sheets?.find((s) => s.id === body.id);
  if (!sheet) return { status: 404, value: { error: 'Dieses Blatt gibt es nicht.' } };
  const submissions: { id: string; blob: string }[] = [];
  for (const member of Object.keys(sheet.done ?? {})) {
    const stored = await storage.get<{ blob: string }>(sheetStorageKey(sheet.id, member));
    if (stored) submissions.push({ id: member, blob: stored.blob });
  }
  return { status: 200, value: { submissions } };
}
