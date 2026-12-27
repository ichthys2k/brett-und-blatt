import type { GameInfo, SessionSnapshot } from '@brett-und-blatt/engine';
import { KnsButton, KnsEmpty, KnsGrid, KnsShelf, KnsTile } from '@brett-und-blatt/ui';
import { useRef, useState } from 'react';
import { t } from '../i18n';
import { discardGame } from '../lib/activeGame';
import { loadBookRecent } from '../lib/chronikStore';
import { controllerGrade } from '../lib/controllerGrade';
import { pickFavorites, useFavorites } from '../lib/favorites';
import { groupGames } from '../lib/gameCatalog';
import { useActiveLook } from '../lib/look';
import { isNewcomer, QUICK_START_GAMES } from '../lib/newcomer';
import { findGame, games } from '../lib/registry';
import { GAME_SERVER } from '../lib/online';
import { navigate, paths } from '../lib/router';
import { storage } from '../lib/storage';
import { navStickerUrl } from '../lib/tileSticker';
import { WorldTile } from './dreiD/ConsoleThreeD';
import { DIRECT_GAMES } from '../lib/directGames';
import { featuredWorlds, LOBBY_WORLD_ID, worldGenreLabel, worldSymbol } from '../lib/worlds';
import { ConsoleFrame } from './ConsoleFrame';
import { GameTile, useTileArt } from './GameTile';
import { HeraldCard } from './HeraldCard';
import { MyRoomsShelf, OpenRoomsShelf } from './OpenRoomsShelf';
import { ConsoleStartNotices } from './pass/PassAccount';
import { StadtEinstieg } from './stadt/StadtEinstieg';
import { recentGameIds } from './recentGames';
import { useFavoriteKey } from './useFavoriteKey';
import { useNewsUnseen } from '../lib/useNewsUnseen';
import './news.css';
import { useInitialFocus } from './useInitialFocus';

/** Breites Feld „Laufende Partie“ mit Weiterspielen und Verwerfen. */
function ResumePanel({ snapshot, info, onDiscard }: { snapshot: SessionSnapshot; info: GameInfo; onDiscard: () => void }) {
  const art = useTileArt(info.id);
  return (
    <section className="kns-resume" aria-label={t('home.resume')}>
      <span className="kns-resume-art" aria-hidden="true">
        {art ? <img src={art} alt="" decoding="async" /> : info.emoji}
      </span>
      <div className="kns-resume-text">
        <p className="kns-resume-kicker">{t('home.resume')}</p>
        <p className="kns-resume-name">{info.name}</p>
        <p className="kns-resume-seats">{snapshot.config.seats.map((seat) => seat.name).join(' gegen ')}</p>
      </div>
      <div className="kns-resume-actions">
        <KnsButton variant="primary" data-kns-autofocus data-kns-id="resume" onClick={() => navigate(paths.play)}>
          {t('home.resume.play')}
        </KnsButton>
        <KnsButton data-kns-id="discard" onClick={onDiscard}>
          {t('home.resume.discard')}
        </KnsButton>
      </div>
    </section>
  );
}

/** Wie viele Rubriken der Start zeigt; alle Spiele stehen in „Spielen“ (#1886, N5). */
const START_GROUPS = 3;

/** Aussehen „Sticker“: die drei Wege vom Start aus, immer da, auch für neue Gäste. */
const START_ACTIONS = [
  { id: 'games', art: 'play', name: 'console.start.games', hint: 'console.start.gamesHint', href: paths.home },
  { id: 'together', art: 'together', name: 'console.start.together', hint: 'console.start.togetherHint', href: paths.online },
  { id: 'learn', art: 'learn', name: 'console.start.learn', hint: 'console.start.learnHint', href: paths.learn },
] as const;

/** Start-Bildschirm der Konsole (#607, K4): laufende Partie und Regale mit Spielen; die übrigen Bereiche erreicht man über die Reiter (#638). */
export function ConsoleHome() {
  const ref = useRef<HTMLDivElement>(null);
  const look = useActiveLook();
  const sticker = look === 'sticker';
  const [snapshot, setSnapshot] = useState(() => storage.loadActive());
  const { favorites, toggle } = useFavorites();
  const newsUnseen = useNewsUnseen();
  useFavoriteKey(favorites, toggle);
  const resumeInfo = snapshot ? findGame(snapshot.config.gameId) : undefined;
  // Bei laufender Partie liegt der Fokus zuerst auf „Weiterspielen“, sonst auf der zuletzt benutzten Kachel.
  useInitialFocus(ref, 'start', true, Boolean(snapshot && resumeInfo));
  const newcomer = isNewcomer();
  const quickGames = newcomer ? QUICK_START_GAMES.map((id) => games.find((g) => g.id === id)).filter((g): g is GameInfo => Boolean(g)) : [];

  const known = new Set(games.map((g) => g.id));
  const recent = recentGameIds(loadBookRecent(), known)
    .map((id) => games.find((g) => g.id === id))
    .filter((g): g is GameInfo => Boolean(g));
  const favoriteGames = pickFavorites(favorites, games);
  const groups = groupGames(games, null).filter((group) => group.games.length > 0);

  const tile = (shelf: string, info: GameInfo) => (
    <li key={`${shelf}:${info.id}`}>
      <GameTile info={info} href={paths.setup(info.id)} favorite={favorites.includes(info.id)} grade={controllerGrade(info.id)} restoreId={`${shelf}:${info.id}`} />
    </li>
  );

  const discard = () => {
    discardGame();
    setSnapshot(null);
    // Der Knopf verschwindet: Fokus auf die erste Kachel.
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('.kns-tile')?.focus());
  };

  return (
    <ConsoleFrame
      tab="start"
      prompts={[
        { key: 'A', label: t('console.prompt.open') },
        { key: 'Y', label: t('console.prompt.favorite') },
        { key: 'LB/RB', label: t('console.prompt.tabs') },
      ]}
    >
      <div ref={ref}>
        {quickGames.length > 0 && (
          <section className="kns-quickstart" aria-labelledby="kns-quickstart-title">
            <h2 id="kns-quickstart-title">{t('start.quick.title')}</h2>
            <p>{t('start.quick.text')}</p>
            <KnsGrid label={t('start.quick.title')}>
              {quickGames.map((info, index) => (
                <li key={info.id}>
                  <GameTile info={info} href={paths.setup(info.id, { autostart: '1', stufe: 'leicht' })} restoreId={`quick:${info.id}`} autoFocus={index === 0} />
                </li>
              ))}
            </KnsGrid>
          </section>
        )}
        {newsUnseen && !newcomer && (
          <a className="kns-news-hint" href={paths.news} data-kns-id="start:news">
            <span className="kns-news-dot">{t('news.badge')}</span> {t('news.hint')}
          </a>
        )}
        {snapshot && resumeInfo && <ResumePanel snapshot={snapshot} info={resumeInfo} onDiscard={discard} />}
        {sticker && (
          <ul className="kns-start-actions">
            {START_ACTIONS.map((action) => (
              <li key={action.id}>
                <KnsTile variant="link" title={t(action.name)} meta={t(action.hint)} art={<img src={navStickerUrl(action.art)} alt="" />} href={action.href} data-kns-id={`start:${action.id}`} />
              </li>
            ))}
          </ul>
        )}
        {newcomer && <ConsoleStartNotices />}
        {featuredWorlds.some((w) => w.id === LOBBY_WORLD_ID) && <StadtEinstieg idPrefix="start" autoFocus={!newcomer && !(snapshot && resumeInfo)} />}
        {!sticker && !newcomer && !(snapshot && resumeInfo) && recent.length === 0 && favoriteGames.length === 0 && (
          <KnsEmpty
            icon="🎲"
            title="Was möchtest du spielen?"
            text="Hier erscheinen später deine letzte Partie, deine zuletzt gespielten Spiele und deine Lieblinge."
            action={
              <div className="kns-resume-actions">
                <KnsButton variant="primary" {...(featuredWorlds.some((w) => w.id === LOBBY_WORLD_ID) ? {} : { 'data-kns-autofocus': '' })} data-kns-id="start:games" onClick={() => navigate(paths.home)}>
                  Alle Spiele ansehen
                </KnsButton>
                <KnsButton data-kns-id="start:together" onClick={() => navigate(paths.online)}>
                  Mit anderen spielen
                </KnsButton>
              </div>
            }
          />
        )}
        {!newcomer && <ConsoleStartNotices />}
        {!newcomer && <HeraldCard />}
        {recent.length > 0 && <KnsShelf title={t('console.shelf.recent')}>{recent.map((info) => tile('recent', info))}</KnsShelf>}
        <MyRoomsShelf />
        <OpenRoomsShelf />
        {favoriteGames.length > 0 && <KnsShelf title={t('console.shelf.favorites')}>{favoriteGames.map((info) => tile('favorites', info))}</KnsShelf>}
        {featuredWorlds.some((w) => w.id !== LOBBY_WORLD_ID) && (
          <KnsShelf title="Welten & Abenteuer" subtitle="Echtzeit-3D-Welten zum Hüpfen, Bauen und gemeinsamen Erkunden.">
            {featuredWorlds.filter((w) => w.id !== LOBBY_WORLD_ID).map((world) => {
              const meta = world.id === LOBBY_WORLD_ID ? 'Stadt und Treffpunkt' : `${worldGenreLabel(world)} · ${world.players.min}–${world.players.max} Spieler`;
              return (
                <li key={`worlds:${world.id}`}>
                  <WorldTile game={{ id: world.id, name: world.name, symbol: worldSymbol(world), meta, href: paths.world(world.id) }} autoFocus={false} idPrefix="worlds" />
                </li>
              );
            })}
            {DIRECT_GAMES.map((game) => (
              <li key={`worlds:${game.id}`}>
                <WorldTile game={game} autoFocus={false} idPrefix="worlds" />
              </li>
            ))}
          </KnsShelf>
        )}
        {groups.slice(0, START_GROUPS).map((group) => (
          <KnsShelf key={group.id} title={group.title} subtitle={group.subtitle}>
            {group.games.map((info) => tile(group.id, info))}
          </KnsShelf>
        ))}
        {groups.length > START_GROUPS && (
          <div className="kns-resume-actions">
            <KnsButton data-kns-id="start:all" onClick={() => navigate(paths.home)}>
              Alle Spiele ansehen
            </KnsButton>
          </div>
        )}
      </div>
    </ConsoleFrame>
  );
}
