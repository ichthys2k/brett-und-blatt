// Schreibt den Figurensatz „Papier“ als SVG in die Figuren-Ordner der Spiele.
// Die Zeichnungen stehen in `packages/ui/src/pieces/paper.ts`. Aufruf: node scripts/grafik/papierfiguren.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import * as p from '../../packages/ui/src/pieces/paper.ts';

const out = (game, name, body, width, height) => {
  const dir = new URL(`../../packages/games/${game}/src/ui/figuren/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(`paper-${name}.svg`, dir), `${p.paperSvg(body, width, height)}\n`);
};

const { w, b } = p.PAPER_SIDES;
for (const [side, c] of Object.entries(p.PAPER_SIDES)) {
  for (const type of 'kqrbnp') out('chess', `${type}-${side}`, p.paperChess(type, c.fill, c.eye));
  out('checkers', `man-${side}`, p.paperStone(c.fill, c.shade));
  out('checkers', `king-${side}`, p.paperStone(c.fill, c.shade, true));
  out('mill', `stone-${side}`, p.paperStone(c.fill, c.shade));
  out('reversi', `disc-${side}`, p.paperDisc(c.fill, c.shade));
}
out('go', 'stone-w', p.paperMarble(w.fill));
out('go', 'stone-b', p.paperMarble(b.fill));
out('four-in-a-row', 'disc-w', p.paperDisc('#d6453d', '#ffb3ad'));
out('four-in-a-row', 'disc-b', p.paperDisc('#f0b429', '#fff3c4', 'star'));
out('tic-tac-toe', 'x', p.paperCross());
out('tic-tac-toe', 'o', p.paperRing());
out('battleship', 'hit', p.paperHit());
out('battleship', 'miss', p.paperMiss());
for (const n of [2, 3, 4, 5]) out('battleship', `ship-${n}`, p.paperShip(n), n * 100);

// Vorschaubilder für Spiele, die ihre Figuren zur Laufzeit in der Platzfarbe zeichnen.
out('four-player-chess', 'q-n', p.paperChess('q', '#d6453d'));
out('ludo', 'pawn-n', p.paperPawn('#d6453d'));
out('chinese-checkers', 'marble-n', p.paperMarble('#3672c9'));
