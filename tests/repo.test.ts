/// <reference types="vite/client" />
/*
 * Prüfungen über das ganze Repo: Regeln, die einzelne Spiele leicht vergessen und die
 * kein Test des Spiels selbst bemerkt (siehe Prüfbericht vom 28.10.2026).
 */
import type { GameInfo } from '../packages/engine/src/types';
import { describe, expect, it } from 'vitest';

const metas = import.meta.glob<GameInfo>('../packages/games/*/src/meta.ts', { eager: true, import: 'meta' });
const tests = import.meta.glob<string>('../packages/games/*/test*/*.test.ts', { eager: true, query: '?raw', import: 'default' });
const crests = import.meta.glob('../apps/web/src/wappen/*.webp');
const crestIds = new Set(Object.keys(crests).map((p) => p.split('/').pop()!.replace(/\.webp$/, '')));
// CSS liefert Vitest leer aus (auch mit `?raw`), deshalb direkt von der Platte lesen.
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string } } }).process.getBuiltinModule('node:fs');
const styles = Object.fromEntries(
  Object.keys(import.meta.glob('../packages/games/*/src/ui/*.css')).map((path) => [path, fs.readFileSync(new URL(path, import.meta.url), 'utf8')]),
);

/** Ordnername des Spiels aus einem Pfad wie „../packages/games/<ordner>/…“. */
const folderOf = (path: string) => path.split('/')[3]!;

/**
 * Fertige Spiele, die vorläufig ohne Wappen erscheinen (Startseite zeigt das Emoji aus dem Steckbrief).
 * Ausnahme nur mit Cornelius' Zustimmung (20.11.2026, Maulwurfsgänge, #568); sobald das Wappen da ist,
 * den Eintrag streichen – der Test unten meldet einen überflüssigen Eintrag.
 */
const WITHOUT_CREST = new Set<string>([]);

const games = Object.entries(metas).map(([path, info]) => ({ folder: folderOf(path), info }));

/** Ruft eine Testdatei die Vertragsprüfungen nur auf oder führt sie auch aus? */
function runsContractChecks(source: string): boolean {
  if (/of\s+gameContractChecks\(/.test(source)) return true;
  const assigned = /const\s+(\w+)\s*=\s*gameContractChecks\(/.exec(source);
  return assigned !== null && new RegExp(`of\\s+${assigned[1]}\\b`).test(source);
}

const allStyles = Object.keys(import.meta.glob(['../apps/*/src/**/*.css', '../packages/*/src/**/*.css', '../packages/games/*/src/**/*.css']));

describe('Repo-Regeln', () => {
  // `--color-text` gibt es nicht: Die Ersatzfarbe blieb im Dunkelmodus dunkel auf dunkel (Ergebniskarte ohne sichtbaren Text).
  it('Schriftfarbe heißt `--color-ink`, nie `--color-text`', () => {
    expect(allStyles.length).toBeGreaterThan(50);
    const wrong = allStyles.filter((path) => /--color-text\b/.test(fs.readFileSync(new URL(path, import.meta.url), 'utf8')));
    expect(wrong).toEqual([]);
  });

  it('jedes fertige Spiel führt die Vertragsprüfungen wirklich aus', () => {
    const missing = games
      .filter(({ info }) => !info.draft)
      .filter(({ folder }) => !Object.entries(tests).some(([path, source]) => folderOf(path) === folder && runsContractChecks(source)))
      .map(({ folder }) => folder);
    // `gameContractChecks(modul)` allein liefert nur die Liste der Prüfungen – sie muss mit
    // `for (const check of gameContractChecks(modul)) it(check.name, check.run)` laufen.
    expect(missing).toEqual([]);
  });

  it('jedes fertige Spiel hat ein Wappen und jedes Wappen gehört zu einem Spiel', () => {
    const missing = games
      // Unverlinkte Spiele (#759) erscheinen auf keiner Startseite und brauchen deshalb kein Wappen.
      .filter(({ info }) => !info.draft && !info.unlisted)
      .filter(({ folder }) => !crestIds.has(folder) && !WITHOUT_CREST.has(folder))
      .map(({ folder }) => folder);
    expect(missing).toEqual([]);

    const stale = [...WITHOUT_CREST].filter((id) => crestIds.has(id) || !games.some(({ folder, info }) => folder === id && !info.draft));
    expect(stale).toEqual([]);

    const gameFolders = new Set(games.map(({ folder }) => folder));
    const orphaned = [...crestIds].filter((id) => !gameFolders.has(id));
    expect(orphaned).toEqual([]);
  });

  it('Zurücknehmen mit Zustimmung nur bei offener Information und nie zusammen mit noUndo', () => {
    const wrong = Object.values(metas)
      .filter((info) => info.takeBack && (info.hiddenInformation || info.noUndo))
      .map((info) => info.id);
    expect(wrong).toEqual([]);
  });

  it('Ordnername und Spiel-id stimmen überein', () => {
    expect(games.filter(({ folder, info }) => folder !== info.id).map(({ folder }) => folder)).toEqual([]);
  });

  it('keine CSS-Klasse wird von zwei Spielen benutzt', () => {
    // Die CSS eines Spiels bleibt nach dem ersten Öffnen global aktiv. Zwei Spiele mit derselben
    // Klasse stören sich, sobald man nacheinander spielt (so zerfiel Farbe & Form nach Farbensortierer).
    const owners = new Map<string, Set<string>>();
    for (const [path, css] of Object.entries(styles)) {
      const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, name] of withoutComments.matchAll(/\.([a-zA-Z][\w-]*)/g)) {
        if (name!.startsWith('bub-')) continue; // Klassen des gemeinsamen Baukastens
        const set = owners.get(name!) ?? new Set<string>();
        set.add(folderOf(path));
        owners.set(name!, set);
      }
    }
    const shared = [...owners].filter(([, set]) => set.size > 1).map(([name, set]) => `${name}: ${[...set].sort().join(', ')}`);
    expect(shared).toEqual([]);
  });

  it('Bibel-Quiz und Wortspiele laden ihre Kataloge vom Server statt aus dem Bundle', () => {
    // Der Katalog (168 Fragen) liegt in `content/bibelquiz/fragen.txt` (Anki-Text, #792) und kommt zur Laufzeit
    // über `GameModule.prepare` – ein statischer Import würde ihn wieder ins JS-Bundle holen.
    const sources = import.meta.glob<string>('../packages/games/*/src/**/*.{ts,tsx}', {
      eager: true,
      query: '?raw',
      import: 'default',
    });
    const statisch = Object.entries(sources)
      // Nur echte Importe zählen – Hinweise im Kommentar dürfen die Datei nennen.
      .filter(([, source]) => /(?:from|import\s*\()\s*['"][^'"]*content\/(?:bibelquiz|wissensrad|wortspiele|klassenspiele)/.test(source))
      .map(([path]) => path);
    expect(statisch).toEqual([]);
  });
});
