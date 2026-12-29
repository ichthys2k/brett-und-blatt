// @vitest-environment node
/** Weltmenü und Leuteband (Vorhaben #1964, G1 #1966): reine Regeln, Lage in der Aufstellung und das gezeichnete Markup. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PeopleBand } from '../src/PeopleBand';
import { WorldMenu, WorldMenuDialog } from '../src/WorldMenu';
import {
  DEFAULT_LAYOUTS,
  WORLD_MENU_SECTIONS,
  isReservedInput,
  orderPeople,
  peopleSummary,
  personStatus,
  placeWidgets,
  sortMenuSections,
  worldMenuProblems,
  type PeoplePerson,
} from '../src/light';

const EMOJI = /\p{Extended_Pictographic}/u;

describe('Weltmenü: Regeln', () => {
  it('verlangt Zurück und die Wahl der Knöpfe', () => {
    expect(worldMenuProblems(undefined)).toEqual(['Weltmenü fehlt (HudSpec.menu)']);
    expect(worldMenuProblems({ sections: ['view', 'layout'] })).toContain('Weltmenü ohne Zurück (Abschnitt back)');
    expect(worldMenuProblems({ sections: ['back', 'view'] })).toContain('Weltmenü ohne Wahl der Knöpfe (Abschnitt layout)');
    expect(worldMenuProblems({ sections: ['back', 'layout', 'back'] })).toContain('Weltmenü: Abschnitt doppelt');
    expect(worldMenuProblems({ sections: ['back', 'view', 'layout', 'room'] })).toEqual([]);
  });

  it('ordnet Abschnitte in fester Reihenfolge, eigene zuletzt, doppelte einmal', () => {
    const sorted = sortMenuSections([{ id: 'eigen' }, { id: 'room' }, { id: 'back' }, { id: 'view' }, { id: 'room' }]);
    expect(sorted.map((s) => s.id)).toEqual(['back', 'view', 'room', 'eigen']);
    expect(WORLD_MENU_SECTIONS[0]).toBe('back');
  });

  it('Sprechtaste P ist für Welten gesperrt (Tastenkonflikt T, G0)', () => {
    expect(isReservedInput('key:KeyP')).toBe(true);
    expect(isReservedInput('key:KeyT')).toBe(false);
  });
});

describe('Aufstellung: Menüknopf oben links, Leuteband oben rechts', () => {
  for (const form of ['desktop', 'tv', 'phone-portrait'] as const) {
    it(form, () => {
      const size = form === 'phone-portrait' ? [390, 844] : [1920, 1080];
      const result = placeWidgets(DEFAULT_LAYOUTS[form]!, size[0]!, size[1]!, {}, 1, { widgets: ['menuButton', 'people', 'goal'] });
      const menu = result.rects.find((r) => r.widget === 'menuButton')!;
      const people = result.rects.find((r) => r.widget === 'people')!;
      expect(menu.x).toBeLessThan(size[0]! / 4);
      expect(menu.y).toBeLessThan(80);
      expect(people.x + people.width).toBeGreaterThan(size[0]! - 80);
      expect(people.y).toBeLessThan(80);
      expect(menu.targetSize).toBeGreaterThanOrEqual(44);
    });
  }
});

const PEOPLE: PeoplePerson[] = [
  { id: 'r1', name: 'Tom', canMute: true, canHide: true, canReport: true },
  { id: 'p2', name: 'Lena', party: true, speaking: true, canMute: true },
  { id: 'r0', name: 'Ich', you: true },
  { id: 'p1', name: 'Du', party: true, you: true },
  { id: 'r2', name: 'Mia', muted: true, canMute: true },
];

describe('Leuteband: Regeln', () => {
  it('Party zuerst, in jeder Gruppe ich zuerst, sonst stabil', () => {
    expect(orderPeople(PEOPLE).map((p) => p.id)).toEqual(['p1', 'p2', 'r0', 'r1', 'r2']);
  });

  it('Kurztext und Zustand in Worten', () => {
    expect(peopleSummary(PEOPLE)).toBe('Party 2, 2 Mitspieler, Lena spricht');
    expect(personStatus({ id: 'x', name: 'X', party: true, speaking: true, muted: true })).toBe('Party · spricht · für dich stumm');
    expect(peopleSummary([])).toBe('0 Mitspieler');
  });
});

describe('Markup', () => {
  it('WorldMenu: zwei Knöpfe mit Namen, ohne Emoji', () => {
    const html = renderToStaticMarkup(createElement(WorldMenu, { title: 'Welt', onBack: () => undefined, sections: [], compact: false }));
    expect(html).toContain('data-hud-world-menu=""');
    expect(html).toContain('aria-label="Menü (Esc)"');
    expect(html).toContain('aria-label="Zurück"');
    expect(html).not.toMatch(EMOJI);
  });

  it('WorldMenuDialog: Verlassen zuletzt, Knöpfe am Bildschirm immer, Einträge mit data-Attributen', () => {
    const html = renderToStaticMarkup(
      createElement(WorldMenuDialog, {
        title: 'Welt',
        onBack: () => undefined,
        onClose: () => undefined,
        sections: [
          { id: 'world', items: [{ id: 'wetter', label: 'Wetter', checked: true, onToggle: () => undefined }] },
          { id: 'view', items: [{ id: 'ego', label: 'Ego', pressed: true, onSelect: () => undefined, attrs: { 'data-camera': 'first' } }] },
          { id: 'room', items: [] },
        ],
      }),
    );
    const order = [...html.matchAll(/data-hud-menu-section="([a-z]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(['view', 'layout', 'world', 'back']);
    expect(html).toContain('data-camera="first"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('data-hud-layout-picker');
    expect(html).not.toMatch(EMOJI);
  });

  it('WorldMenuDialog mit Unterseiten: Hauptseite kurz, Seiten mit Reitern und Wahl', () => {
    const basis = {
      title: 'Welt',
      onBack: () => undefined,
      onClose: () => undefined,
      sections: [],
      footer: [{ id: 'hilfe', label: 'Hilfe', onSelect: () => undefined }],
      pages: [
        { id: 'orte', title: 'Orte', icon: 'landkarte' as const, tabs: [{ id: 'stadt', title: 'Stadt', items: [{ id: 'markt', label: 'Markt', choices: [{ label: 'Hinreisen', onSelect: () => undefined }] }] }] },
        { id: 'einstellungen', title: 'Einstellungen', settings: true },
      ],
    };
    const html = (initialPage?: string) => renderToStaticMarkup(createElement(WorldMenuDialog, { ...basis, initialPage }));
    const haupt = html();
    expect(haupt).toContain('data-hud-menu-page="orte"');
    expect(haupt).toContain('data-hud-menu-page="einstellungen"');
    expect(haupt).toContain('data-hud-menu-item="hilfe"');
    expect(haupt).not.toContain('data-hud-layout-picker');
    expect(haupt).not.toContain('Markt');
    const orte = html('orte');
    expect(orte).toContain('data-hud-menu-up');
    expect(orte).toContain('data-hud-menu-tab="stadt"');
    expect(orte).toContain('aria-expanded="false"');
    expect(orte).not.toContain('data-hud-menu-item="back"');
    expect(html('einstellungen')).toContain('data-hud-layout-picker');
  });

  it('PeopleBand: Gesichter in Reihenfolge, Rest als +n, Vorleser-Text', () => {
    const html = renderToStaticMarkup(createElement(PeopleBand, { people: PEOPLE, maxFaces: 3 }));
    expect(html).toContain('aria-label="Leute: Party 2, 2 Mitspieler, Lena spricht"');
    expect(html).toContain('+2');
    expect((html.match(/class="hud-face"/g) ?? []).length).toBe(3);
    expect(html.indexOf('>D<')).toBeLessThan(html.indexOf('>L<'));
    expect(html).not.toMatch(EMOJI);
  });

  it('PeopleBand allein: „Allein“ statt Gesichter, Umwelt und Werkzeuge im Band', () => {
    const html = renderToStaticMarkup(createElement(PeopleBand, { people: [], env: createElement('span', null, 'Mittag'), tools: createElement('button', null, 'Sprache') }));
    expect(html).toContain('Allein');
    expect(html).toContain('Mittag');
    expect(html).toContain('Sprache');
  });
});
