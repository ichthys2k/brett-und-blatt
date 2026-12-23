// Liegt beim Baukasten, weil nur er `react-dom` zum Rendern mitbringt.
import { cardName, Rng } from '@brett-und-blatt/engine';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { sortHand } from '../../games/mau-mau/src/handOrder';
import { playerView, setup } from '../../games/mau-mau/src/rules';
import { MauMauBoard } from '../../games/mau-mau/src/ui';

describe('Mau-Mau: sortierte Hand am Tisch', () => {
  it('zeigt am Tisch nur die Hand des zusehenden Platzes, sortiert (Hot-Seat)', () => {
    const state = setup(2, Rng.fromSeed('hand'));
    for (const seat of [0, 1]) {
      const view = playerView(state, seat);
      const html = renderToStaticMarkup(
        <MauMauBoard view={view} legalMoves={[]} onMove={() => undefined} events={[]} activeSeat={null} hint={null} viewer={seat} seatNames={['A', 'B']} handOnly />,
      );
      const own = html.slice(html.indexOf('Deine Handkarten'));
      const positions = sortHand(state.hands[seat]!, 'color').map((card) => own.indexOf(`aria-label="${cardName(card)}`));
      expect(positions.every((at) => at >= 0)).toBe(true);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      // Die Ablagekarte liegt offen und kann auf keiner Hand sein.
      for (const other of state.hands[1 - seat]!) expect(html).not.toContain(`aria-label="${cardName(other)}`);
    }
  });
});
