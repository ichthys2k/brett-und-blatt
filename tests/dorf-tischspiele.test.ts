/// <reference types="vite/client" />
/*
 * Dorftische (D2 #1896): Die Spieleliste `packages/worlds/dorf/src/tischSpiele.json` bleibt mit Bibliothek und Server
 * in Einklang (Steckbrief, `tisch.ts`, Online-Spiele, Rubriken) und enthält nichts mit Freitext für Fremde.
 */
import { describe, expect, it } from 'vitest';
import type { GameInfo } from '../packages/engine/src/types';
import { CATEGORIES } from '../apps/web/src/lib/rubriken';
import { TISCH_AUSGESCHLOSSEN, TISCH_SPIELE } from '../packages/worlds/dorf/src/tische';
import { onlineGames } from '../apps/server/src/games';

const metas = import.meta.glob<GameInfo>('../packages/games/*/src/meta.ts', { eager: true, import: 'meta' });
const tischFiles = import.meta.glob('../packages/games/*/src/tisch.ts');
const hasTisch = new Set(Object.keys(tischFiles).map((p) => p.split('/')[3]!));
const infoById = new Map(Object.values(metas).map((m) => [m.id, m]));
const online = new Set(onlineGames.map((g) => g.info.id));

const RUBRIK_JE_KATEGORIE = { board: 'brett', cards: 'karten', family: 'familie' } as const;

describe('Dorftische: Spieleliste', () => {
  it('stimmt je Eintrag mit Steckbrief, Tisch-Baukasten und Server überein', () => {
    for (const s of TISCH_SPIELE) {
      const info = infoById.get(s.id);
      expect(info, s.id).toBeDefined();
      expect(info!.name, s.id).toBe(s.name);
      expect(info!.players.min, s.id).toBe(s.min);
      expect(info!.players.max, s.id).toBe(s.max);
      expect(info!.draft, s.id).toBeFalsy();
      expect(info!.unlisted, s.id).toBeFalsy();
      expect(hasTisch.has(s.id), `${s.id} hat tisch.ts`).toBe(true);
      expect(online.has(s.id), `${s.id} ist online`).toBe(true);
    }
  });

  it('enthält jedes Brett-, Karten- und Familienspiel mit Tisch und Online-Modus, außer den ausgeschlossenen', () => {
    const ids = new Set(TISCH_SPIELE.map((s) => s.id));
    for (const cat of CATEGORIES) {
      const rubrik = RUBRIK_JE_KATEGORIE[cat.id as keyof typeof RUBRIK_JE_KATEGORIE];
      if (!rubrik) continue;
      for (const id of cat.gameIds) {
        const info = infoById.get(id);
        const eligible = info && !info.draft && !info.unlisted && hasTisch.has(id) && online.has(id) && !TISCH_AUSGESCHLOSSEN.includes(id);
        if (eligible) {
          expect(ids.has(id), `${id} fehlt in tischSpiele.json`).toBe(true);
          expect(TISCH_SPIELE.find((s) => s.id === id)!.rubrik, id).toBe(rubrik);
        } else expect(ids.has(id), `${id} gehört nicht auf die Liste`).toBe(false);
      }
    }
  });

  it('hat kein Spiel mit Freitext und keines, das mehr als vier Plätze mindestens braucht', () => {
    for (const id of TISCH_AUSGESCHLOSSEN) expect(TISCH_SPIELE.some((s) => s.id === id), id).toBe(false);
    for (const s of TISCH_SPIELE) expect(s.min, s.id).toBeLessThanOrEqual(4);
  });
});
