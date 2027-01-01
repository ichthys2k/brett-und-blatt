import { iconNode, KnsSubTabs, useInputContext, useInputIntent, useInputSource, usePromptItems, useViewportSize, type PromptItem } from '@brett-und-blatt/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../components/Avatar';
import { passBook } from '../lib/passes';
import { ConsolePassSwitch, usePassStartAsk } from './pass/ConsolePassSwitch';
import { t } from '../i18n';
import { useActiveLook } from '../lib/look';
import { navigate, paths, useRoute } from '../lib/router';
import { storage } from '../lib/storage';
import { navStickerUrl } from '../lib/tileSticker';
import { CONSOLE_TABS, neighborTab, placeForRoute, type ConsoleTab } from './consoleTabs';
import { BrezelbachBar } from './BrezelbachBar';
import { SystemMenu } from './SystemMenu';
import { useKnsLayout } from './useKnsLayout';
import { headPicture } from './pictures';
import './console.css';
import { logoTap } from '../lib/snesEgg';

/** Tastenhinweise, wenn ein Bildschirm keine eigenen meldet. */
export const CONSOLE_PROMPTS: readonly PromptItem[] = [
  { key: 'A', label: t('console.prompt.select') },
  { key: 'B', label: t('console.prompt.back') },
  { key: 'LB/RB', label: t('console.prompt.tabs') },
  { key: '☰', label: t('console.prompt.quick') },
];

type MessageKey = Parameters<typeof t>[0];

/** Im Aussehen „Sticker“ heißen zwei Reiter anders; „Ich“ ist dort das eigene Bild oben rechts. */
const STICKER_LABELS: Partial<Record<ConsoleTab, MessageKey>> = { play: 'console.tab.games', together: 'console.tab.allTogether' };

/** Ab dieser Breite stehen die Reiter im Aussehen „Sticker“ als Schiene links. */
const RAIL_MIN_WIDTH = 900;

/** Rechte Seite der Kopfleiste: Brezelzähler (#850), Pass, Controller (im Hochformat ohne Namen und Controller). */
function ConsoleStatus({ compact, me, bake = true }: { compact: boolean; me?: { current: boolean }; bake?: boolean }) {
  const { connectedGamepads } = useInputSource();
  const profile = storage.loadProfile();
  const [switching, setSwitching] = useState(false);
  usePassStartAsk(() => setSwitching(true));
  return (
    <div className="kns-status">
      {bake && <BrezelbachBar />}
      {me && (
        <a href={paths.pass} className="kns-status-pass kns-status-me" aria-label={t('console.tab.me')} aria-current={me.current ? 'page' : undefined}>
          <span className="kns-status-avatar" aria-hidden="true">
            {profile ? <Avatar value={profile.avatar} own bare /> : '🙂'}
          </span>
          {!compact && <span>{profile?.name ?? t('console.tab.me')}</span>}
        </a>
      )}
      {!me && (profile || passBook.list().length > 0) && (
        // „Wer spielt?“ (#704): Pass wechseln, neu anlegen, mit PIN schützen.
        <button type="button" className="kns-status-pass" aria-label={profile ? `${t('passes.button')}: ${profile.name}` : t('passes.button')} aria-haspopup="dialog" onClick={() => setSwitching(true)}>
          <span className="kns-status-avatar" aria-hidden="true">
            {profile ? <Avatar value={profile.avatar} own bare /> : '🙂'}
          </span>
          {!compact && <span>{profile?.name ?? t('passes.button')}</span>}
        </button>
      )}
      {switching && createPortal(<ConsolePassSwitch onClose={() => setSwitching(false)} />, document.body)}
      {!compact && connectedGamepads > 0 && <span aria-label={t('console.gamepads', { count: connectedGamepads })}>🎮 {connectedGamepads}</span>}
    </div>
  );
}

/** Merkzettel für den Rückweg aus einem Spiel, das man an einem Dorf-Tisch gestartet hat (#1640). */
export const WORLD_RETURN_KEY = 'brett-und-blatt:welt-rueckweg';

function readWorldReturn(): string | null {
  try {
    const v = globalThis.sessionStorage?.getItem(WORLD_RETURN_KEY) ?? null;
    return v && v.startsWith('#/welt/') ? v : null;
  } catch {
    return null;
  }
}

/** Ziel für „Zurück“ in Spielen und Welten: die gemerkte Welt (Stadt, Dorf), von der man kam, sonst `fallback`. */
export function worldReturnOr(fallback: string): string {
  return readWorldReturn() ?? fallback;
}

/** Beschriftung des Rückwegs („Zurück in die Stadt“), `null` ohne gemerkte Welt. */
export function worldReturnLabel(): string | null {
  const target = readWorldReturn();
  return target ? t(worldIdOf(target) === 'mutschelbach' ? 'console.worldReturn.stadt' : 'console.worldReturn') : null;
}

/** Welt-Id aus dem Rückweg (`#/welt/<id>[/<code>]`). */
function worldIdOf(hash: string): string | null {
  const m = /^#\/welt\/([^/?]+)/.exec(hash);
  return m ? decodeURIComponent(m[1]!) : null;
}

/**
 * „Zurück ins Dorf“ über allen Seiten, solange man von einem Dorf-Tisch oder durch ein Portal kam (D3 #1897: auch in
 * den Welten, in die ein Portal führt). Zurück in der Welt des Rückwegs räumt es den Zettel weg.
 */
function WorldReturn() {
  const route = useRoute();
  const target = readWorldReturn();
  const inTargetWorld = route.name === 'world' && target !== null && route.worldId === worldIdOf(target);
  useEffect(() => {
    if (inTargetWorld) {
      try {
        globalThis.sessionStorage?.removeItem(WORLD_RETURN_KEY);
      } catch {
        /* ohne Speicher kein Rückweg */
      }
    }
  }, [inTargetWorld]);
  if (!target || inTargetWorld) return null;
  return (
    <div className="kns-world-return">
      <button
        type="button"
        className="kns-world-return-btn"
        onClick={() => {
          try {
            globalThis.sessionStorage?.removeItem(WORLD_RETURN_KEY);
          } catch {
            /* egal */
          }
          window.location.hash = target;
        }}
      >
        ‹ {worldReturnLabel()}
      </button>
    </div>
  );
}

/** Zuletzt angesagter Platz; eine neue Seite am selben Platz sagt nichts erneut an. */
let lastAnnounced = '';

/**
 * Bildschirmleser (#654): Der Rahmen trägt eine unsichtbare Hauptüberschrift mit dem Namen des Platzes ein; hat die
 * Seite eine eigene `<h1>`, blendet CSS sie aus (`:has`, `console.css`). Beim Wechsel des Platzes sagt er ihn einmal an.
 */
function PlaceHeading({ label }: { label: string }) {
  const ctx = useInputContext();
  useEffect(() => {
    if (!label || label === lastAnnounced) return;
    lastAnnounced = label;
    ctx?.announce(label);
  }, [label, ctx]);
  if (!label) return null;
  return (
    <div role="heading" aria-level={1} className="sr-only kns-place-heading">
      {label}
    </div>
  );
}

/**
 * Rahmen der Konsolen-Oberfläche (#607, K3b): Kopfleiste mit Reitern, rollender Inhalt, Platz für die
 * Tastenleiste unten. LB/RB wechselt den Reiter. Im Hochformat (#637) stehen die Reiter als Leiste am unteren
 * Rand, oben bleibt eine schmale Kopfzeile.
 */
export function ConsoleFrame({
  tab,
  prompts,
  game,
  children,
}: {
  tab: ConsoleTab | null;
  prompts?: readonly PromptItem[];
  /** Eigene Spielansicht (Mutschelland): keine Hauptreiter, stattdessen „Zurück“ und die Mitte der Kopfleiste. */
  game?: { back: string; center: ReactNode };
  children: ReactNode;
}) {
  const layout = useKnsLayout();
  const portrait = layout === 'portrait';
  const sticker = useActiveLook() === 'sticker';
  const { width } = useViewportSize();
  const rail = sticker && !portrait && width >= RAIL_MIN_WIDTH;
  const bar = portrait || rail;
  const route = useRoute();
  const place = placeForRoute(route.name, route.name === 'home' ? route.filter : undefined);
  const entry = CONSOLE_TABS.find((candidate) => candidate.id === tab);
  const subTabs = entry?.sub ?? [];
  const head = game ? undefined : headPicture(route.name, route.name === 'home' ? route.filter : undefined);
  const sub = place && place.tab === tab ? place.sub : null;
  const [quickOpen, setQuickOpen] = useState(false);
  const subEntry = subTabs.find((candidate) => candidate.id === sub);
  const placeLabel = [entry ? t(entry.labelKey as MessageKey) : '', subEntry ? t(subEntry.labelKey as MessageKey) : ''].filter(Boolean).join(' – ');
  usePromptItems(prompts ?? CONSOLE_PROMPTS);
  // Start ☰ öffnet und schließt den Schnellzugriff (#638); am Spieltisch gibt es keinen Rahmen, dort gilt das Menü der Partie.
  useInputIntent((intent) => {
    if (intent !== 'menu') return false;
    setQuickOpen((open) => !open);
    return true;
  }, 5);
  useInputIntent((intent) => {
    // In der Spielansicht gehört LB/RB den Bereichen des Spiels.
    if (game || (intent !== 'zonePrev' && intent !== 'zoneNext')) return false;
    if (quickOpen) return false;
    const next = neighborTab(tab, intent === 'zonePrev' ? -1 : 1);
    if (next !== tab) navigate(CONSOLE_TABS.find((entry) => entry.id === next)!.path);
    return true;
  }, 5);
  const tabs = (
    <nav className={rail ? 'kns-nav kns-rail' : portrait ? 'kns-nav' : 'kns-tabs'} aria-label={t('console.tabs')}>
      {CONSOLE_TABS.filter((entry) => !sticker || entry.id !== 'me').map((entry) => (
        <a key={entry.id} href={entry.path} className={bar ? 'kns-nav-tab' : 'kns-tab'} aria-current={entry.id === tab ? 'page' : undefined}>
          {bar && (
            <span className="kns-nav-icon" aria-hidden="true">
              {sticker ? <img src={navStickerUrl(entry.id)} alt="" /> : iconNode(entry.icon)}
            </span>
          )}
          <span className={bar ? 'kns-nav-label' : undefined}>{t(((sticker && STICKER_LABELS[entry.id]) || entry.labelKey) as MessageKey)}</span>
        </a>
      ))}
    </nav>
  );
  return (
    <div className="kns-frame" data-rail={rail && !game ? '' : undefined} data-game={game ? '' : undefined}>
      <header className="kns-bar">
        {/* Easter Egg (#596): Siebenmal schnell aufs Logo tippen öffnet „Brett & Blatt 16“ (SNES). Bewusst kein Knopf – es ist ein Geheimnis. */}
        {game ? (
          <>
            <a className="kns-game-back" href={game.back} data-kns-id="game-back" aria-label="Zurück zu Brett & Blatt">
              ‹{!portrait && <span> Brett &amp; Blatt</span>}
            </a>
            <div className="kns-game-center">{game.center}</div>
          </>
        ) : (
          <span className="kns-brand" onClick={logoTap}>
            Brett &amp; Blatt
          </span>
        )}
        {!bar && !game && tabs}
        <ConsoleStatus compact={portrait || !!game} bake={!game} me={sticker ? { current: tab === 'me' } : undefined} />
        <button type="button" className="kns-quick-button" aria-label={t('console.quick')} aria-haspopup="dialog" onClick={() => setQuickOpen(true)}>
          ☰
        </button>
      </header>
      {!game && subTabs.length > 0 && (
        <div className="kns-subbar">
          <KnsSubTabs
            label={t('console.subtabs')}
            current={sub}
            tabs={subTabs.map((subTab) => ({ id: subTab.id, label: t(subTab.labelKey as MessageKey), href: subTab.path }))}
          />
        </div>
      )}
      <WorldReturn />
      <main className="kns-main" data-scroll-container>
        <PlaceHeading label={placeLabel} />
        {head && <img className="kns-head-picture" src={head} alt="" />}
        {children}
      </main>
      {bar && !game && tabs}
      {quickOpen && <SystemMenu onClose={() => setQuickOpen(false)} />}
    </div>
  );
}
