/* Eigene Tafeln auf diesem Gerät (nur Browser, kein Server). */
import { sanitizeBoard, type PrizeBoard } from './boards';

/** Steht in `SCOPED_KEYS` und `DEVICE_ONLY_KEYS` (`apps/web/src/lib/passes.ts`): je Pass, verlässt das Gerät nie. */
export const BOARDS_KEY = 'brett-und-blatt:preis-tafeln';
export const BOARDS_MAX = 50;
/** Vom Editor („Spielen“) vorgemerkte Tafel für die Einrichtung. */
const PENDING_KEY = 'brett-und-blatt:preis-tafelwahl';

export interface StoredBoard extends PrizeBoard {
  id: string;
  /** Letzte Änderung (ms). */
  at: number;
}

export function loadBoards(): StoredBoard[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(BOARDS_KEY) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry: Partial<StoredBoard>) => {
      const board = sanitizeBoard(entry);
      return board && typeof entry.id === 'string' ? [{ ...board, id: entry.id, at: Number(entry.at) || 0 }] : [];
    });
  } catch {
    return [];
  }
}

function write(boards: StoredBoard[]): boolean {
  try {
    window.localStorage.setItem(BOARDS_KEY, JSON.stringify(boards));
    return true;
  } catch {
    return false;
  }
}

export const newBoardId = (): string => `t-${Math.random().toString(36).slice(2, 10)}`;

/** Legt die Tafel an oder ersetzt sie. Falsch, wenn der Speicher voll ist oder schon `BOARDS_MAX` Tafeln da sind. */
export function saveBoard(board: PrizeBoard, id: string): boolean {
  const boards = loadBoards();
  const index = boards.findIndex((b) => b.id === id);
  if (index < 0 && boards.length >= BOARDS_MAX) return false;
  const stored: StoredBoard = { ...board, id, at: Date.now() };
  return write(index < 0 ? [stored, ...boards] : boards.map((b, i) => (i === index ? stored : b)));
}

export function deleteBoard(id: string): void {
  write(loadBoards().filter((b) => b.id !== id));
}

export function setPendingBoard(id: string): void {
  try {
    window.sessionStorage.setItem(PENDING_KEY, id);
  } catch {
    // ohne Speicher wählt man die Tafel in der Einrichtung selbst
  }
}

export function takePendingBoard(): string | null {
  try {
    const id = window.sessionStorage.getItem(PENDING_KEY);
    if (id) window.sessionStorage.removeItem(PENDING_KEY);
    return id;
  } catch {
    return null;
  }
}
