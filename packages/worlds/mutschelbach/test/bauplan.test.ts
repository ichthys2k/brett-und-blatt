import { describe, expect, it } from 'vitest';
import { ganz, weiter } from '../src/bauplan';

function* zaehle(): Generator<void, number> {
  for (let i = 0; i < 5; i += 1) yield;
  return 5;
}

describe('Bauplan', () => {
  it('läuft am Stück bis zum Ergebnis', () => {
    expect(ganz(zaehle())).toBe(5);
  });

  it('hält nach dem Budget an und macht beim nächsten Mal weiter', () => {
    let t = 0;
    const bau = zaehle();
    // Jede Ablesung der Uhr kostet 1 ms: Bei 2 ms Budget bleibt es nach wenigen Schritten stehen.
    expect(weiter(bau, 2, () => (t += 1)).done).toBe(false);
    let letzter = weiter(bau, 2, () => (t += 1));
    while (!letzter.done) letzter = weiter(bau, 2, () => (t += 1));
    expect(letzter.value).toBe(5);
  });
});
