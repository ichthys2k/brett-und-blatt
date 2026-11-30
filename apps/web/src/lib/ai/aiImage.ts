/*
 * Foto als Vorlage für die KI-Erstellung (#1054, Vorhaben #1051). Das Bild wird im Browser verkleinert und über ein Canvas neu
 * als JPEG kodiert. Dabei fallen alle Metadaten weg (EXIF mit Ort, Gerät und Zeit, XMP, Kommentare): Das Canvas kennt nur die
 * Bildpunkte. Die Drehung aus dem EXIF wird vorher angewandt, damit das Bild aufrecht ankommt.
 */

/** Längste Seite in Pixeln: reicht für lesbare Tafelbilder und Arbeitsblätter, hält die Anfrage klein. */
export const AI_IMAGE_MAX_SIDE = 1600;
/** Größte Datei, die angenommen wird (vor dem Verkleinern). */
export const AI_IMAGE_MAX_BYTES = 25 * 1024 * 1024;
const QUALITY = 0.85;

export interface AiImage {
  mediaType: 'image/jpeg';
  /** Base64 ohne Präfix. */
  data: string;
  width: number;
  height: number;
  bytes: number;
}

/** Zielgröße: längste Seite höchstens `max`, Seitenverhältnis bleibt, nie vergrößern. */
export function fitSize(width: number, height: number, max = AI_IMAGE_MAX_SIDE): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Enthält ein JPEG Metadaten-Segmente (APP1 mit EXIF oder XMP, APP13 mit IPTC, COM-Kommentar)? Liest nur die Segmentköpfe bis zum
 * Bildbeginn. Für den Test und als Sicherung nach dem Neukodieren.
 */
export function jpegHasMetadata(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return false;
    const marker = bytes[i + 1]!;
    if (marker === 0xda || marker === 0xd9) return false; // Bilddaten beginnen bzw. Ende
    const length = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) return true;
    i += 2 + length;
  }
  return false;
}

const toBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

/** Bereitet eine gewählte Datei auf; wirft einen Fehler mit deutschem Text. */
export async function prepareAiImage(file: Blob): Promise<AiImage> {
  if (file.size > AI_IMAGE_MAX_BYTES) throw new Error('Das Bild ist zu groß (höchstens 25 MB).');
  if (file.type && !file.type.startsWith('image/')) throw new Error('Bitte ein Foto oder Bild wählen.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Dieses Bildformat kann der Browser nicht öffnen. Bitte ein JPEG oder PNG wählen (am iPhone: Kamera auf „Maximale Kompatibilität“).');
  }
  const size = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Das Bild ließ sich nicht verarbeiten.');
  // Weißer Grund, damit durchsichtige PNGs nicht schwarz werden.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob) throw new Error('Das Bild ließ sich nicht verarbeiten.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (jpegHasMetadata(bytes)) throw new Error('Das Bild enthält noch Metadaten und wird deshalb nicht gesendet.');
  return { mediaType: 'image/jpeg', data: toBase64(bytes), width: size.width, height: size.height, bytes: bytes.length };
}
