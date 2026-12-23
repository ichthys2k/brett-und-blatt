import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { antGame, createAntMap, kindOf, sourceOf, type AntCommand, type AntState } from '../src/rules';
import { AntActions, type ActionHooks } from '../src/ui/actions';
import { deckFor } from '../src/ui/deck';
import { sceneryOf } from '../src/ui/scenery';
import { AntSession } from '../src/ui/session';

/* Ansicht ohne Browser: Sitzung, Handlungen und Fußleiste an echten Rahmen der Regeln. */

function play() {
  const state: AntState = antGame.create({ bots: 'leicht', goal: 1000 }, [{ id: 'ich', name: 'Ich', team: 1, pick: '' }], 'ansicht');
  const session = new AntSession();
  session.begin(1);
  let n = 0;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 20; i += 1) {
      antGame.tick(state, 0.05);
      if (i % 3 === 0) session.apply(antGame.frame(state, 'ich', (n += 1)), n * 125);
    }
    for (let i = 0; i < 4; i += 1) session.apply(antGame.frame(state, 'ich', (n += 1)), n * 125);
  };
  const said: string[] = [];
  const sent: AntCommand[] = [];
  const hooks: ActionHooks = {
    send: (c) => {
      expect(antGame.validCommand(c), JSON.stringify(c)).toBe(true);
      sent.push(c);
      antGame.command(state, 'ich', c);
    },
    sound: () => undefined,
    say: (t) => void said.push(t),
    shake: () => undefined,
    tip: () => undefined,
    openMap: () => undefined,
  };
  const actions = new AntActions(session, hooks);
  run(0.2);
  return { state, session, actions, run, said, sent };
}

describe('Ameisenbau: Sitzung und Handlungen', () => {
  it('zeigt Königin, Arbeiterinnen und nahe Krümel aus dem ersten Rahmen', () => {
    const { session } = play();
    expect(session.book.list.filter((v) => kindOf(v.kind) === 'koenigin' && v.team === 1)).toHaveLength(1);
    expect(session.ownUnits('arbeiterin').length).toBeGreaterThanOrEqual(4);
    expect(session.book.list.some((v) => sourceOf(v.kind) !== null)).toBe(true);
    session.dispose();
  });

  it('gräbt ohne Auswahl, wählt den neuen Raum und richtet eine Kinderstube ein', () => {
    const { session, actions, run, sent } = play();
    actions.nextSpot();
    expect(deckFor(session).page).toBe('erde');
    actions.deck('dig');
    run(20);
    expect(deckFor(session).page).toBe('platz');
    actions.selectWorkers();
    actions.deck('gather');
    run(40);
    actions.nextSpot();
    actions.deck('build:kinderstube');
    run(40);
    expect(sent.map((c) => c.c)).toEqual(['use', 'gather', 'build']);
    expect(session.hasRoom('kinderstube')).toBe(true);
    session.dispose();
  });

  it('nennt den Grund, wenn etwas nicht geht', () => {
    const { session, actions, said, sent } = play();
    actions.hatch('waechterin');
    const far = session.book.list.find((v) => kindOf(v.kind) === 'erde' && v.x < 0 && v.extra !== 1)!;
    actions.context(far.id, far.x, far.z, false);
    expect(said).toEqual(['Braucht eine fertige Wachstube', 'Dahin führt noch kein Gang. Grabt zuerst den Block davor.']);
    expect(sent).toHaveLength(0);
    session.dispose();
  });

  it('Esc hebt erst das Ziel und dann die Auswahl auf', () => {
    const { session, actions } = play();
    actions.selectWorkers();
    actions.deck('go');
    expect(session.targeting).toEqual({ mode: 'go' });
    expect(actions.escape()).toBe(true);
    expect(session.live.selected.size).toBeGreaterThan(0);
    expect(actions.escape()).toBe(true);
    expect(actions.escape()).toBe(false);
    session.dispose();
  });

  it('gesperrte Befehle nennen einen Grund, alle Knöpfe passen ins Raster', () => {
    const { session, actions } = play();
    const queen = session.book.list.find((v) => kindOf(v.kind) === 'koenigin' && v.team === 1)!;
    for (const page of [() => actions.clear(), () => actions.selectWorkers(), () => actions.nextSpot(), () => actions.select([queen.id])]) {
      page();
      const grid = deckFor(session).modes[0]!.grid;
      expect(grid.length).toBeLessThanOrEqual(9);
      for (const c of grid) if (c?.disabled) expect(c.reason, c.id).toBeTruthy();
    }
    session.dispose();
  });
});

describe('Ameisenbau: Beiwerk der Ansicht', () => {
  it('die Landschaft nutzt nur Modelle aus dem Manifest', () => {
    const parts = sceneryOf(createAntMap('kulisse'));
    expect(parts.length).toBeGreaterThan(10);
    for (const p of parts) expect(hasKenneyModel(p), `${p.kit}/${p.model}`).toBe(true);
  });

  it('alle Texte bleiben friedlich', () => {
    for (const rel of ['../src', '../src/ui']) {
      const dir = fileURLToPath(new URL(rel, import.meta.url));
      for (const file of readdirSync(dir).filter((f) => /\.tsx?$/.test(f))) {
        const text = readFileSync(`${dir}/${file}`, 'utf8').toLowerCase();
        for (const word of HUD_VIOLENCE_WORDS) expect(text.includes(word), `${file}: ${word}`).toBe(false);
      }
    }
  });
});
