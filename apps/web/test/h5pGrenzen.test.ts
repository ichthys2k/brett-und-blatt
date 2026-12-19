import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { h5pFilter } from '../src/lib/h5pFilter';

describe('H5P-Import: Entpackgrenzen (WEB-K-3)', () => {
  it('entpackt nur h5p.json und content/content.json', () => {
    const zip = zipSync({ 'h5p.json': new Uint8Array(3), 'content/content.json': new Uint8Array(3), 'content/images/a.png': new Uint8Array(3), 'x.js': new Uint8Array(3) });
    expect(Object.keys(unzipSync(zip, { filter: h5pFilter() })).sort()).toEqual(['content/content.json', 'h5p.json']);
  });
  it('lehnt zu große Angaben ab', () => {
    const zip = zipSync({ 'content/content.json': new Uint8Array(21 * 1024 * 1024) }, { level: 1 });
    expect(() => unzipSync(zip, { filter: h5pFilter() })).toThrow();
  });
});
