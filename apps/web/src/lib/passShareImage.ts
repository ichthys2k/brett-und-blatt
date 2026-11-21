import { findGame } from './registry';
import { buildSnapshot, type ShareSection } from './passShare';
import { LEVELS } from './stufen';

/*
 * Passkarte als Bild (#149): aus `components/ShareDialog.tsx` herausgelöst, damit klassische Seite und Konsole
 * dasselbe Bild teilen. Nichts geht an einen Server.
 */

/** PNG der Passkarte: Name, Bild und Zahlen, gezeichnet auf einem Canvas (nichts geht an einen Server). */
export function cardPng(sections: readonly ShareSection[]): Promise<Blob | null> {
  const snapshot = buildSnapshot(sections);
  if (!snapshot) return Promise.resolve(null);
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.fillStyle = '#2a1d10';
  ctx.fillRect(0, 0, 800, 480);
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 772, 452);
  ctx.fillStyle = '#f2d27a';
  ctx.font = '40px Almendra, Georgia, serif';
  ctx.fillText('Brett & Blatt · Spielerpass', 48, 80);
  ctx.font = '110px sans-serif';
  ctx.fillText(snapshot.avatar, 48, 220);
  ctx.fillStyle = '#f6e7c1';
  ctx.font = '56px Almendra, Georgia, serif';
  ctx.fillText(snapshot.name, 200, 200);
  ctx.font = '28px system-ui, sans-serif';
  const lines: string[] = [];
  if (snapshot.stamps) lines.push(`Stempel: ${snapshot.stamps.reduce((n, s) => n + s.kinds.length, 0)} in ${snapshot.stamps.length} Spielen`);
  if (snapshot.trophies) lines.push(`Pokale: ${snapshot.trophies.length}`);
  if (snapshot.favorites?.length) lines.push(`Lieblingsspiele: ${snapshot.favorites.map((id) => findGame(id)?.name ?? id).slice(0, 4).join(', ')}`);
  if (snapshot.level !== undefined && LEVELS[snapshot.level]) lines.push(`Titel: ${LEVELS[snapshot.level]!.title}`);
  lines.forEach((line, i) => ctx.fillText(line, 48, 290 + i * 44));
  ctx.fillStyle = '#bba77a';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('spiele.lipponer.de', 48, 440);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

/** Bild erzeugen und über das Teilen-Menü des Geräts anbieten, sonst herunterladen; `false`, wenn es nicht ging. */
export async function shareCardImage(sections: readonly ShareSection[]): Promise<boolean> {
  const blob = await cardPng(sections);
  if (!blob) return false;
  const file = new File([blob], 'spielerpass.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Mein Spielerpass' });
  else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'spielerpass.png';
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return true;
}
