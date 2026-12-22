import { describe, expect, it } from 'vitest';
import { isShellFile, shellReferences } from '../precache';

const html = `<link rel="icon" href="/favicon.svg"><script type="module" src="/assets/index-a.js"></script>
<link rel="modulepreload" href="/assets/light-b.js"><link rel="stylesheet" href="/assets/index-c.css">`;

describe('Startschale des Service Workers', () => {
  const refs = shellReferences(html);
  it('nimmt, was index.html lädt, und die Dateien im Wurzelverzeichnis', () => {
    for (const url of ['index.html', 'assets/index-a.js', 'assets/light-b.js', 'assets/index-c.css', 'favicon.svg', 'push-sw.js', 'icons/icon-192.png']) {
      expect(isShellFile(url, refs), url).toBe(true);
    }
  });
  it('lässt nachgeladene Stücke, Klänge und Kataloge weg', () => {
    for (const url of ['assets/Play-d.js', 'klaenge/karte.mp3', 'wortspiele/de.json']) expect(isShellFile(url, refs), url).toBe(false);
  });
  it('rechnet die Basisadresse heraus', () => {
    expect(shellReferences('<script src="/spiele/assets/x.js">', '/spiele/').has('assets/x.js')).toBe(true);
  });
});
