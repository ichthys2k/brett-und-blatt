/**
 * QR-Code mit der Kamera lesen (#394): bevorzugt der `BarcodeDetector` des Browsers (Chrome/Android, Edge, macOS).
 * Wo er fehlt (Chrome am Linux-Desktop, Firefox, Safari), liest die kleine Bibliothek jsQR die Bilder (#816), erst bei
 * Bedarf nachgeladen. Das Bild verlässt das Gerät nie.
 */
interface DetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (options?: { formats: string[] }) => DetectorLike;

function detectorClass(): DetectorCtor | null {
  const ctor = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  return typeof ctor === 'function' ? ctor : null;
}

/** Hat dieser Browser eine Kamera-Schnittstelle? (Lesen kann er dann selbst oder mit jsQR.) */
export function scanSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
}

/** Leser für einzelne Bilder: der eingebaute `BarcodeDetector` oder jsQR über eine Zeichenfläche. */
async function frameReader(): Promise<(video: HTMLVideoElement) => Promise<string[]>> {
  const Detector = detectorClass();
  if (Detector) {
    try {
      const formats = (await (Detector as unknown as { getSupportedFormats?: () => Promise<string[]> }).getSupportedFormats?.()) ?? ['qr_code'];
      if (formats.includes('qr_code')) {
        const detector = new Detector({ formats: ['qr_code'] });
        return async (video) => (await detector.detect(video)).map((hit) => hit.rawValue);
      }
    } catch {
      // weiter mit jsQR
    }
  }
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!context || width === 0 || height === 0) return [];
    // Höchstens 640 px breit: reicht für eine Karte vor der Kamera und hält jedes Bild schnell.
    const scale = Math.min(1, 640 / width);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const hit = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
    return hit ? [hit.data] : [];
  };
}

/** Nimmt aus dem gelesenen Text einen Raum-Link oder Code; alles andere wird verworfen. */
export function roomTextFromQr(raw: string): string | null {
  const text = raw.trim();
  if (text.length === 0 || text.length > 300) return null;
  return /#\/raum\/[^/?#\s]+/.test(text) ? text : null;
}

/** Für „Mit Code beitreten“: auch Party- und Turnier-Links. */
export function joinTextFromQr(raw: string): string | null {
  const text = raw.trim();
  if (text.length === 0 || text.length > 300) return null;
  return /#\/(raum|party|turnier)\/[^/?#\s]+/.test(text) ? text : null;
}

export interface Scan {
  stop(): void;
}

/**
 * Startet die Kamera im `video`-Element und ruft `onFound` beim ersten passenden QR-Code (Standard: Raum-Link; `accept`
 * wählt anderes, z. B. Kopplungscodes #732); Fehler (z. B. Kamera verweigert) gehen an `onError`.
 */
export async function startScan(video: HTMLVideoElement, onFound: (text: string) => void, onError: (message: string) => void, accept: (raw: string) => string | null = roomTextFromQr): Promise<Scan> {
  let stream: MediaStream | null = null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    for (const track of stream?.getTracks() ?? []) track.stop();
    video.srcObject = null;
  };
  if (!scanSupported()) {
    onError('Dieser Browser kommt nicht an die Kamera. Öffne die Kamera-App deines Handys und halte sie auf den Code.');
    return { stop };
  }
  try {
    // Am Rechner gibt es meist nur die Webcam; `ideal` nimmt sie dann trotzdem.
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch {
    onError('Die Kamera ist nicht freigegeben.');
    return { stop };
  }
  video.srcObject = stream;
  await video.play().catch(() => {});
  if (stopped) return { stop };
  let read: (video: HTMLVideoElement) => Promise<string[]>;
  try {
    read = await frameReader();
  } catch {
    stop();
    onError('Der QR-Leser ließ sich nicht laden. Bitte die Seite neu laden.');
    return { stop };
  }
  const tick = async () => {
    if (stopped) return;
    try {
      for (const raw of await read(video)) {
        const text = accept(raw);
        if (text) {
          stop();
          onFound(text);
          return;
        }
      }
    } catch {
      // einzelne Bilder dürfen scheitern
    }
    window.setTimeout(tick, 250);
  };
  void tick();
  return { stop };
}
