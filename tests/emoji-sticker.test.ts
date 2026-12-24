import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const lies = (pfad: string) => readFileSync(new URL(`../${pfad}`, import.meta.url), 'utf8');

describe('Aufkleber-Schrift im Aussehen „Sticker“', () => {
  const css = lies('apps/web/src/assets/schrift/bub-emoji-bilder-sticker.css');
  const punkte = [...css.match(/unicode-range: ([^;]+);/)![1]!.matchAll(/U\+([0-9A-F]+)/g)].map((m) => parseInt(m[1]!, 16));

  it('enthält alle Zeichnungen aus sticker.mjs und sticker-motive.mjs (nach Änderungen neu bauen)', () => {
    const quellen = lies('scripts/emoji-schrift/sticker.mjs') + lies('scripts/emoji-schrift/sticker-motive.mjs');
    const zeichnungen = [...quellen.matchAll(/^ {2}'(.+?)': /gmu)].map((m) => m[1]!.codePointAt(0)!);
    // Dazu kommen die Aufkleber der Strich-Symbole, die sticker.mjs aus stickerSprite.ts ergänzt.
    for (const p of zeichnungen) expect(punkte).toContain(p);
  });

  it('ersetzt nur Zeichen, die die eigene Schrift schon kennt', () => {
    const daten = JSON.parse(lies('apps/web/src/assets/schrift/bub-emoji.json')) as { zeichen: number[]; bilder: number[] };
    for (const p of punkte) expect([...daten.zeichen, ...daten.bilder]).toContain(p);
  });
});
