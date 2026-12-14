import { FIGURE_CATALOG, figureClipFor, figureFromSeed, parsePlayerFigure, type FigureSpec, type FigureTier } from '@brett-und-blatt/engine';
import { KnsButton, KnsPage, KnsSection, PlayerFigure } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Prüfstand der Spielfiguren (#1579, #1583): jede Bewegung des Katalogs mit der eigenen Figur und Beispielfiguren, Kind
 * und Tier, nach Stufen. Noch nicht gebaute Bewegungen zeigen ihren Ersatz. Erreichbar über `#/figuren`, in keinem Menü
 * verlinkt; Werkzeugtexte für Entwurf und Abnahme (wie `#/bausteine`), daher nicht in i18n.ts. Hier fällt auf, wenn ein
 * Teil beim Winken oder Laufen nicht mitgeht. Die zuletzt gemeldeten Ereignisse stehen unter jeder Bewegung.
 */

const SAMPLES: FigureSpec[] = [
  parsePlayerFigure('haut:2;haare:zoepfe.2;brille:rund.5;hut:zauberhut.6;oben:pulli.3;unten:hose.5;extra:schal.1;tier:fuchs;thut:zauberhut.6;tbrille:rund.5;thals:schal.1')!,
  parsePlayerFigure('haut:3;haare:undercut.1;statur:gross;augen:entschlossen;brauen:wild;mund:gerade;hut:hoerner.11;oben:lederwams.9;unten:reithose.11;schuhe:stulpenstiefel.11;extra:drachenfluegel.13;tier:drache')!,
  parsePlayerFigure('haut:0;haare:lang.4;statur:gross;ohren:spitz;augen:seitenblick;brauen:skeptisch;hut:stirnreif.4;oben:magierrobe.15;extra:zauberstab.4;tier:drache;fell:8')!,
  parsePlayerFigure('haut:6;haare:locken.0;statur:klein;augen:sterne;oben:ringel.0;unten:latz.5;tier:hase;muster:punkte')!,
  figureFromSeed('Bot Bruno'),
];

const TIERS: Record<FigureTier, string> = { 1: 'Stufe 1: Kernsatz', 2: 'Stufe 2: Bewegung', 3: 'Stufe 3: Kampf und Zauber', 4: 'Stufe 4: Alltag, Arbeit, Musik', 5: 'Stufe 5: Tier' };

export function ConsoleFigures() {
  const own = useFigure();
  const [round, setRound] = useState(0);
  const [tier, setTier] = useState<FigureTier>(1);
  const [heard, setHeard] = useState<Record<string, string>>({});
  const figures = [own, ...SAMPLES];
  const entries = FIGURE_CATALOG.filter((entry) => entry.tier === tier);
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Spielfiguren" subtitle="Prüfstand der Bewegungen für Kind und Tier (#1579, #1583)">
        <div className="kns-fig-tiers">
          {([1, 2, 3, 4, 5] as FigureTier[]).map((value) => (
            <KnsButton key={value} variant={value === tier ? 'primary' : undefined} onClick={() => setTier(value)}>
              {TIERS[value]}
            </KnsButton>
          ))}
          <KnsButton onClick={() => setRound(round + 1)}>Alle noch einmal abspielen</KnsButton>
        </div>
        {entries.map((entry) => {
          const clip = figureClipFor(entry.id)!;
          const stand = clip.id !== entry.id ? ` · noch nicht gebaut, Ersatz: ${clip.id}` : '';
          const pet = clip.pet ? ` · Tier: ${clip.pet}` : '';
          const events = clip.events?.length ? ` · Ereignisse: ${[...new Set(clip.events.map((event) => event.name))].join(', ')}` : '';
          return (
            <KnsSection key={entry.id} title={`${entry.label} (${entry.id})`} hint={`${clip.ms} ms × ${Number.isFinite(clip.loops) ? clip.loops : '∞'} · ${clip.layer}${stand}${pet}${events}`}>
              <div className="kns-fig-board">
                {figures.map((spec, i) => (
                  <figure key={i}>
                    <PlayerFigure
                      spec={spec}
                      size="100%"
                      clip={entry.id}
                      play={round}
                      force
                      label={`${entry.label}, Figur ${i + 1}`}
                      onEvent={i === 0 ? (name) => setHeard((all) => ({ ...all, [entry.id]: `${all[entry.id] ? `${all[entry.id]} · ` : ''}${name}`.slice(-80) })) : undefined}
                    />
                  </figure>
                ))}
              </div>
              {heard[entry.id] && <p className="kns-fig-heard">Gehört: {heard[entry.id]}</p>}
            </KnsSection>
          );
        })}
      </KnsPage>
    </ConsoleFrame>
  );
}
