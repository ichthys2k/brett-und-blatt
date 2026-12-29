import { FIGURE_CATALOG, FIGURE_HEADS, PASS_PETS, figureClipFor, figureFromSeed, figureLabel, parsePlayerFigure, withFigureValue, type FigureHead, type FigureSpec, type FigureTier } from '@brett-und-blatt/engine';
import { DEMO_STYLES, DEMO_STYLE_IDS, canUseWebGL, figureStyle, saveFigureStyle, type FigureStyle } from '@brett-und-blatt/figur3d/light';
import { KnsButton, KnsPage, KnsSection, PlayerFigure } from '@brett-und-blatt/ui';
import { lazy, Suspense, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { useFigure } from '../../lib/figureStore';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Prüfstand der Spielfiguren (#1579, #1583): jede Bewegung des Katalogs mit der eigenen Figur und Beispielfiguren, Kind
 * und Tier, nach Stufen. Noch nicht gebaute Bewegungen zeigen ihren Ersatz. Erreichbar über `#/figuren`, seit 14.12.2026
 * als Unterreiter „Spielfiguren“ im Pass (Wunsch Cornelius: „möglichst zentral integriert“); Werkzeugtexte für Entwurf und Abnahme (wie `#/bausteine`), daher nicht in i18n.ts. Hier fällt auf, wenn ein
 * Teil beim Winken oder Laufen nicht mitgeht. Die zuletzt gemeldeten Ereignisse stehen unter jeder Bewegung.
 *
 * Seit #1587 auch als Klötzchen-Figur in 3D, hart (Handy) oder rund (starke Geräte): eine Bühne oben, die Bewegungen
 * als Knöpfe darunter (eine Leinwand statt vieler, weil Browser nur wenige WebGL-Zugänge gleichzeitig erlauben), dazu
 * Fabelköpfe und der Aufziehschlüssel der Bots.
 */

const FigureStage = lazy(() => import('@brett-und-blatt/figur3d'));
const StyleGallery = lazy(() => import('@brett-und-blatt/figur3d/galerie'));

/** Stil-Demos (29.12.2026): Name je Stil und die Bewegungen zum Vergleichen. */
const STYLE_LABELS: readonly (readonly [FigureStyle, string])[] = [
  ['kloetzchen', 'Klötzchen (wie bisher)'],
  ['kloetzchen2', 'Klötzchen 2.0'],
  ...DEMO_STYLE_IDS.map((id) => [id, DEMO_STYLES[id].label] as const),
];
const DEMO_CLIPS = [['stehen', 'Stehen'], ['gehen', 'Gehen'], ['laufen', 'Laufen'], ['huepfen', 'Hüpfen'], ['winken', 'Winken'], ['jubeln', 'Jubeln'], ['tanzen', 'Tanzen'], ['staunen', 'Staunen'], ['sitzen', 'Sitzen']] as const;

/** Vergleich aller Stile mit der eigenen Figur; die Wahl gilt nur auf diesem Gerät, die Figur bleibt unverändert. */
function StyleDemos({ spec }: { spec: FigureSpec }) {
  // Nur über den Link `#/figuren?stile=1`: Kinder sollen die Demo nicht zufällig finden.
  const [open] = useState(() => /[?&]stile=1/.test(window.location.hash));
  const [clip, setClip] = useState({ id: 'stehen', n: 0 });
  const [picked, setPicked] = useState<FigureStyle | null>(null);
  const [device, setDevice] = useState<FigureStyle>(figureStyle);
  const name = (style: FigureStyle) => STYLE_LABELS.find(([id]) => id === style)?.[1] ?? style;
  if (!open) return null;
  return (
    <KnsSection title="Figurstile (Demo)" hint="Tipp auf einen Namen, um den Stil groß zu sehen.">
      <div className="kns-fig-tiers" role="group" aria-label="Bewegung der Demo">
        {DEMO_CLIPS.map(([id, label]) => (
          <KnsButton key={id} variant={clip.id === id ? 'primary' : undefined} onClick={() => setClip({ id, n: clip.n + 1 })}>
            {label}
          </KnsButton>
        ))}
      </div>
      <Suspense fallback={<p>Lädt …</p>}>
        {picked ? (
          <>
            <div className="kns-fig-tiers">
              <KnsButton onClick={() => setPicked(null)}>Zurück zu allen</KnsButton>
              <KnsButton
                variant={device === picked ? undefined : 'primary'}
                onClick={() => {
                  saveFigureStyle(picked);
                  setDevice(picked);
                }}
              >
                {device === picked ? `${name(picked)} gilt auf diesem Gerät` : 'Diesen Stil auf diesem Gerät benutzen'}
              </KnsButton>
              {device !== 'kloetzchen' && (
                <KnsButton
                  onClick={() => {
                    saveFigureStyle('kloetzchen');
                    setDevice('kloetzchen');
                  }}
                >
                  Zurück zum Stil wie bisher
                </KnsButton>
              )}
            </div>
            <div className="kns-fig3d">
              <FigureStage spec={spec} quality="schoen" style={picked} clip={clip.id} play={clip.n} label={`Figurstil ${name(picked)}`} />
            </div>
          </>
        ) : (
          <div style={{ height: 'min(78dvh, 56rem)', minHeight: '22rem', background: '#bfe3f4', borderRadius: 16 }}>
            <StyleGallery spec={spec} clip={clip.id} play={clip.n} onPick={setPicked} />
          </div>
        )}
      </Suspense>
    </KnsSection>
  );
}
type Mode = '2d' | 'einfach' | 'schoen';
const MODES: Record<Mode, string> = { '2d': '2D', einfach: '3D hart (Handy)', schoen: '3D rund (stark)' };
const HEAD_LABELS: Record<FigureHead, string> = { mensch: 'Menschenkopf', fuchs: 'Fuchskopf', baer: 'Bärenkopf', hase: 'Hasenkopf', katze: 'Katzenkopf', drache: 'Drachenkopf' };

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
  const [mode, setMode] = useState<Mode>('2d');
  const [pick, setPick] = useState(0);
  const [head, setHead] = useState<FigureHead>('mensch');
  const [bot, setBot] = useState(false);
  const [clip, setClip] = useState({ id: 'stehen', n: 0 });
  const [walk, setWalk] = useState(false);
  const [over, setOver] = useState<{ id: string; n: number } | null>(null);
  const [petPick, setPetPick] = useState<string | null>(null);
  const figures = [own, ...SAMPLES];
  // Zum Durchsehen aller Passtiere als Begleiter (#1587): überschreibt nur hier die Art.
  const staged = petPick ? withFigureValue(figures[pick]!, 'tier', petPick, null) : figures[pick]!;
  const entries = FIGURE_CATALOG.filter((entry) => entry.tier === tier);
  const webgl = useState(() => canUseWebGL())[0];
  return (
    <ConsoleFrame tab="me">
      <KnsPage title="Spielfiguren" subtitle="Prüfstand der Bewegungen für Kind und Tier (#1579, #1583)">
        {webgl && <StyleDemos spec={own} />}
        <div className="kns-fig-tiers">
          {([1, 2, 3, 4, 5] as FigureTier[]).map((value) => (
            <KnsButton key={value} variant={value === tier ? 'primary' : undefined} onClick={() => setTier(value)}>
              {TIERS[value]}
            </KnsButton>
          ))}
          {mode === '2d' && <KnsButton onClick={() => setRound(round + 1)}>Alle noch einmal abspielen</KnsButton>}
        </div>
        <div className="kns-fig-tiers" role="group" aria-label="Darstellung">
          {(Object.keys(MODES) as Mode[]).map((value) => (
            <KnsButton key={value} variant={value === mode ? 'primary' : undefined} disabled={value !== '2d' && !webgl} onClick={() => setMode(value)}>
              {MODES[value]}
            </KnsButton>
          ))}
        </div>
        {mode !== '2d' && (
          <KnsSection title="Klötzchen-Figur (#1587)" hint="Ziehen oder Pfeiltasten drehen die Figur.">
            <div className="kns-fig-tiers" role="group" aria-label="Figur">
              {figures.map((_, i) => (
                <KnsButton key={i} variant={i === pick ? 'primary' : undefined} onClick={() => setPick(i)}>
                  {i === 0 ? 'Eigene Figur' : `Figur ${i + 1}`}
                </KnsButton>
              ))}
            </div>
            <div className="kns-fig-tiers" role="group" aria-label="Kopf">
              {FIGURE_HEADS.map((value) => (
                <KnsButton key={value} variant={value === head ? 'primary' : undefined} onClick={() => setHead(value)}>
                  {HEAD_LABELS[value]}
                </KnsButton>
              ))}
              <KnsButton aria-pressed={bot} variant={bot ? 'primary' : undefined} onClick={() => setBot(!bot)}>
                Aufziehschlüssel (Bot)
              </KnsButton>
              <KnsButton
                aria-pressed={walk}
                variant={walk ? 'primary' : undefined}
                onClick={() => {
                  setWalk(!walk);
                  setOver(null);
                  setClip({ id: walk ? 'stehen' : 'gehen', n: clip.n + 1 });
                }}
              >
                Mischer: unten weitergehen
              </KnsButton>
            </div>
            <div className="kns-fig-tiers" role="group" aria-label="Begleiter (Passtier)">
              <KnsButton variant={petPick === null ? 'primary' : undefined} onClick={() => setPetPick(null)}>
                Begleiter der Figur
              </KnsButton>
              {PASS_PETS.map((pet) => (
                <KnsButton key={pet.id} aria-label={pet.label} title={pet.label} variant={petPick === pet.id ? 'primary' : undefined} onClick={() => setPetPick(pet.id)}>
                  {pet.emoji[0] ? <Avatar value={pet.emoji[0]} /> : pet.label}
                </KnsButton>
              ))}
            </div>
            <div className="kns-fig3d">
              <Suspense fallback={<PlayerFigure spec={staged} size="100%" clip={clip.id} play={clip.n} force />}>
                <FigureStage spec={staged} quality={mode} clip={clip.id} play={clip.n} {...(over ? { over: over.id, overPlay: over.n } : {})} head={head} bot={bot} label={`Klötzchen-Figur ${pick + 1}, ${figureLabel('tier', staged.pet.kind)}`} />
              </Suspense>
            </div>
            <div className="kns-fig-tiers" role="group" aria-label="Bewegungen">
              {entries.map((entry) => {
                const played = figureClipFor(entry.id)!;
                const stand = played.id !== entry.id;
                // Mit Mischer laufen Bewegungen der oberen Schichten über dem Gehen, ganze Bewegungen ersetzen es.
                const layered = walk && played.layer !== 'ganz';
                return (
                  <KnsButton
                    key={entry.id}
                    variant={(layered ? over?.id : clip.id) === entry.id ? 'primary' : undefined}
                    onClick={() => (layered ? setOver({ id: entry.id, n: (over?.n ?? 0) + 1 }) : setClip({ id: entry.id, n: clip.n + 1 }))}
                  >
                    {entry.label}
                    {stand ? ' *' : ''}
                  </KnsButton>
                );
              })}
            </div>
            <p className="kns-fig-heard">* noch nicht gebaut, spielt den Ersatz. Mit Mischer laufen Bewegungen für Kopf und Arme über dem Gehen.</p>
          </KnsSection>
        )}
        {mode === '2d' && entries.map((entry) => {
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
