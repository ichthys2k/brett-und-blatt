// @vitest-environment node
/** Bausteine der Strategie-Spiele: gezeichnetes Markup (Namen für Vorleser, Sperrgründe, keine Emoji, keine Gewaltwörter). */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// `KnsDialog` braucht React aus dem UI-Paket und ein DOM; für das Markup genügt sein Inhalt.
vi.mock('@brett-und-blatt/ui', async (original) => ({
  ...(await original<object>()),
  KnsDialog: ({ title, children }: { title: string; children: unknown }) => createElement('div', { role: 'dialog' }, createElement('h2', null, title), children as never),
}));

import { AbilityBar } from '../src/AbilityBar';
import { AlertStrip } from '../src/AlertStrip';
import { ControlGroups } from '../src/ControlGroups';
import { PhraseWheel } from '../src/PhraseWheel';
import { ProductionPanel } from '../src/ProductionPanel';
import { ResourceBar } from '../src/ResourceBar';
import { ScoreBar } from '../src/ScoreBar';
import { ShopWindow } from '../src/ShopWindow';
import { StratFrame } from '../src/StratFrame';
import { StrategyMap } from '../src/StrategyMap';
import { TeamBoard } from '../src/TeamBoard';
import { UnitCards } from '../src/UnitCards';
import { HUD_VIOLENCE_WORDS, symbolIcon } from '../src/light';

const noop = () => undefined;
const icon = symbolIcon('bauer');

const views: Record<string, [ReactElement, readonly string[]]> = {
  AbilityBar: [
    createElement(AbilityBar, {
      abilities: [{ id: 'q', name: 'Sprung', icon, key: 'Q', hint: 'Springt', cooldown: 4, cooldownMax: 8, ready: false, rank: 1, maxRank: 4, canLevel: true, reason: 'Noch nicht gelernt' }],
      onPress: noop,
      onLevel: noop,
      compact: true,
    }),
    ['data-hud-ability="q"', 'noch 4 Sekunden', 'Noch nicht gelernt', 'Sprung verbessern', 'aria-disabled="true"'],
  ],
  ResourceBar: [createElement(ResourceBar, { items: [{ id: 'h', label: 'Holz', icon, value: 3, max: 9, gain: 2, low: true }] }), ['Holz: 3 von 9, Zuwachs 2, wird knapp']],
  ScoreBar: [
    createElement(ScoreBar, { left: { name: 'Team Brett', share: 0.4, color: '#2f66c4', mark: 'karo' }, right: { name: 'Team Blatt', share: 0.3, color: '#d9681d', mark: 'blatt' }, timeLeft: 65 }),
    ['Team Brett 40 Prozent, Team Blatt 30 Prozent. Noch 1 Minuten 5 Sekunden', '1:05'],
  ],
  ProductionPanel: [createElement(ProductionPanel, { title: 'Haus', icon, queue: [{ key: 'a', icon, label: 'Bauer', progress: 0.5 }], max: 3, onCancel: noop }), ['Bauer abbrechen, Platz 1, 50 Prozent fertig', 'Warteschlange: 1 von 3']],
  UnitCards: [createElement(UnitCards, { units: [{ id: 'a', name: 'Bauer', icon, dry: 0 }], onPick: noop }), ['Bauer, nass']],
  ControlGroups: [createElement(ControlGroups, { groups: [{ count: 3 }, { count: 0 }], onGroup: noop, onStoreToggle: noop }), ['Gruppe 1: 3 wählen', 'Gruppe 2: leer']],
  AlertStrip: [createElement(AlertStrip, { alerts: [{ id: 'a', text: 'Fertig', tone: 'good', onGo: noop }, { id: 'b', text: 'Weg', tone: 'info', gone: true }], onDismiss: noop }), ['Hin zu: Fertig']],
  PhraseWheel: [createElement(PhraseWheel, { open: true, pings: [{ id: 'hilfe', label: 'Hilfe bitte', icon }], phrases: ['Ich komme!'], onPing: noop, onPhrase: noop, onClose: noop }), ['Hilfe bitte', 'Ich komme!']],
  StrategyMap: [createElement(StrategyMap, { size: 120, bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 }, version: 0, points: [], teamColors: ['#000', '#fff'], onLook: noop, label: 'Karte' }), ['aria-label="Karte"']],
  TeamBoard: [
    createElement(TeamBoard, { title: 'Teams', onClose: noop, teams: [{ name: 'Team Brett', color: '#00f', mark: 'karo', total: '2 Fahnen', members: [{ id: 'm', name: 'Mika', icon, level: 2, state: 'unterwegs', dry: 0.5, mine: true }] }] }),
    ['Stufe 2 · unterwegs', '(du)', '50 Prozent trocken'],
  ],
  ShopWindow: [
    createElement(ShopWindow, { title: 'Bude', purse: { icon, label: 'Kekse', value: 10 }, items: [{ id: 'x', name: 'Schal', icon, cost: 30, text: 'Warm', afford: false }], slots: [{ name: 'Tee', icon }, {}], onBuy: noop, onSell: noop, onClose: noop }),
    ['Es fehlen 20 Kekse', 'Tee zurückgeben', 'Platz 2: leer'],
  ],
  StratFrame: [createElement(StratFrame, { form: 'desktop', map: 'KARTE', commands: 'BEFEHLE' }), ['hud-strat-footer', 'data-strat-slot="map"']],
};

describe('Bausteine der Strategie-Spiele', () => {
  for (const [name, [element, expected]] of Object.entries(views)) {
    it(`${name} lässt sich zeichnen`, () => {
      const html = renderToStaticMarkup(element);
      for (const text of expected) expect(html).toContain(text);
      expect(/\p{Extended_Pictographic}/u.test(html.replace(/★/g, ''))).toBe(false);
      const text = html.replace(/<[^>]*>/g, ' ').toLowerCase();
      for (const word of HUD_VIOLENCE_WORDS) expect(text).not.toContain(word);
    });
  }
});
