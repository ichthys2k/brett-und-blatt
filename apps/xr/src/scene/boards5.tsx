/**
 * Die Tafel für alle Spiele, die keinen eigenen Tisch haben (Eingabe-Spiele, Quiz u. a.): aufgestellt hinter der
 * Tischmitte, mit dem Stand in kurzen Zeilen. Alle Brett-, Karten-, Würfel- und Legespiele kommen seit S3 (#966)
 * aus dem Tisch-Baukasten (`BaukastenTable.tsx`, `cards.tsx`).
 */
import type { GameMessage } from '@brett-und-blatt/online';
import { tafelLines } from './tafel-lines';
import { TABLE_CENTER } from './Tavern';
import { WOOD_DARK } from './text';
import { Sign } from './ui3d';

const TOP = TABLE_CENTER[1] + 0.002;

/** Die Tafel: aufgestellt hinter der Tischmitte, mit dem Stand in kurzen Zeilen. */
export function Tafel({ game, lines: extra, lift = 0 }: { game: GameMessage; lines?: string[]; lift?: number }) {
  const lines = (extra ?? tafelLines(game)).slice(0, 12);
  if (lines.length === 0) return null;
  const height = 0.03 + lines.length * 0.034;
  return <Sign lines={lines} position={[TABLE_CENTER[0], TOP + 0.03 + lift + height / 2, TABLE_CENTER[2] - 0.2]} rotation={[-0.25, 0, 0]} width={0.62} height={height} background={WOOD_DARK} />;
}
