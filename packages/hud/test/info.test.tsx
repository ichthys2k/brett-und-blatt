// @vitest-environment node
/** Infokarte und Zustandsbalken (Vorhaben #1964, G4 #1969): Texte, Kürzen, Markup, Lage und Balken am Platz. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Hotbar } from '../src/Hotbar';
import { InfoCard } from '../src/InfoCard';
import { DEFAULT_LAYOUTS, createContainer, infoCardKey, infoCardLines, infoCardSpeech, meterSpeech, placeWidgets, resolveHotbar, starCostLabel, wearMeter, type Containers, type InfoCardData, type ItemDef } from '../src/light';

const EMOJI = /\p{Extended_Pictographic}/u;

const brunnen: InfoCardData = {
  id: 'plan:brunnen:0',
  kind: 'object',
  title: 'Dorfbrunnen',
  subtitle: 'Bauen · Natur',
  rows: [
    { label: 'Größe', value: '2×2 Felder' },
    { label: 'Kosten', value: '3 Sterne' },
    { label: 'Deine Sterne', value: '10' },
    { label: 'Zu viel', value: 'wird gekürzt' },
  ],
  ok: 'Passt hier.',
};

describe('Infokarte: Regeln', () => {
  it('zeigt höchstens drei Angaben und spricht Art, Name, Angaben und „Passt hier“', () => {
    expect(infoCardLines(brunnen).rows).toHaveLength(3);
    expect(infoCardSpeech(brunnen)).toBe('Bauen · Natur: Dorfbrunnen. Größe: 2×2 Felder. Kosten: 3 Sterne. Deine Sterne: 10. Passt hier.');
  });

  it('Sperrgründe haben Vorrang: weniger Angaben, kein „Passt hier“, Wort „Geht nicht“', () => {
    const blocked = { ...brunnen, blocked: ['Das Feld ist schon belegt.', 'Es fehlen 2 Sterne.', 'Dritter Grund fällt weg.'] };
    const lines = infoCardLines(blocked);
    expect(lines.blocked).toHaveLength(2);
    expect(lines.rows).toHaveLength(1);
    expect(lines.ok).toBeNull();
    expect(infoCardSpeech(blocked)).toContain('Geht nicht: Das Feld ist schon belegt.; Es fehlen 2 Sterne.');
    expect(infoCardSpeech(blocked)).not.toContain('Passt hier');
  });

  it('der Schlüssel wechselt mit Ziel und Sperrgründen, nicht mit der Reihenfolge der Angaben', () => {
    expect(infoCardKey(null)).toBe('');
    expect(infoCardKey(brunnen)).not.toBe(infoCardKey({ ...brunnen, blocked: ['x'] }));
    expect(infoCardKey(brunnen)).toBe(infoCardKey({ ...brunnen, rows: [] }));
  });

  it('nennt Kosten als Wort', () => {
    expect([starCostLabel(0), starCostLabel(3, true), starCostLabel(1), starCostLabel(4)]).toEqual(['frei', 'frei', '1 Stern', '4 Sterne']);
  });
});

describe('Infokarte: Markup und Lage', () => {
  const html = renderToStaticMarkup(createElement(InfoCard, { card: { ...brunnen, blocked: ['Das Feld ist schon belegt.'] } }));

  it('trägt Art und Name sichtbar, den Sperrgrund mit dem Wort „Geht nicht“ und den ganzen Satz als Vorlesetext', () => {
    expect(html).toContain('Dorfbrunnen');
    expect(html).toContain('Bauen · Natur');
    expect(html).toContain('<strong>Geht nicht:</strong> Das Feld ist schon belegt.');
    expect(html).toContain('aria-label="Bauen · Natur: Dorfbrunnen.');
    expect(html).toContain('hud-info-blocked');
    expect(EMOJI.test(html)).toBe(false);
  });

  for (const form of ['desktop', 'tv', 'phone-portrait', 'phone-landscape'] as const) {
    it(`${form}: Infokarte hat Platz, überlappt nichts und liegt in der Grundaufstellung`, () => {
      const size = form === 'phone-portrait' ? [390, 844] : form === 'phone-landscape' ? [844, 390] : form === 'tv' ? [1920, 1080] : [1280, 800];
      const result = placeWidgets(DEFAULT_LAYOUTS[form]!, size[0]!, size[1]!, {}, 1, { widgets: ['menuButton', 'people', 'minimap', 'info'] });
      expect(result.missing).toEqual([]);
      const info = result.rects.find((r) => r.widget === 'info')!;
      expect(info.width).toBeGreaterThan(150);
      for (const other of result.rects.filter((r) => r.widget !== 'info')) {
        const apart = info.x + info.width <= other.x || other.x + other.width <= info.x || info.y + info.height <= other.y || other.y + other.height <= info.y;
        expect(apart).toBe(true);
      }
    });
  }
});

describe('Abnutzungsbalken', () => {
  const labels = ['wie neu', 'gebraucht', 'abgenutzt', 'braucht Pflege'];

  it('füllt Stufen von voll (wie neu) bis eine (braucht Pflege) und begrenzt ungültige Stufen', () => {
    expect([0, 1, 2, 3].map((s) => wearMeter(s, labels).filled)).toEqual([4, 3, 2, 1]);
    expect(wearMeter(9, labels).label).toBe('braucht Pflege');
    expect(wearMeter(-2, labels).label).toBe('wie neu');
    expect(wearMeter(Number.NaN, labels).filled).toBe(4);
    expect(meterSpeech(wearMeter(1, labels))).toBe(', gebraucht');
    expect(meterSpeech(null)).toBe('');
  });

  const items: ItemDef[] = [
    { id: 'axt', name: 'Axt', category: 'werkzeug', text: '', icon: { kind: 'swatch', color: '#b98a52' }, maxStack: 1, tags: ['werkzeug'] },
    { id: 'holz', name: 'Holz', category: 'natur', text: '', icon: { kind: 'swatch', color: '#7a5230' }, maxStack: 99 },
  ];
  const beutel: Containers = { beutel: createContainer({ id: 'beutel', label: 'Beutel', form: 'pouch', size: 4, authority: 'local' }, { kind: 'player', id: 'p0' }) };
  const hotbar = { id: 'leiste', label: 'Leiste', slots: [{ kind: 'item' as const, item: 'axt' }, { kind: 'item' as const, item: 'holz' }], counts: ['beutel'], editable: false };

  it('hängt den Balken nur an Plätze, für die die Welt einen liefert, und nennt die Stufe im Vorlesetext', () => {
    const slots = resolveHotbar(hotbar, beutel, items, [], (item) => (item === 'axt' ? wearMeter(2, labels) : null));
    expect(slots[0]!.meter).toEqual({ kind: 'wear', segments: 4, filled: 2, label: 'abgenutzt' });
    expect(slots[0]!.speech).toContain(', abgenutzt');
    expect(slots[1]!.meter).toBeUndefined();
    expect(slots[1]!.speech).not.toContain('abgenutzt');
    expect(resolveHotbar(hotbar, beutel, items)[0]!.meter).toBeUndefined();
  });

  it('zeichnet Stufen am Platz und das Werkzeug in der Hand mit Wort für den Vorleser', () => {
    const slots = resolveHotbar(hotbar, beutel, items, [], (item) => (item === 'axt' ? wearMeter(1, labels) : null));
    const html = renderToStaticMarkup(createElement(Hotbar, { slots, selected: 0, onSelect: () => undefined, label: 'Blockauswahl', items, held: { label: 'Axt Holz', icon: items[0]!.icon, meter: wearMeter(3, labels) } }));
    expect(html).toContain('data-hud-meter="wear"');
    expect(html).toContain('data-hud-meter-filled="3"');
    expect(html).toContain('data-hud-meter-filled="1"');
    expect(html).toContain('aria-label="In der Hand: Axt Holz, braucht Pflege"');
    expect(EMOJI.test(html)).toBe(false);
  });
});
