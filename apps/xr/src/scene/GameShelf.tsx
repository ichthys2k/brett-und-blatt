/**
 * Spielregal im Raum: alle Spiele als Kacheln mit Spielbild, in Rubriken, mit Favoriten, „zuletzt
 * gespielt“, Spielerzahl und Blättern. Das ganze Regal ist **eine** Leinwand auf einer Fläche (ein
 * Zeichenaufruf, dazu der Leuchtrahmen); was angetippt wurde, sagt die Stelle auf der Fläche.
 * Erst die Wahl einer Kachel schickt `setGame`.
 */
import { baseGameId } from '@brett-und-blatt/engine';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { COLUMNS, SHELF_H, SHELF_TABS, SHELF_W, closeRect, hitRect, loadFavorites, loadRecent, nextPlayerCount, nextRect, playersRect, prevRect, shelfGames, shelfHit, shelfPage, starRect, tabRect, tileRect, toggleFavorite, type PlayerRange, type Rect, type ShelfGame, type ShelfHit, type ShelfTab } from '../game-shelf';
import { pulse } from '../haptics';
import { loadMeta } from './Aushang';
import { fitText } from './text-fit';
import { GOLD, GREEN, INK, WOOD, WOOD_DARK, fontOf, textWidth } from './text';

const WAPPEN = import.meta.glob<string>('../../../web/src/wappen/*.webp', { eager: true, query: '?url', import: 'default' });

interface Details {
  ranges: Record<string, PlayerRange>;
  emojis: Record<string, string>;
}

/** Spielerzahl und Emoji aus den Steckbriefen, erst beim Aufschlagen des Regals geladen. */
function useDetails(games: readonly ShelfGame[]): Details {
  const [details, setDetails] = useState<Details>({ ranges: {}, emojis: {} });
  const key = games.map((g) => g.id).join();
  useEffect(() => {
    let alive = true;
    const ids = [...new Set(games.map((g) => baseGameId(g.id)))];
    void Promise.all(ids.map(async (id) => [id, await loadMeta(id)] as const)).then((all) => {
      if (!alive) return;
      const next: Details = { ranges: {}, emojis: {} };
      for (const [id, meta] of all) {
        if (!meta) continue;
        next.ranges[id] = meta.players;
        next.emojis[id] = meta.emoji;
      }
      setDetails(next);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return details;
}

const images = new Map<string, HTMLImageElement>();
/** Spielbild, sobald geladen; `onLoad` zeichnet dann neu. */
function crest(id: string, onLoad: () => void): HTMLImageElement | null {
  const url = WAPPEN[`../../../web/src/wappen/${baseGameId(id)}.webp`];
  if (!url) return null;
  let image = images.get(url);
  if (!image) {
    image = new Image();
    image.src = url;
    images.set(url, image);
  }
  if (image.complete && image.naturalWidth) return image;
  image.addEventListener('load', onLoad, { once: true });
  return null;
}

function box(ctx: CanvasRenderingContext2D, r: Rect, fill: string, border = GOLD) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 16);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function write(ctx: CanvasRenderingContext2D, text: string, r: Rect, size: number, color = INK) {
  const fit = fitText([text], { width: r.w - 16, height: r.h, size }, textWidth);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = fontOf(fit.size);
  const line = fit.size * 1.15;
  fit.lines.forEach((l, i) => ctx.fillText(l, r.x + r.w / 2, r.y + r.h / 2 + (i - (fit.lines.length - 1) / 2) * line));
}

export function GameShelf({ games, current, position, width, onPick, onClose }: { games: readonly ShelfGame[]; current: string | null; position: [number, number, number]; width: number; onPick: (id: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<ShelfTab>(() => (loadRecent().length ? 'recent' : 'all'));
  const [players, setPlayers] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [hover, setHover] = useState<ShelfHit | null>(null);
  const [drawn, redraw] = useState(0);
  const details = useDetails(games);
  const favorites = loadFavorites();
  const shown = shelfPage(shelfGames(games, { tab, players, favorites, recent: loadRecent() }, details.ranges), page);

  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = SHELF_W;
    canvas.height = SHELF_H;
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);

  useEffect(() => {
    const ctx = (texture.image as HTMLCanvasElement).getContext('2d')!;
    const again = () => redraw((n) => n + 1);
    ctx.clearRect(0, 0, SHELF_W, SHELF_H);
    box(ctx, { x: 2, y: 2, w: SHELF_W - 4, h: SHELF_H - 4 }, '#24180f');
    write(ctx, '🎲 Spiel wählen', { x: 16, y: 16, w: 560, h: 72 }, 46);
    box(ctx, playersRect, players === null ? WOOD_DARK : GREEN);
    write(ctx, players === null ? '👥 alle Spielerzahlen' : `👥 für ${players}`, playersRect, 34);
    box(ctx, closeRect, WOOD_DARK);
    write(ctx, '✕ Schließen', closeRect, 34);
    SHELF_TABS.forEach((t, i) => {
      box(ctx, tabRect(i), t.id === tab ? GREEN : WOOD_DARK);
      write(ctx, t.label, tabRect(i), 34);
    });
    shown.items.forEach((game, i) => {
      const r = tileRect(i);
      box(ctx, r, game.id === current ? GREEN : WOOD, game.id === current ? INK : GOLD);
      const image = crest(game.id, again);
      if (image) ctx.drawImage(image, r.x + r.w / 2 - 52, r.y + 8, 104, 120);
      else write(ctx, details.emojis[baseGameId(game.id)] ?? '🎲', { x: r.x, y: r.y + 8, w: r.w, h: 120 }, 84);
      write(ctx, game.name, { x: r.x, y: r.y + 128, w: r.w, h: 66 }, 30);
      const range = details.ranges[baseGameId(game.id)];
      if (range) write(ctx, range.min === range.max ? `👥 ${range.min}` : `👥 ${range.min}–${range.max}`, { x: r.x, y: r.y + 4, w: 96, h: 40 }, 22);
      if (game.board) write(ctx, '3D', { x: r.x, y: r.y + 46, w: 60, h: 36 }, 24, GOLD);
      write(ctx, favorites.includes(game.id) ? '★' : '☆', starRect(i), 52, favorites.includes(game.id) ? '#ffd257' : '#d8c6a0');
    });
    if (!shown.items.length) {
      const text = tab === 'favorites' ? 'Noch keine Favoriten – der Stern auf einer Kachel merkt das Spiel.' : tab === 'recent' ? 'Noch nichts gespielt.' : 'Kein Spiel für diese Spielerzahl.';
      write(ctx, text, { x: 80, y: 420, w: SHELF_W - 160, h: 200 }, 40);
    }
    if (shown.pages > 1) {
      box(ctx, prevRect, WOOD_DARK);
      write(ctx, '‹ davor', prevRect, 40);
      box(ctx, nextRect, WOOD_DARK);
      write(ctx, 'weiter ›', nextRect, 40);
      write(ctx, `Seite ${shown.page + 1} von ${shown.pages}`, { x: 420, y: prevRect.y, w: SHELF_W - 840, h: prevRect.h }, 34);
    }
    texture.needsUpdate = true;
  }, [texture, tab, players, shown.page, shown.items.map((g) => g.id).join(), favorites.join(), current, details, drawn]); // eslint-disable-line react-hooks/exhaustive-deps

  const hitAt = (event: ThreeEvent<MouseEvent | PointerEvent>) => (event.uv ? shelfHit(event.uv.x * SHELF_W, (1 - event.uv.y) * SHELF_H, shown.items.length) : null);
  const press = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    const hit = hitAt(event);
    if (!hit) return;
    pulse('select');
    if (hit.kind === 'close') onClose();
    else if (hit.kind === 'players') (setPlayers(nextPlayerCount(players)), setPage(0));
    else if (hit.kind === 'tab') (setTab(hit.tab), setPage(0));
    else if (hit.kind === 'prev') setPage((shown.page - 1 + shown.pages) % shown.pages);
    else if (hit.kind === 'next') setPage((shown.page + 1) % shown.pages);
    else {
      const game = shown.items[hit.index]!;
      if (hit.kind === 'game') onPick(game.id);
      else (toggleFavorite(game.id), redraw((n) => n + 1));
    }
  };
  const move = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const hit = hitAt(event);
    if (JSON.stringify(hit) === JSON.stringify(hover)) return;
    setHover(hit);
    if (hit) pulse('hover');
  };

  const height = (width * SHELF_H) / SHELF_W;
  const scale = width / SHELF_W;
  const mark = hover && (hover.kind === 'game' || hover.kind === 'star' ? hover.index < Math.min(shown.items.length, COLUMNS * 3) : true) ? hitRect(hover) : null;
  return (
    <group position={position}>
      <mesh renderOrder={10} onClick={press} onPointerMove={move} onPointerOut={() => setHover(null)}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} transparent toneMapped={false} depthTest={false} />
      </mesh>
      {mark && (
        <mesh position={[(mark.x + mark.w / 2 - SHELF_W / 2) * scale, (SHELF_H / 2 - mark.y - mark.h / 2) * scale, 0.001]} renderOrder={11} raycast={() => undefined}>
          <planeGeometry args={[mark.w * scale, mark.h * scale]} />
          <meshBasicMaterial color={INK} transparent opacity={0.22} toneMapped={false} depthTest={false} />
        </mesh>
      )}
    </group>
  );
}
