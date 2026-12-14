import { FIGURE_CLIPS, figureFromSeed, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { KnsButton, KnsPage, KnsSection, PlayerFigure } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Prüfstand der Spielfiguren (#1579): jede Bewegung mit der eigenen Figur und Beispielfiguren, Kind und Tier. Erreichbar
 * über `#/figuren`, in keinem Menü verlinkt; Werkzeugtexte für Entwurf und Abnahme (wie `#/bausteine`), daher nicht in
 * i18n.ts. Hier fällt auf, wenn ein Teil beim Winken oder Laufen nicht mitgeht.
 */

const SAMPLES: FigureSpec[] = [
  parsePlayerFigure('haut:2;haare:zoepfe.2;brille:rund.5;hut:zauberhut.6;oben:pulli.3;unten:hose.5;extra:schal.1;tier:fuchs;thut:zauberhut.6;tbrille:rund.5;thals:schal.1')!,
  parsePlayerFigure('haut:6;haare:locken.0;augen:sterne;oben:ruestung.0;unten:kurz.9;schuhe:stiefel.9;hut:helm.0;extra:umhang.0;tier:baer;muster:bauch;thals:fliege.0')!,
  parsePlayerFigure('haut:0;haare:lang.4;oben:kleid.7;hut:blumen.3;extra:fluegel.7;tier:hase;muster:punkte;thut:schleife.7')!,
  figureFromSeed('Bot Bruno'),
  figureFromSeed('Gast 7'),
];

export function ConsoleFigures() {
  const own = useFigure();
  const [round, setRound] = useState(0);
  const figures = [own, ...SAMPLES];
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Spielfiguren" subtitle="Prüfstand der Bewegungen für Kind und Tier (#1579)">
        <KnsButton onClick={() => setRound(round + 1)}>Alle noch einmal abspielen</KnsButton>
        {FIGURE_CLIPS.map((clip) => (
          <KnsSection key={clip.id} title={`${clip.label} (${clip.id})`} hint={`${clip.ms} ms × ${Number.isFinite(clip.loops) ? clip.loops : '∞'} · Gelenke: ${Object.keys(clip.tracks).join(', ')}`}>
            <div className="kns-fig-board">
              {figures.map((spec, i) => (
                <figure key={i}>
                  <PlayerFigure spec={spec} size="100%" clip={clip.id} play={round} force label={`${clip.label}, Figur ${i + 1}`} />
                </figure>
              ))}
            </div>
          </KnsSection>
        ))}
      </KnsPage>
    </ConsoleFrame>
  );
}
