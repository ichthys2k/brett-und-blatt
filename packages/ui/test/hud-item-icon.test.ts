/** Farbige Mini-Icons (#1910) im HUD: `{ kind: 'item', name }` zeigt das SVG als Bild im gewählten Symbolstil, Unbekanntes als Platzhalter. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { setIconStyle } from '@brett-und-blatt/ui/farbig';
import { HudIconView } from '../../hud/src/HudIconView';
import type { HudIcon } from '../../hud/src/light';

const html = (icon: HudIcon, size?: number) => renderToStaticMarkup(createElement(HudIconView, size ? { icon, size } : { icon }));

describe('HudIconView mit farbigem Mini-Icon', () => {
  afterEach(() => setIconStyle('a-gezeichnet'));

  it('zeigt bekannte Icons als Bild in der gewünschten Größe', () => {
    const out = html({ kind: 'item', name: 'holz' }, 24);
    expect(out).toMatch(/<img /);
    expect(out).toMatch(/src="[^"]*holz/);
    expect(out).toContain('width="24"');
    expect(out).toContain('alt=""');
  });

  it('folgt dem gewählten Symbolstil', () => {
    const src = (out: string) => /<img [^>]*src="([^"]*)"/.exec(out)?.[1];
    const gezeichnet = src(html({ kind: 'item', name: 'holz' }));
    setIconStyle('a-aufkleber');
    const aufkleber = src(html({ kind: 'item', name: 'holz' }));
    expect(aufkleber).toMatch(/farbig-aufkleber/);
    expect(aufkleber).not.toBe(gezeichnet);
  });

  it('zeigt für unbekannte Kennungen den Platzhalter', () => {
    expect(html({ kind: 'item', name: 'gibt-es-nicht' })).not.toMatch(/<img /);
  });
});
