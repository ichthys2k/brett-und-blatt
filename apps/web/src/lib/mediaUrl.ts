/*
 * Adressen für Medien aus Fremdpaketen (WEB-S-7): Ein SVG kann Skripte tragen. Als `blob:`-Adresse hätte es den Ursprung der App, wenn jemand
 * die Adresse als Seite öffnet; als `data:`-Adresse bekommt es einen undurchsichtigen Ursprung und kommt nicht an den Speicher der App.
 * In einem `<img>` läuft ohnehin kein Skript. Alles andere bleibt `blob:` (spart Speicher bei Ton und großen Bildern).
 */
function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Anzeige-Adresse für Mediendaten; `revokeObjectURL` darf auch für `data:`-Adressen aufgerufen werden (wirkungslos). */
export function mediaUrl(bytes: Uint8Array, type: string): string {
  if (type === 'image/svg+xml') return `data:image/svg+xml;base64,${toBase64(bytes)}`;
  return URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
}
