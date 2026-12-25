/**
 * Datei zu einer Einreichung der öffentlichen Bibliothek (#1144) ablegen: erst prüfen, dann schreiben, und je Einreichung
 * nur ein Hochladen zugleich. Unter dem endgültigen Schlüssel landet so nur eine geprüfte Datei, und ein zweites Hochladen
 * rührt die erste nicht an.
 */
export interface UploadStore {
  mayUpload(): Promise<boolean>;
  put(data: ArrayBuffer): Promise<unknown>;
  /** Vermerkt die Datei an der Einreichung; `false`, wenn es die Einreichung so nicht mehr gibt. */
  markUploaded(size: number): Promise<boolean>;
  delete(): Promise<unknown>;
}

export type UploadResult = 'ok' | 'invalid' | 'denied';

/** `.apkg` ist eine ZIP-Datei und hat genau die angekündigte Größe. */
export function isPackFile(data: ArrayBuffer, announced: number): boolean {
  const magic = new Uint8Array(data, 0, Math.min(2, data.byteLength));
  return data.byteLength === announced && magic[0] === 0x50 && magic[1] === 0x4b;
}

export async function storePackFile(store: UploadStore, inFlight: Set<string>, id: string, data: ArrayBuffer, announced: number): Promise<UploadResult> {
  if (!isPackFile(data, announced)) return 'invalid';
  if (inFlight.has(id)) return 'denied';
  inFlight.add(id);
  try {
    if (!(await store.mayUpload())) return 'denied';
    await store.put(data);
    if (await store.markUploaded(data.byteLength)) return 'ok';
    await store.delete();
    return 'denied';
  } finally {
    inFlight.delete(id);
  }
}
