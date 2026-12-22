/**
 * Bild zur Lernfrage (#2216): erzeugte Zeichnung, Bilddatei oder Emoji auf einer Tafel über dem Tisch. Was gezeigt wird,
 * entscheidet `questionFigureOf` (figure-of.ts).
 */
import { figureSvg, isTextImage, prepareFigure, zoneAnchors } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { useEffect, useState } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { questionFigureOf } from './figure-of';
import { TABLE_CENTER } from './Tavern';

/** Längste Kante der Leinwand in Pixeln und der Tafel in Metern. */
const PIXELS = 1024;
const SIZE = 0.24;

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bild nicht geladen'));
    img.src = src;
  });
}

async function paint(image: string, zones: string | undefined): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  if (isTextImage(image)) {
    canvas.width = PIXELS;
    canvas.height = PIXELS / 4;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = '160px system-ui, "Noto Color Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1f2328';
    ctx.fillText(image, canvas.width / 2, canvas.height / 2, canvas.width - 40);
    return canvas;
  }
  let src = `${import.meta.env.BASE_URL}kompendium/bilder/${image}`;
  if (image.startsWith('figur:')) {
    await prepareFigure(image);
    const svg = figureSvg(image, { standalone: true });
    if (!svg) throw new Error('Keine Zeichnung');
    src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
  const img = await load(src);
  const scale = PIXELS / Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
  canvas.width = Math.round((img.naturalWidth || 1) * scale);
  canvas.height = Math.round((img.naturalHeight || 1) * scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  if (zones) {
    ctx.font = '600 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [n, [x, y]] of Object.entries(zoneAnchors(zones))) {
      ctx.beginPath();
      ctx.arc(x * canvas.width, y * canvas.height, 30, 0, Math.PI * 2);
      ctx.fillStyle = '#3f2a18';
      ctx.fill();
      ctx.fillStyle = '#f6ead2';
      ctx.fillText(n, x * canvas.width, y * canvas.height);
    }
  }
  return canvas;
}

export function QuestionFigure({ game }: { game: GameMessage }) {
  const figure = questionFigureOf(game);
  const image = figure?.image;
  const zones = figure?.zones;
  const [shown, setShown] = useState<{ texture: CanvasTexture; width: number; height: number } | null>(null);
  useEffect(() => {
    let alive = true;
    let texture: CanvasTexture | null = null;
    setShown(null);
    if (image)
      paint(image, zones).then(
        (canvas) => {
          if (!alive) return;
          texture = new CanvasTexture(canvas);
          texture.colorSpace = SRGBColorSpace;
          texture.anisotropy = 4;
          const k = SIZE / Math.max(canvas.width, canvas.height);
          setShown({ texture, width: canvas.width * k, height: canvas.height * k });
        },
        // Ohne Netz bleibt die Frage auf Schild und Tafel stehen.
        () => undefined,
      );
    return () => {
      alive = false;
      texture?.dispose();
    };
  }, [image, zones]);
  if (!shown) return null;
  return (
    // Hinter und über der Eingabe, dem eigenen Platz zugeneigt; lässt Zeigen und Antippen durch.
    <mesh position={[TABLE_CENTER[0], TABLE_CENTER[1] + 0.47 + shown.height / 2, TABLE_CENTER[2] + 0.12]} rotation={[-0.35, 0, 0]} raycast={() => undefined} renderOrder={11}>
      <planeGeometry args={[shown.width, shown.height]} />
      <meshBasicMaterial map={shown.texture} toneMapped={false} depthTest={false} />
    </mesh>
  );
}
