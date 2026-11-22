/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

// Seit #697 gibt es nur noch die Konsolen-Turnierseite (`console/tournament/`).
const sources = import.meta.glob<string>('../apps/web/src/console/tournament/*.tsx', { eager: true, query: '?raw', import: 'default' });
const setup = Object.entries(sources).find(([path]) => path.endsWith('/TournamentSetup.tsx'))?.[1] ?? '';
const play = Object.entries(sources).find(([path]) => path.endsWith('/TournamentPlay.tsx'))?.[1] ?? '';

describe('Turnierseite bindet ihre Bausteine ein (#551, #552)', () => {
  it('„Leitung übergeben“ und „Serie zuordnen“ nur für die Hauptleitung, Übergabe nur mit Netz', () => {
    expect(setup).toMatch(/const leader = view\.isLeader && !view\.helperRole;/);
    expect(setup).toMatch(/\{leader && !offline && \(\s*<KnsSection title=\{`🔑 \$\{t\('tournament\.transferTitle'\)\}`\}/);
    expect(setup).toMatch(/send\(\{ type: 'attachSeries', link: seriesLink \}\)/);
    expect(setup).toMatch(/send\(\{ type: 'detachSeries' \}\)/);
  });

  it('Kalenderknöpfe hängen an feststehenden Zeiten, nicht an „Drucken und Export“', () => {
    expect(play).toMatch(/hasCalendarTimes\(view, false\)/);
  });
});
