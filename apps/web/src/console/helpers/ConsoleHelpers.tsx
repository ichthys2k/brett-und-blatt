import { KnsGrid, KnsPage, KnsSection, KnsSplit, KnsTile } from '@brett-und-blatt/ui';
import type { HelperTool } from '../../lib/helpers';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { consoleArt, type ConsoleArtName } from '../consoleArt';
import { ConsoleDice, ConsoleRandom, ConsoleScorepad, ConsoleStarter, ConsoleTimer } from './HelperTools';
import { ConsoleInitiative } from './Initiative';
import { ConsoleLifePoints } from './LifePoints';

const TOOLS: readonly { id: HelperTool; emoji: string; art: ConsoleArtName; title: string; description: string }[] = [
  { id: 'wuerfel', art: 'helfer-wuerfel', emoji: '🎲', title: 'Würfel', description: 'W2 bis W100, eigene Seiten, Formeln wie 2W6+3, Vorteil und gespeicherte Würfe' },
  { id: 'zufall', art: 'helfer-muenze', emoji: '🪙', title: 'Münze & Zufall', description: 'Münze, Zahl von–bis, Liste, Zufallstabellen und Glücksrad' },
  { id: 'startspieler', art: 'helfer-startspieler', emoji: '👆', title: 'Startspieler & Teams', description: 'Namen oder Finger auflegen, Teams auslosen' },
  { id: 'uhren', art: 'helfer-sanduhr', emoji: '⏳', title: 'Sanduhr & Zugzeit', description: 'Sanduhr und Schachuhr für 2 bis 6' },
  { id: 'punkte', art: 'helfer-punkte', emoji: '📝', title: 'Punktezettel', description: 'Runden, Summen und Rangliste' },
  { id: 'leben', art: 'helfer-leben', emoji: '❤️', title: 'Lebenspunkte', description: 'Punkte für Figuren und Spieler, Schaden, Heilung, Rückgängig' },
  { id: 'initiative', art: 'helfer-kampf', emoji: '⚔️', title: 'Initiative', description: 'Wer im Kampf dran ist – Reihenfolge, Runden und Zustände' },
];

/**
 * Spielhelfer in der Konsole (#651, U13): Übersicht im Muster „Bibliothek“ (eine Kachel je Helfer), ein Helfer im
 * Muster „Werkzeug“ mit den übrigen Helfern als Kategorien links bzw. oben.
 */
export function ConsoleHelpers({ tool }: { tool?: HelperTool }) {
  const active = TOOLS.find((t) => t.id === tool);
  return (
    <ConsoleFrame tab="library">
      <KnsPage title={active ? `${active.emoji} ${active.title}` : '🎲 Spielhelfer'} subtitle={active ? active.description : 'Einfache Tischwerkzeuge für echte Brettspiele und den Unterricht – offline nutzbar.'}>
        {active ? (
          <KnsSplit label="Helfer" nav={TOOLS.map((t) => ({ id: t.id, icon: t.emoji, label: t.title }))} current={active.id} onSelect={(id) => navigate(paths.helper(id as HelperTool))}>
            <div className="kns-tool">
              {active.id === 'wuerfel' && <ConsoleDice />}
              {active.id === 'zufall' && <ConsoleRandom />}
              {active.id === 'startspieler' && <ConsoleStarter />}
              {active.id === 'uhren' && <ConsoleTimer />}
              {active.id === 'punkte' && <ConsoleScorepad />}
              {active.id === 'initiative' && <ConsoleInitiative />}
              {active.id === 'leben' && <ConsoleLifePoints />}
            </div>
          </KnsSplit>
        ) : (
          <KnsSection>
            <KnsGrid label="Spielhelfer">
              {TOOLS.map((t) => (
                <li key={t.id}>
                  <KnsTile href={paths.helper(t.id)} art={consoleArt(t.art, t.emoji)} title={t.title} meta={t.description} variant="link" data-kns-autofocus={t.id === 'wuerfel' ? '' : undefined} />
                </li>
              ))}
            </KnsGrid>
          </KnsSection>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}
