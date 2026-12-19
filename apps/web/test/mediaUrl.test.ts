import { describe, expect, it } from 'vitest';
import { mediaUrl } from '../src/lib/mediaUrl';

/** SVG aus Fremdpaketen wird nie als blob:-Adresse der App ausgeliefert (WEB-S-7). */
describe('mediaUrl', () => {
  it('liefert SVG als data:-Adresse', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>');
    const url = mediaUrl(svg, 'image/svg+xml');
    expect(url.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(atob(url.split(',')[1]!)).toContain('<svg');
  });
});
