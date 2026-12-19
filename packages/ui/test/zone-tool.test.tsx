import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseAnswerTool, ZONE_BOARDS, zoneBoard } from '@brett-und-blatt/engine';
import { AnswerInput, answerToolComponent } from '../src';
import { ZonePicker } from '../src/answerTools/zone/ZonePicker';
import { nextZone, zoneAtPixel, zoneLabel, zoneLayout, zoneMessage, ZONE_TAP_TOLERANCE_PX } from '../src/answerTools/zone/zoneModel';

/* Bildzonen antippen (#2012): Zeichnung, Beschriftungen und Rechnung ohne Browser; Tippen, Pfeiltasten und Steuerkreuz prüft die Probe im Browser. */

const spec = 'zone(pflanzenzelle)';
const tool = parseAnswerTool(spec)!;
const layout = zoneLayout('pflanzenzelle')!;
const LABELS = ['Zellwand', 'Zellmembran', 'Zellplasma', 'Zellkern', 'Nukleus', 'Vakuole', 'Chloroplast'];

describe('Bildzonen: Oberfläche', () => {
  it('ist angemeldet und wird von AnswerInput gezeigt', () => {
    expect(answerToolComponent('zone(tierzelle)')).not.toBeNull();
    expect(answerToolComponent('zone(gibtsnicht)')).toBeNull();
    expect(renderToStaticMarkup(<AnswerInput tool={spec} onSubmit={() => {}} />)).toContain('bub-zp-loading');
  });

  it('zeigt Bild und eine Plakette je Zone, die Lage steht in Worten und nie die Beschriftung', () => {
    const html = renderToStaticMarkup(<ZonePicker spec={spec} tool={tool} onSubmit={() => {}} />);
    expect(html).toContain('role="img"');
    expect(html.match(/class="bub-zp-pin"/g)).toHaveLength(6);
    expect(html).toContain('aria-label="Teil 1, oben"');
    expect(html).toContain('Tippe den gesuchten Teil im Bild an.');
    for (const label of LABELS) expect(html, label).not.toContain(label);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Abgeben<\/button>/);
  });

  it('die Plaketten sitzen in Reihenfolge der Nummern (Tab läuft c1 bis ck)', () => {
    const html = renderToStaticMarkup(<ZonePicker spec={spec} tool={tool} onSubmit={() => {}} />);
    const labels = [...html.matchAll(/aria-label="Teil (\d)/g)].map((m) => Number(m[1]));
    expect(labels).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('gesperrt: alle Plaketten sind deaktiviert', () => {
    const html = renderToStaticMarkup(<ZonePicker spec={spec} tool={tool} onSubmit={() => {}} disabled />);
    expect(html.match(/class="bub-zp-pin"[^>]*disabled/g)).toHaveLength(6);
  });

  it('macht aus anderen Aufgaben nichts', () => {
    const other = parseAnswerTool('malkreuz(23; 14)')!;
    expect(renderToStaticMarkup(<ZonePicker spec="malkreuz(23; 14)" tool={other} onSubmit={() => {}} />)).toBe('');
  });
});

describe('Bildzonen: Rechnung', () => {
  it('jede Tafel hat ein Layout, eine unbekannte nicht', () => {
    for (const name of Object.keys(ZONE_BOARDS)) expect(zoneLayout(name)?.shapes.length).toBeGreaterThanOrEqual(4);
    expect(zoneLayout('gibtsnicht')).toBeNull();
    expect(layout.aspect).toBeCloseTo(zoneBoard('pflanzenzelle')!.w / zoneBoard('pflanzenzelle')!.h);
  });

  it('ein Tippen in die Mitte einer Zone trifft sie; ein Tippen weit daneben nichts, knapp daneben die nächste', () => {
    const [w, h] = [320, 320 / layout.aspect];
    // Die Mitte jeder Plakette liegt in einer Zone oder im Umkreis einer (bei dünnen Zonen kann es die Nachbarzone sein), nie im Nichts.
    for (const s of layout.shapes) expect(zoneAtPixel(layout, layout.anchors[s.n]![0] * w, layout.anchors[s.n]![1] * h, w, h), `Plakette ${s.n}`).not.toBeNull();
    // Zellkern (4): Mitte der Ellipse.
    const kern = layout.shapes.find((s) => s.n === 4)!;
    expect(zoneAtPixel(layout, (kern.kind === 'ellipse' ? kern.left + kern.rx : 0) * w, (kern.kind === 'ellipse' ? kern.top + kern.ry : 0) * h, w, h)).toBe(4);
    // linke obere Ecke des Bildes: weit weg von allem
    expect(zoneAtPixel(layout, 2, 2, w, h)).toBeNull();
    expect(zoneAtPixel(layout, 5, 5, 0, 0)).toBeNull();
    expect(ZONE_TAP_TOLERANCE_PX).toBe(22);
  });

  it('neben einer Zone trifft nur der Umkreis von 22 px', () => {
    const [w, h] = [320, 320 / layout.aspect];
    const vac = layout.shapes.find((s) => s.n === 5)!;
    if (vac.kind !== 'ellipse') throw new Error('Vakuole ist eine Ellipse');
    const [cx, top] = [(vac.left + vac.rx) * w, vac.top * h];
    expect(zoneAtPixel(layout, cx, top - 10, w, h)).toBe(5);
    expect(zoneAtPixel(layout, cx, top - 30, w, h)).not.toBe(5);
  });

  it('Pfeile springen zur Nachbarplakette', () => {
    expect(nextZone(layout, 4, 'right')).not.toBeNull();
    expect(nextZone(layout, 4, 'left')).toBeNull();
    const seen = new Set<number>([4]);
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      const n = nextZone(layout, 4, dir);
      if (n !== null) seen.add(n);
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it('Beschriftung und Meldung nennen die Lage, nie die Lösung', () => {
    for (const s of layout.shapes) {
      const text = `${zoneLabel(layout, s.n)} ${zoneMessage(layout, s.n)}`;
      expect(text).toContain(`Teil ${s.n}`);
      for (const label of LABELS) expect(text).not.toContain(label);
    }
    expect(zoneMessage(layout, null)).toBe('Tippe den gesuchten Teil im Bild an.');
    expect(zoneMessage(layout, 3)).toContain('noch einmal');
  });
});
