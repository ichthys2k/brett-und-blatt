/**
 * Anschlagtafel und Regal mit Anleitungen (VR-Taverne T10, #917).
 * - Die Anschlagtafel an der linken Wand zeigt offene Runden aus `GET /rooms/open` (alle 30 s neu);
 *   ein Klick auf einen Zettel führt in diesen Raum.
 * - Vor dem Regal an der Rückwand liegt „📖 Anleitungen“: Es öffnet ein Buch mit der Kurzanleitung
 *   jedes Online-Spiels (aus den Steckbriefen, erst beim Aufschlagen nachgeladen).
 */
import type { OpenRoomListing } from '@brett-und-blatt/online';
import { useEffect, useMemo, useState } from 'react';
import { GAME_CHOICES } from '../catalog';
import { serverUrl } from '../net';
import { NOTICE_BOARD, SHELF_SPOT, bookPages, isListingCode, noticeEntries, type Notice } from '../notices';
import { Button3D } from './ui3d';
import { labelTexture } from './text';

const PAPER = '#efe2c4';
const CORK = '#b08355';
const REFRESH_MS = 30_000;

/** Offene Runden vom Spieleserver; ohne Verbindung bleibt die Tafel leer. */
function useOpenRooms(): OpenRoomListing[] | null {
  const [rooms, setRooms] = useState<OpenRoomListing[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`${serverUrl()}/rooms/open`)
        .then((r) => (r.ok ? (r.json() as Promise<OpenRoomListing[]>) : null))
        .then((list) => alive && setRooms(Array.isArray(list) ? list : null))
        .catch(() => alive && setRooms(null));
    void load();
    const id = window.setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);
  return rooms;
}

/** Fläche mit gemaltem Text (links ausgerichtet, ohne Bedienung). */
function Page({ lines, position, width, height, background = PAPER, font }: { lines: string[]; position: [number, number, number]; width: number; height: number; background?: string; font?: number }) {
  const pixelsW = 768;
  const pixelsH = Math.round((pixelsW * height) / width);
  const texture = labelTexture(lines, { width: pixelsW, height: pixelsH, background, color: '#2b1d14', border: null, align: 'left', font: font ?? Math.round((pixelsH / Math.max(lines.length, 6)) * 0.62) });
  return (
    <mesh position={position}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

export function NoticeBoard({ ownCode }: { ownCode: string | null }) {
  const rooms = useOpenRooms();
  const entries: Notice[] = useMemo(() => noticeEntries(rooms ?? [], ownCode).filter((n) => isListingCode(n.code)), [rooms, ownCode]);
  const { width, height } = NOTICE_BOARD;
  return (
    <group position={NOTICE_BOARD.position} rotation={[0, NOTICE_BOARD.yaw, 0]} name="anschlagtafel">
      {/* Korkbrett mit Rahmen */}
      <mesh position={[0, 0, -0.012]}>
        <boxGeometry args={[width + 0.06, height + 0.06, 0.02]} />
        <meshStandardMaterial color="#4a2f1c" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0, 0.0005]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color={CORK} roughness={0.95} />
      </mesh>
      <Page lines={['📌 Offene Tische · 👀 zuschauen']} position={[0, height / 2 - 0.07, 0.003]} width={width - 0.1} height={0.09} background={PAPER} font={44} />
      {entries.length === 0 ? (
        <Page lines={[rooms === null ? 'Der Spieleserver antwortet gerade nicht.' : 'Gerade sucht niemand Mitspieler,', 'und kein Tisch ist offen.', 'Leg selbst einen offenen Tisch an!']} position={[0, -0.02, 0.003]} width={width - 0.16} height={0.26} />
      ) : (
        entries.map((n, i) => (
          <Button3D
            key={n.code}
            label={n.label}
            position={[0, height / 2 - 0.19 - i * 0.105, 0.004]}
            width={width - 0.1}
            height={0.085}
            onPress={() => {
              location.hash = n.code;
            }}
          />
        ))
      )}
    </group>
  );
}

/** Kurzanleitungen aller Online-Spiele, je Spiel ein eigenes Stück (erst beim Aufschlagen geladen). */
const METAS = import.meta.glob<{ howToPlay?: string[]; name: string; emoji: string; players: { min: number; max: number }; freeText?: boolean; hostSeat?: boolean }>(['../../../../packages/games/*/src/meta.ts', '!../../../../packages/games/quiz-*/src/meta.ts'], { import: 'meta' });

export function loadMeta(id: string) {
  const load = METAS[`../../../../packages/games/${id}/src/meta.ts`];
  return load ? load().catch(() => null) : Promise.resolve(null);
}

export const loadHowTo = (id: string): Promise<string[] | null> => loadMeta(id).then((m) => m?.howToPlay ?? null);

export function Shelf({ gameId }: { gameId: string | null }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(() => Math.max(0, GAME_CHOICES.findIndex((g) => g.id === gameId)));
  const [page, setPage] = useState(0);
  const [text, setText] = useState<string[] | null>(null);
  const game = GAME_CHOICES[index]!;
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setText(null);
    void loadHowTo(game.id).then((t) => alive && setText(t ?? ['Für dieses Spiel gibt es hier keine Anleitung.']));
    return () => {
      alive = false;
    };
  }, [open, game.id]);
  const pages = useMemo(() => (text ? bookPages(text) : [['Blättere …']]), [text]);
  const shown = pages[Math.min(page, pages.length - 1)]!;
  const flip = (d: number) => {
    setIndex((i) => (i + d + GAME_CHOICES.length) % GAME_CHOICES.length);
    setPage(0);
  };
  return (
    <group position={SHELF_SPOT.position} rotation={[0, SHELF_SPOT.yaw, 0]} name="regal-anleitungen">
      {!open ? (
        <Button3D label="📖 Anleitungen" position={[0, 0, 0]} width={0.34} height={0.07} onPress={() => setOpen(true)} />
      ) : (
        <group position={[0, 0.12, 0.12]}>
          <Page lines={[`${game.name}  (${page + 1}/${pages.length})`]} position={[0, 0.3, 0]} width={0.7} height={0.08} font={40} />
          <Page lines={[...shown, ...Array<string>(Math.max(0, 9 - shown.length)).fill('')]} position={[0, 0.02, 0]} width={0.7} height={0.46} font={27} />
          <Button3D label="◀ Spiel" position={[-0.27, -0.27, 0]} width={0.15} height={0.06} onPress={() => flip(-1)} />
          <Button3D label="‹ Seite" position={[-0.1, -0.27, 0]} width={0.15} height={0.06} disabled={page === 0} onPress={() => setPage((p) => Math.max(0, p - 1))} />
          <Button3D label="Seite ›" position={[0.07, -0.27, 0]} width={0.15} height={0.06} disabled={page >= pages.length - 1} onPress={() => setPage((p) => Math.min(pages.length - 1, p + 1))} />
          <Button3D label="Spiel ▶" position={[0.24, -0.27, 0]} width={0.15} height={0.06} onPress={() => flip(1)} />
          <Button3D label="✕ Zuklappen" position={[0, -0.35, 0]} width={0.24} height={0.06} onPress={() => setOpen(false)} />
        </group>
      )}
    </group>
  );
}

