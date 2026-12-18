import { describe, expect, it } from 'vitest';
import { aliasFiles } from '../src/lib/classPassesCore';

describe('aliasFiles (SRV-C-11)', () => {
  it('entschärft Spitznamen, die ein Tabellenprogramm als Formel läse', () => {
    const list = [
      { classCode: 'K', alias: 'K-AAAA', name: '=HYPERLINK("x";"y")' },
      { classCode: 'K', alias: 'K-BBBB', name: 'Lea' },
    ] as unknown as Parameters<typeof aliasFiles>[0];
    const lines = aliasFiles(list, 'K').mapping.split('\r\n');
    expect(lines[1]).toBe('K-AAAA;"\'=HYPERLINK(""x"";""y"")"');
    expect(lines[2]).toBe('K-BBBB;Lea');
  });
});
