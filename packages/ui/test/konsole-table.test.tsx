import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KnsGameBar, KnsIconButton, KnsSeatRow, KnsToolbar } from '../src/konsole/table';

describe('Spieltisch-Bausteine (#666)', () => {
  it('KnsIconButton trägt seinen Namen, auch ohne sichtbaren Text', () => {
    const html = renderToStaticMarkup(<KnsIconButton icon="💡" label="Tipp" />);
    expect(html).toContain('aria-label="Tipp"');
    expect(html).toContain('aria-hidden="true"');
  });

  it('KnsIconButton mit sichtbarem Namen braucht kein aria-label, zeigt Zustände', () => {
    const html = renderToStaticMarkup(<KnsIconButton icon="📝" label="Notizen" showLabel pressed attention />);
    expect(html).not.toContain('aria-label');
    expect(html).toContain('>Notizen<');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('data-attention="true"');
  });

  it('KnsToolbar ist eine benannte Gruppe', () => {
    const html = renderToStaticMarkup(
      <KnsToolbar label="Spielzüge">
        <KnsIconButton icon="↶" label="Zurück" />
      </KnsToolbar>,
    );
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Spielzüge"');
  });

  it('KnsGameBar zeigt Zurück nur mit onBack', () => {
    expect(renderToStaticMarkup(<KnsGameBar title="Skat" />)).not.toContain('Zurück');
    expect(renderToStaticMarkup(<KnsGameBar title="Skat" onBack={() => undefined} />)).toContain('aria-label="Zurück"');
  });

  it('KnsSeatRow: am Zug, abwesend geht vor dem Zusatz, Punkte benannt', () => {
    const html = renderToStaticMarkup(<KnsSeatRow name="Mira" detail="Computer · mittel" score={27} active away />);
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('abwesend – Computer spielt');
    expect(html).not.toContain('Computer · mittel');
    expect(html).toContain('aria-label="27 Punkte"');
  });
});
