import { describe, expect, it } from 'vitest';
import { scopeCss } from '../src/anki/sanitize';

describe('Karten-CSS bleibt in der Karte', () => {
  it('lässt Auswahlen fallen, die neben die Karte zielen', () => {
    for (const sel of ['~ *', '+ div', '.card ~ *', 'body:has(x) ~ *', ':root + p']) expect(scopeCss(`${sel} { color: red }`, '.bub-card')).toBe('');
    expect(scopeCss('.card .a ~ .b { color: red }', '.bub-card')).toContain('.bub-card .a ~ .b');
    expect(scopeCss('.a + .b { color: red }', '.bub-card')).toContain('.bub-card .a + .b');
  });

  it('nimmt kein image-set', () => {
    expect(scopeCss(".card { background: image-set('x.png' 1x); color: red }", '.bub-card')).toBe('.bub-card { color: red }');
  });
});
