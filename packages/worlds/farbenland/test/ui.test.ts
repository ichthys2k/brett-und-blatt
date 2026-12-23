import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { FLAG_UNBUILT } from '@brett-und-blatt/strategie/light';
import { describe, expect, it } from 'vitest';
import { createLand, landGame, type LandCommand, type LandState } from '../src/rules';
import { LandActions, type ActionHooks } from '../src/ui/actions';
import { deckFor } from '../src/ui/deck';
import { demoOf } from '../src/ui/demo';
import { missingText } from '../src/ui/kinds';
import { contextOrder, tapSelects, trainerFor } from '../src/ui/orders';
import { sceneryOf } from '../src/ui/scenery';
import { LandSession } from '../src/ui/session';
import { TIPS, finishTip, nextTip, parseTips } from '../src/ui/tips';

/* Ansicht ohne Browser: Sitzung, Handlungen und Fußleiste an echten Rahmen der Regeln. */

function play() {
  const state: LandState = landGame.create({ minutes: 6, bots: 'leicht', land: 'wiese' }, [{ id: 'ich', name: 'Ich', team: 1, pick: '' }], 'ansicht');
  const session = new LandSession();
  const land = createLand('wiese', 'ansicht');
  session.begin(1);
  let n = 0;
  const frame = () => session.apply(landGame.frame(state, 'ich', (n += 1)), n * 125);
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 20; i += 1) {
      landGame.tick(state, 0.05);
      if (i % 3 === 0) frame();
    }
    for (let i = 0; i < 4; i += 1) frame();
  };
  const said: string[] = [];
  const sent: LandCommand[] = [];
  const hooks: ActionHooks = {
    send: (c) => {
      expect(landGame.validCommand(c), JSON.stringify(c)).toBe(true);
      sent.push(c);
      landGame.command(state, 'ich', c);
    },
    sound: () => undefined,
    say: (t) => void said.push(t),
    shake: () => undefined,
    tip: () => undefined,
    openMap: () => undefined,
    openPhrases: () => undefined,
  };
  const actions = new LandActions(session, land, hooks);
  run(0.2);
  return { state, session, land, actions, run, said, sent };
}

describe('Farbenland: Sitzung und Handlungen', () => {
  it('zeigt Haus, Bauern und Läufer aus dem ersten Rahmen', () => {
    const { session } = play();
    expect(session.ownBuildings('haus')).toHaveLength(1);
    expect(session.ownUnits('bauer').length).toBeGreaterThanOrEqual(4);
    expect(session.ground.paint!.some((v) => v === 1)).toBe(true);
    session.dispose();
  });

  it('bildet aus, baut eine Mühle und lässt sammeln', () => {
    const { session, actions, land, run, sent, state } = play();
    actions.train('bauer', 1);
    actions.select(session.ownUnits('bauer').map((v) => v.id));
    expect(deckFor(session).page).toBe('bauern');
    actions.deck('buildPage');
    expect(deckFor(session).page).toBe('bauen');
    actions.deck('build:muehle');
    expect(session.targeting).toEqual({ mode: 'build', building: 'muehle' });
    const spot = actions.freeSpot('muehle', land.homes[1][0], land.homes[1][1] - 4);
    expect(actions.canPlaceAt('muehle', spot.x, spot.z)).toBe(true);
    actions.target(spot.x, spot.z, null);
    expect(session.targeting).toBeNull();
    const bloom = session.book.list.find((v) => v.team === 0)!;
    actions.context(bloom.id, bloom.x, bloom.z, true);
    run(40);
    expect(sent.map((c) => c.c)).toEqual(['train', 'build', 'use']);
    expect(session.ownBuildings('muehle', true)).toHaveLength(1);
    expect(state.units.filter((u) => u.team === 1 && u.kind === 0).length).toBeGreaterThanOrEqual(6);
    session.dispose();
  });

  it('lehnt einen Bauplatz auf dem Haus mit Worten ab', () => {
    const { session, actions, land, said, sent } = play();
    actions.select(session.ownUnits('bauer').map((v) => v.id));
    actions.deck('buildPage');
    actions.deck('build:muehle');
    actions.target(land.homes[1][0], land.homes[1][1], null);
    expect(sent).toHaveLength(0);
    expect(said).toHaveLength(1);
    session.dispose();
  });

  it('merkt und ruft Gruppen, Esc hebt erst das Ziel und dann die Auswahl auf', () => {
    const { session, actions } = play();
    const ids = session.ownUnits('bauer').slice(0, 2).map((v) => v.id);
    actions.select(ids);
    actions.group(0, true);
    actions.clear();
    actions.group(0, false);
    expect([...session.live.selected].sort()).toEqual([...ids].sort());
    actions.deck('go');
    expect(actions.escape()).toBe(true);
    expect(session.targeting).toBeNull();
    expect(session.live.selected.size).toBe(2);
    actions.escape();
    expect(session.live.selected.size).toBe(0);
    session.dispose();
  });

  it('Rechtsklick schickt Figuren ohne Ziel los und setzt am Haus den Sammelpunkt', () => {
    const { session, actions } = play();
    actions.select(session.ownUnits('laeufer').map((v) => v.id));
    expect(contextOrder(session, undefined, 0, 0)!.commands[0]).toMatchObject({ c: 'go', x: 0, z: 0 });
    actions.select(session.ownBuildings('haus').map((v) => v.id));
    expect(contextOrder(session, undefined, 3, 4)!.commands[0]).toMatchObject({ c: 'rally', x: 3, z: 4 });
    expect(trainerFor(session, 'bauer')?.id).toBe(session.ownBuildings('haus')[0]!.id);
    expect(trainerFor(session, 'springer')).toBeNull();
    session.dispose();
  });

  it('gesperrte Befehle nennen einen Grund, alle Knöpfe passen ins Raster', () => {
    const { session, actions } = play();
    const pages = [
      () => actions.clear(),
      () => actions.select(session.ownUnits('bauer').map((v) => v.id)),
      () => actions.deck('buildPage'),
      () => actions.select(session.ownUnits('laeufer').map((v) => v.id)),
      () => actions.select(session.ownBuildings('haus').map((v) => v.id)),
    ];
    for (const page of pages) {
      page();
      const grid = deckFor(session).modes[0]!.grid;
      expect(grid.length).toBeLessThanOrEqual(9);
      for (const c of grid) if (c?.disabled) expect(c.reason, c.id).toBeTruthy();
    }
    session.dispose();
  });

  it('deckt am Ende die ganze Karte auf', () => {
    const { session, state, run } = play();
    state.time = state.len - 0.1;
    run(0.5);
    expect(session.frame!.over).not.toBeNull();
    expect(session.ground.fog!.every((v) => v === session.ground.fog![0])).toBe(true);
    session.dispose();
  });
});

describe('Farbenland: Beiwerk der Ansicht', () => {
  it('Anleitung hakt ab, überspringt Bekanntes und verträgt kaputte Einträge', () => {
    expect(parseTips('{kaputt')).toEqual({ done: [], off: false });
    expect(parseTips('{"done":["waehlen","unbekannt"],"off":false}').done).toEqual(['waehlen']);
    const s = finishTip(parseTips(null), 'muehle');
    expect(nextTip(s)!.id).toBe('figuren');
    expect(finishTip(s, 'muehle')).toBe(s);
    expect(nextTip({ done: TIPS.map((t) => t.id), off: false })).toBeNull();
    expect(nextTip({ done: [], off: true })).toBeNull();
  });

  it('nennt fehlende Vorräte in Worten', () => {
    expect(missingText({ color: 50, wood: 30 }, { color: 40, wood: 0 })).toBe('Es fehlen 10 Farbe und 30 Holz');
    expect(missingText({ color: 50, wood: 0 }, { color: 50, wood: 0 })).toBeNull();
  });

  it('jede Landschaft hat Kulisse und ein Bild für die Aufstellung', () => {
    for (const theme of ['wiese', 'herbst', 'strand'] as const) {
      const land = createLand(theme, 'kulisse');
      const parts = sceneryOf(land);
      expect(parts.length).toBeGreaterThan(20);
      expect(parts.every((p) => p.pos.every(Number.isFinite))).toBe(true);
      expect(demoOf(land).book.list.length).toBeGreaterThan(5);
    }
  });

  it('die Texte der Ansicht bleiben friedlich', () => {
    const dir = fileURLToPath(new URL('../src/ui', import.meta.url));
    for (const file of readdirSync(dir).filter((f) => /\.tsx?$/.test(f))) {
      const text = readFileSync(`${dir}/${file}`, 'utf8').toLowerCase();
      for (const word of HUD_VIOLENCE_WORDS) expect(text.includes(word), `${file}: ${word}`).toBe(false);
    }
  });
});

describe('Farbenland: Antippen mit Auswahl', () => {
  it('wählt ein fertiges eigenes Gebäude, statt die Figuren hinzuschicken', () => {
    const { session, actions } = play();
    const house = session.ownBuildings('haus')[0]!;
    actions.select(session.ownUnits('bauer').map((v) => v.id));
    expect(tapSelects(session, house)).toBe(true);
    actions.select([house.id]);
    expect(session.selectedUnits()).toHaveLength(0);
    expect(session.selectedBuildings().map((v) => v.id)).toEqual([house.id]);
    session.dispose();
  });

  it('lässt Bauern an einer Baustelle arbeiten, andere Figuren wählen sie an', () => {
    const { session, actions } = play();
    const site = { ...session.ownBuildings('haus')[0]!, flags: FLAG_UNBUILT };
    actions.select(session.ownUnits('bauer').map((v) => v.id));
    expect(tapSelects(session, site)).toBe(false);
    actions.select(session.ownUnits('laeufer').map((v) => v.id));
    expect(tapSelects(session, site)).toBe(true);
    session.dispose();
  });
});
