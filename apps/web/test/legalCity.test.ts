import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { PrivacyText } from '../src/components/LegalTexts';

/** Freigegebener Text: Weicht die Datenschutzseite vom Dokument ab, braucht es ein neues Ja. */
it('der Datenschutztext der gemeinsamen Stadt steht wortgleich auf der Datenschutzseite', () => {
  const doc = readFileSync(new URL('../../../docs/datenschutz-stadtwelt.md', import.meta.url), 'utf8');
  const quote = doc.split('\n').find((line) => line.startsWith('> '))!.slice(2).replaceAll('**', '').replace(/^(Gemeinsam bauen in der Stadt)\./, '$1:').trim();
  const page = renderToStaticMarkup(createElement(PrivacyText)).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  expect(quote.length).toBeGreaterThan(1000);
  expect(page).toContain(quote);
});
