import {
  KnsActionRow,
  KnsButton,
  KnsChoiceRow,
  KnsDialog,
  KnsInfoRow,
  KnsLinkRow,
  KnsList,
  KnsListItem,
  KnsPage,
  KnsSection,
  KnsSliderRow,
  KnsSplit,
  KnsToggleRow,
  musicTracks,
  playlists,
  playlistTracks,
  setCardPortraits,
  setPhysics3D,
  useCardPortraits,
  useInputSource,
  usePhysics3D,
  usePrefersReducedMotion,
  type ControlMode,
  type MusicTrack,
  inPlaylist,
} from '@brett-und-blatt/ui';
import { FIGURE_STYLES, STYLE_NAMES } from '@brett-und-blatt/buehne2d';
import { setFigureStyle, useFigureStyle } from '@brett-und-blatt/buehne2d/preferences';
import { ITEM_ICON_SETS, itemIconUrl, useItemIconSet, type ItemIconSet } from '@brett-und-blatt/ui/farbig';
import { useEffect, useState } from 'react';
import { ConsolePieceSets } from './ConsolePieceSets';
import { ConsolePush } from './ConsolePush';
import { t } from '../i18n';
import { APP_STAMP, APP_VERSION, applyUpdateNow, checkForUpdate, resetApp } from '../lib/appUpdate';
import { setBoardHidden, useBoardHidden } from '../lib/boardPrefs';
import { hapticsSupported, setHaptics, useHaptics } from '../lib/haptics';
import { saveInputSettings, useInputSettings } from '../lib/inputSettings';
import {
  contrastForcesPlain,
  ROOM_SCENES,
  setLook,
  setRoomScene,
  setScenes,
  setTableSurface,
  setTheme,
  TABLE_SURFACES,
  useChosenLook,
  useChosenRoom,
  useChosenTable,
  useChosenTheme,
  useScenesOn,
  type Look,
  type RoomScene,
  type TableSurface,
  type Theme,
} from '../lib/look';
import { music, setMusicPrefs, toggleExcluded, toggleStar, useCurrentTrack, useMusicPrefs } from '../lib/music';
import { loadPushWish, pushAvailability } from '../lib/push';
import { paths } from '../lib/router';
import { GAME_SERVER } from '../lib/server';
import { setSoundSettings, sound, useSoundSettings } from '../lib/sound';
import { ConsoleFrame } from './ConsoleFrame';
import { OPTION_CATEGORIES, parseOptionCategory, type OptionCategory } from './optionCategories';

/*
 * Optionen der Konsole (#640, U5): Muster „Einstellungen“ – Kategorien links (Hochformat: Chips oben), rechts
 * Zeilen. Alle Werte wirken sofort und nutzen dieselben Setzer wie die klassische Seite (`screens/SoundSettings.tsx`).
 */

type MessageKey = Parameters<typeof t>[0];

const SOURCE_URL = 'https://github.com/ichthys2k/brett-und-blatt';

const ICONS: Record<OptionCategory, string> = { sound: 'lautsprecher', music: 'musiknote', look: 'palette', pieces: 'schachfigur', input: 'gamepad', push: 'glocke', app: 'info' };

const percent = (value: number) => `${value} %`;

function SoundCategory() {
  const settings = useSoundSettings();
  const haptics = useHaptics();
  return (
    <KnsSection title={t('sound.title')}>
      <KnsToggleRow label={t('sound.effectsOn')} checked={!settings.effectsOff} onChange={(on) => setSoundSettings({ effectsOff: !on })} />
      <KnsSliderRow
        label={t('sound.effects')}
        value={Math.round(settings.effects * 100)}
        min={0}
        max={100}
        step={5}
        disabled={settings.effectsOff}
        format={percent}
        onChange={(value) => {
          setSoundSettings({ effects: value / 100 });
          sound.play('stein-setzen');
        }}
      />
      <KnsToggleRow label={t('sound.musicOn')} checked={!settings.musicOff} onChange={(on) => setSoundSettings({ musicOff: !on })} />
      <KnsSliderRow label={t('sound.music')} value={Math.round(settings.music * 100)} min={0} max={100} step={5} disabled={settings.musicOff} format={percent} onChange={(value) => setSoundSettings({ music: value / 100 })} />
      {hapticsSupported() && <KnsToggleRow label={t('sound.vibration')} hint={t('sound.vibrationHint')} checked={haptics} onChange={setHaptics} />}
      <KnsToggleRow label={t('sound.clientMusic')} hint={t('sound.clientMusicHint')} checked={settings.clientMusic ?? false} onChange={(on) => setSoundSettings({ clientMusic: on })} />
      <KnsChoiceRow
        label={t('sound.speech')}
        hint={t('sound.speechHint')}
        value={settings.speechMode ?? 'button'}
        onChange={(speechMode) => setSoundSettings({ speechMode })}
        choices={[
          { value: 'off', label: t('sound.speechOff') },
          { value: 'button', label: t('sound.speechButton') },
          { value: 'auto', label: t('sound.speechAuto') },
        ]}
      />
      <KnsSliderRow
        label={t('sound.speechVolume')}
        value={Math.round((settings.speechVolume ?? 0.9) * 100)}
        min={0}
        max={100}
        step={5}
        disabled={(settings.speechMode ?? 'button') === 'off'}
        format={percent}
        onChange={(value) => setSoundSettings({ speechVolume: value / 100 })}
      />
      <KnsChoiceRow
        label={t('sound.chatter')}
        hint={t('sound.chatterHint')}
        value={settings.chatter ?? 'sometimes'}
        onChange={(chatter) => setSoundSettings({ chatter })}
        choices={[
          { value: 'chatty', label: t('sound.chatterChatty') },
          { value: 'sometimes', label: t('sound.chatterSometimes') },
          { value: 'quiet', label: t('sound.chatterQuiet') },
        ]}
      />
      <KnsToggleRow label={t('sound.chatterVoices')} hint={t('sound.chatterVoicesHint')} checked={settings.chatterVoices ?? true} disabled={settings.effectsOff || settings.chatter === 'quiet'} onChange={(on) => setSoundSettings({ chatterVoices: on })} />
    </KnsSection>
  );
}

function MusicCategory() {
  const prefs = useMusicPrefs();
  const current = useCurrentTrack();
  // Probehören endet mit dem Verlassen der Seite.
  useEffect(() => () => music.stop(), []);
  const play = (track: MusicTrack) => {
    // Wer ein Stück ausdrücklich startet, will es auch hören.
    setSoundSettings({ musicOff: false });
    music.play(playlistTracks(track.playlist), prefs);
    music.next(track);
  };
  return (
    <>
      <KnsSection title={t('console.options.cat.music')} hint={t('music.hint')}>
        <KnsToggleRow label={t('music.onlyStars')} checked={prefs.onlyStars} onChange={(on) => setMusicPrefs({ onlyStars: on })} />
      </KnsSection>
      {playlists.map((list) => {
        const tracks = musicTracks.filter((track) => inPlaylist(track, list.id));
        return (
          <KnsSection key={list.id} title={list.title} hint={list.mood}>
            {tracks.length === 0 ? (
              <p className="kns-options-note">{t('music.empty')}</p>
            ) : (
              <KnsList className="kns-options-tracks">
                {tracks.map((track) => {
                  const starred = prefs.starred.includes(track.id);
                  const excluded = prefs.excluded.includes(track.id);
                  const playing = current?.id === track.id;
                  return (
                    <KnsListItem
                      key={track.id}
                      leading={playing ? '♪' : '▶'}
                      title={<span className={excluded ? 'kns-options-excluded' : undefined}>{track.title}</span>}
                      label={`${t('music.play')}: ${track.title}`}
                      onActivate={() => play(track)}
                      actions={
                        <>
                          <KnsButton variant="quiet" aria-pressed={starred} aria-label={starred ? t('music.unstar') : t('music.star')} onClick={() => toggleStar(track)}>
                            {starred ? '★' : '☆'}
                          </KnsButton>
                          <KnsButton variant="quiet" aria-pressed={excluded} aria-label={excluded ? t('music.include') : t('music.exclude')} onClick={() => toggleExcluded(track)}>
                            <span className={excluded ? undefined : 'kns-options-dim'}>🚫</span>
                          </KnsButton>
                        </>
                      }
                    />
                  );
                })}
              </KnsList>
            )}
          </KnsSection>
        );
      })}
      <p className="kns-options-note">{t('music.credit')}</p>
    </>
  );
}

const ICON_PREVIEW = ['holz', 'apfel', 'hammer', 'herz'] as const;

/** Vorschau eines Symbolsatzes: vier Beispiele in 24 px. */
function IconSetPreview({ set }: { set: ItemIconSet }) {
  return (
    <span className="kns-options-table">
      <span aria-hidden="true" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
        {ICON_PREVIEW.map((name) => (
          <img key={name} src={itemIconUrl(name, 24, set)} alt="" width={24} height={24} draggable={false} />
        ))}
      </span>
      {t(`look.icons.${set}` as MessageKey)}
    </span>
  );
}

function LookCategory() {
  const [iconSet, setIconSet] = useItemIconSet();
  const look = useChosenLook();
  const theme = useChosenTheme();
  const table = useChosenTable();
  const room = useChosenRoom();
  const scenes = useScenesOn();
  const boardHidden = useBoardHidden();
  const tavern = look === 'tavern' && !contrastForcesPlain();
  return (
    <>
      <KnsSection title={t('look.title')}>
        <KnsChoiceRow<Look>
          label={t('look.title')}
          hint={contrastForcesPlain() ? t('look.contrast') : t(`look.${look}.text`)}
          value={look}
          onChange={setLook}
          choices={[
            { value: 'tavern', label: t('look.tavern') },
            { value: 'sticker', label: t('look.sticker') },
            { value: 'plain', label: t('look.plain') },
          ]}
        />
        <KnsChoiceRow<Theme>
          label={t('look.theme.title')}
          value={theme}
          onChange={setTheme}
          choices={[
            { value: 'auto', label: t('look.theme.auto') },
            { value: 'light', label: t('look.theme.light') },
            { value: 'dark', label: t('look.theme.dark') },
          ]}
        />
        {tavern && <KnsToggleRow label={t('look.scenes.title')} hint={t('look.scenes.text')} checked={scenes} onChange={setScenes} />}
        {tavern && (
          <KnsChoiceRow<TableSurface>
            label={t('look.table.title')}
            hint={t('look.table.hint')}
            value={table}
            onChange={setTableSurface}
            mode="dialog"
            choices={TABLE_SURFACES.map((id) => ({
              value: id,
              label: (
                <span className="kns-options-table">
                  <span className="bub-table-preview" data-surface={id} aria-hidden="true" />
                  {t(`look.table.${id}` as MessageKey)}
                </span>
              ),
            }))}
          />
        )}
        {tavern && (
          <KnsChoiceRow<RoomScene>
            label={t('look.room.title')}
            hint={t('look.room.hint')}
            value={room}
            onChange={setRoomScene}
            mode="dialog"
            choices={ROOM_SCENES.map((id) => ({ value: id, label: t(`look.room.${id}` as MessageKey) }))}
          />
        )}
      </KnsSection>
      <KnsSection title={t('look.icons.title')}>
        <KnsChoiceRow<ItemIconSet>
          label={t('look.icons.title')}
          hint={t('look.icons.hint')}
          value={iconSet}
          onChange={setIconSet}
          mode="dialog"
          choices={(Object.keys(ITEM_ICON_SETS) as ItemIconSet[]).map((id) => ({ value: id, label: <IconSetPreview set={id} /> }))}
        />
      </KnsSection>
      {GAME_SERVER && (
        <KnsSection title={t('console.options.onlineSection')}>
          <KnsToggleRow label={t('console.options.boardHidden')} hint={t('console.options.boardHidden.hint')} checked={boardHidden} onChange={setBoardHidden} />
        </KnsSection>
      )}
    </>
  );
}

function PiecesCategory() {
  const portraits = useCardPortraits();
  const foeStyle = useFigureStyle();
  const physics3d = usePhysics3D();
  const reducedMotion = usePrefersReducedMotion();
  return (
    <>
      <KnsSection title={t('cards.portraits')}>
        <KnsToggleRow label={t('cards.portraits')} hint={t('cards.portraits.text')} checked={portraits} onChange={setCardPortraits} />
      </KnsSection>
      <KnsSection title={t('pieces.physics3d.section')}>
        <KnsToggleRow
          label={t('pieces.physics3d')}
          hint={reducedMotion ? t('pieces.physics3d.reducedMotion') : t('pieces.physics3d.hint')}
          checked={physics3d && !reducedMotion}
          disabled={reducedMotion}
          onChange={setPhysics3D}
        />
      </KnsSection>
      <KnsSection title={t('pieces.foes.section')}>
        <KnsChoiceRow
          label={t('pieces.foes')}
          hint={t('pieces.foes.hint')}
          value={foeStyle}
          onChange={setFigureStyle}
          choices={FIGURE_STYLES.map((value) => ({ value, label: STYLE_NAMES[value] }))}
        />
      </KnsSection>
      <ConsolePieceSets title={t('pieces.title')} hint={t('pieces.hint')} />
    </>
  );
}

function InputCategory() {
  const settings = useInputSettings();
  const { connectedGamepads } = useInputSource();
  const modes: readonly { id: ControlMode; label: string; hint: string }[] = [
    { id: 'standard', label: t('input.mode.standard'), hint: t('input.mode.standard.hint') },
    { id: 'legalMoves', label: t('input.mode.legalMoves'), hint: t('input.mode.legalMoves.hint') },
    { id: 'scanAuto', label: t('input.mode.scanAuto'), hint: t('input.mode.scanAuto.hint') },
    { id: 'scanStep', label: t('input.mode.scanStep'), hint: t('input.mode.scanStep.hint') },
  ];
  const scan = settings.mode === 'scanAuto' || settings.mode === 'scanStep';
  return (
    <KnsSection title={t('input.title')}>
      <KnsInfoRow label={t('console.options.gamepads')} value={connectedGamepads > 0 ? t('input.connected', { count: connectedGamepads }) : t('input.noneConnected')} />
      <KnsChoiceRow<ControlMode>
        label={t('input.mode')}
        hint={modes.find((mode) => mode.id === settings.mode)?.hint}
        value={settings.mode}
        mode="dialog"
        onChange={(mode) => saveInputSettings({ mode })}
        choices={modes.map((mode) => ({ value: mode.id, label: mode.label, hint: mode.hint }))}
      />
      {scan && (
        <KnsSliderRow
          label={t('console.options.scanSpeed')}
          value={settings.scanIntervalMs}
          min={500}
          max={2500}
          step={100}
          format={(ms) => `${ms} ms`}
          onChange={(scanIntervalMs) => saveInputSettings({ scanIntervalMs })}
        />
      )}
      <KnsSliderRow
        label={t('console.options.deadzone')}
        value={Math.round(settings.deadzone * 100)}
        min={15}
        max={45}
        step={5}
        format={percent}
        onChange={(value) => saveInputSettings({ deadzone: value / 100 })}
      />
      <KnsToggleRow label={t('input.haptics')} checked={settings.haptics} onChange={(haptics) => saveInputSettings({ haptics })} />
      <KnsToggleRow label={t('input.prompts')} checked={settings.prompts} onChange={(prompts) => saveInputSettings({ prompts })} />
      <KnsChoiceRow<'pass' | 'multi'>
        label={t('input.hotSeat')}
        value={settings.hotSeatMode}
        onChange={(hotSeatMode) => saveInputSettings({ hotSeatMode })}
        choices={[
          { value: 'pass', label: t('input.hotSeat.pass') },
          { value: 'multi', label: t('input.hotSeat.multi') },
        ]}
      />
    </KnsSection>
  );
}

function PushCategory() {
  const [on, setOn] = useState(() => loadPushWish());
  return (
    <ConsolePush enabled={on} onEnable={() => setOn(true)} onDisable={() => setOn(false)} note={t('push.global')} />
  );
}

function AppCategory() {
  const [state, setState] = useState<'idle' | 'checking' | 'upToDate' | 'found'>('idle');
  const [confirmReset, setConfirmReset] = useState(false);
  const check = async () => {
    setState('checking');
    const found = await checkForUpdate();
    setState(found ? 'found' : 'upToDate');
    if (found) applyUpdateNow();
  };
  const status = state === 'upToDate' ? t('update.upToDate') : state === 'found' ? t('update.found') : t('update.auto');
  return (
    <>
      <KnsSection title={t('update.title')}>
        <KnsInfoRow label={t('console.options.version')} value={`${APP_VERSION}${APP_STAMP ? ` · ${APP_STAMP}` : ''}`} />
        {/* Ein Knopf (#1383): erst prüfen; nur wenn nichts Neues kommt, bietet er das Neuladen mit leerem Zwischenspeicher an. */}
        <KnsActionRow
          label={t('update.row')}
          hint={status}
          action={state === 'checking' ? t('update.checking') : state === 'upToDate' ? t('console.options.reset.action') : t('update.check')}
          variant={state === 'upToDate' ? 'danger' : 'secondary'}
          disabled={state === 'checking' || state === 'found'}
          onAction={() => (state === 'upToDate' ? setConfirmReset(true) : void check())}
        />
      </KnsSection>
      <KnsSection>
        <KnsLinkRow label={t('legal.imprint')} href={paths.imprint} />
        <KnsLinkRow label={t('legal.privacy')} href={paths.privacy} />
        <KnsLinkRow label={t('home.source')} href={SOURCE_URL} external />
      </KnsSection>
      {confirmReset && (
        <KnsDialog
          title={t('console.options.reset.confirm')}
          size="s"
          onClose={() => setConfirmReset(false)}
          actions={
            <>
              <KnsButton data-bub-autofocus onClick={() => setConfirmReset(false)}>
                {t('console.options.cancel')}
              </KnsButton>
              <KnsButton variant="danger" onClick={() => void resetApp()}>
                {t('console.options.reset.action')}
              </KnsButton>
            </>
          }
        >
          <p>{t('update.resetHint')}</p>
        </KnsDialog>
      )}
    </>
  );
}

/** Optionen der Konsole; die Kategorie steht in der Adresse (`#/ton?bereich=controller`). */
export function ConsoleOptions({ section }: { section?: string }) {
  const available = OPTION_CATEGORIES.filter((id) => id !== 'push' || pushAvailability() !== 'hidden');
  const [category, setCategory] = useState<OptionCategory>(() => parseOptionCategory(section, available));
  const availableKey = available.join(',');
  useEffect(() => setCategory(parseOptionCategory(section, availableKey.split(',') as OptionCategory[])), [section, availableKey]);
  const select = (id: string) => {
    const next = parseOptionCategory(id, available);
    setCategory(next);
    // Ohne neuen Verlaufseintrag: B verlässt die Optionen, Neuladen bleibt in der Kategorie.
    window.history.replaceState(window.history.state, '', `${paths.sound}?bereich=${next}`);
  };
  return (
    <ConsoleFrame tab="me">
      <KnsPage title={t('console.options.title')} subtitle={t('console.options.subtitle')}>
        <KnsSplit
          label={t('console.options.categories')}
          nav={available.map((id) => ({ id, icon: ICONS[id], label: t(`console.options.cat.${id}` as MessageKey) }))}
          current={category}
          onSelect={select}
        >
          <div className="kns-options">
            {category === 'sound' && <SoundCategory />}
            {category === 'music' && <MusicCategory />}
            {category === 'look' && <LookCategory />}
            {category === 'pieces' && <PiecesCategory />}
            {category === 'input' && <InputCategory />}
            {category === 'push' && <PushCategory />}
            {category === 'app' && <AppCategory />}
          </div>
        </KnsSplit>
      </KnsPage>
    </ConsoleFrame>
  );
}
