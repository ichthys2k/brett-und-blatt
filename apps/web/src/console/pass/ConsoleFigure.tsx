import {
  FIGURE_BROWS,
  FIGURE_BUILDS,
  FIGURE_COLORS,
  FIGURE_EARS,
  FIGURE_EYES,
  FIGURE_FUR,
  FIGURE_HAIR_COLORS,
  FIGURE_MOUTHS,
  FIGURE_PART_SLOTS,
  FIGURE_PATTERNS,
  FIGURE_SKIN,
  DEFAULT_FIGURE,
  clampFigure,
  figureLabel,
  figureUnlock,
  figureValue,
  partnerLook,
  randomFigure,
  withFigureValue,
  type FigureSpec,
  withPassPet,
  SHOP_TIERS,
  shopKey,
  type ShopTier,
} from '@brett-und-blatt/engine';
import { backzeitAccount } from '@brett-und-blatt/brezelbach';
import { canUseWebGL, figure3dQuality, figureStyle, saveFigureStyle, type FigureStyle } from '@brett-und-blatt/figur3d/light';
import { AVATARS, AVATAR_SOUNDS, type Avatar as AvatarId } from '@brett-und-blatt/online';
import { KnsButton, KnsDialog, PlayerFigure, type FigureView } from '@brett-und-blatt/ui';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { ConsoleReactionWheel } from './ConsoleReactionWheel';
import { t } from '../../i18n';
import { GUEST_SHELVES, guestOf, guestsOnShelf } from '../../lib/avatarGuests';
import { crestProgress } from '../../lib/crestStore';
import { setCompanionsOn, useCompanionsOn } from '../../lib/companions';
import { saveFigure, useFigure } from '../../lib/figureStore';
import { tokenCounts, usePendingVouchers } from '../../lib/vouchers';
import { useShopAllowed } from '../../lib/figureShopStore';
import { buyFigurePart, buyFigurePartWithToken, canPayWithBackzeit, tokenTier, grantWornParts, minutePrice, useFigureShop } from '../../lib/figureShopStore';
import { saveOwnProfile } from '../../lib/playerPass';
import { sound } from '../../lib/sound';
import { storage } from '../../lib/storage';
import { speakMathText } from '../../lib/vorleser';
import { passBook } from '../../lib/passes';
import { saveProfileKind, useProfileKind } from '../../lib/profilePicture';

/*
 * Spielfigur-Baukasten im Pass (#1579): Kind und Tierbegleiter zusammenstecken, auch ohne lesen zu können. Oben die
 * Figur mit Bewegungsknöpfen, darunter Bildreiter (jeder zeigt sein Teil), Kacheln mit der ganzen Figur in genau
 * dieser Form und Farbkleckse statt Farbwähler. Mit „Vorlesen“ sagt jede Berührung, was es ist. Gesperrtes Zubehör
 * bleibt sichtbar, mit Schloss und dem, was noch fehlt; Aussehen und Farben sind immer frei.
 *
 * Seit #1587 zeigt „3D“ dieselbe Figur als Klötzchen-Figur zum Drehen (nachgeladen, nur mit WebGL; hart auf Handys,
 * rund auf starken Geräten).
 *
 * Seit 14.12.2026 (Wunsch Cornelius) sind Passbild und Begleiter eins: Der Reiter „Begleiter“ zeigt alle Passtiere als
 * gemalte Porträts; wer eines wählt, ändert damit Passbild und Begleiter zugleich. Die Bühne zeigt dazu das bewegte
 * Porträt neben der 2D-/3D-Figur. Die frühere Porträtgalerie gibt es nicht mehr als eigenen Weg.
 */

const FigureStage = lazy(() => import('@brett-und-blatt/figur3d'));

interface Tab {
  slot: string;
  label: string;
  view: FigureView;
  forms: readonly string[];
  /** Farben des Platzes; `null` = keine Farbwahl. */
  colors: readonly string[] | null;
  /** Form für das Bild des Reiters. */
  icon: string;
}

const formsOf = (key: string) => FIGURE_PART_SLOTS.find((slot) => slot.key === key)!.forms;
const TABS: readonly Tab[] = [
  { slot: 'haut', label: 'Haut', view: 'head', forms: FIGURE_SKIN.map((_, i) => String(i)), colors: null, icon: '3' },
  { slot: 'statur', label: 'Größe', view: 'square', forms: FIGURE_BUILDS, colors: null, icon: 'gross' },
  { slot: 'haare', label: 'Haare', view: 'head', forms: formsOf('haare'), colors: FIGURE_HAIR_COLORS, icon: 'zoepfe' },
  { slot: 'ohren', label: 'Ohren', view: 'head', forms: FIGURE_EARS, colors: null, icon: 'spitz' },
  { slot: 'augen', label: 'Augen', view: 'head', forms: FIGURE_EYES, colors: null, icon: 'gross' },
  { slot: 'brauen', label: 'Brauen', view: 'head', forms: FIGURE_BROWS, colors: null, icon: 'wild' },
  { slot: 'mund', label: 'Mund', view: 'head', forms: FIGURE_MOUTHS, colors: null, icon: 'lachen' },
  { slot: 'brille', label: 'Brille', view: 'head', forms: formsOf('brille'), colors: FIGURE_COLORS, icon: 'rund' },
  { slot: 'hut', label: 'Hut', view: 'head', forms: formsOf('hut'), colors: FIGURE_COLORS, icon: 'zauberhut' },
  { slot: 'oben', label: 'Oberteil', view: 'body', forms: formsOf('oben'), colors: FIGURE_COLORS, icon: 'ringel' },
  { slot: 'unten', label: 'Hose', view: 'body', forms: formsOf('unten'), colors: FIGURE_COLORS, icon: 'latz' },
  { slot: 'schuhe', label: 'Schuhe', view: 'feet', forms: formsOf('schuhe'), colors: FIGURE_COLORS, icon: 'stiefel' },
  { slot: 'extra', label: 'Extra', view: 'square', forms: formsOf('extra'), colors: FIGURE_COLORS, icon: 'umhang' },
  { slot: 'tier', label: 'Begleiter', view: 'pet', forms: [], colors: FIGURE_FUR, icon: 'fuchs' },
  { slot: 'muster', label: 'Fell', view: 'pet', forms: FIGURE_PATTERNS, colors: null, icon: 'punkte' },
  { slot: 'thut', label: 'Tier-Hut', view: 'pet', forms: formsOf('thut'), colors: FIGURE_COLORS, icon: 'muetze' },
  { slot: 'tbrille', label: 'Tier-Brille', view: 'pet', forms: formsOf('tbrille'), colors: FIGURE_COLORS, icon: 'rund' },
  { slot: 'thals', label: 'Tier-Hals', view: 'pet', forms: formsOf('thals'), colors: FIGURE_COLORS, icon: 'fliege' },
];

const MOVES = [
  { id: 'winken', label: 'Winken' },
  { id: 'huepfen', label: 'Hüpfen' },
  { id: 'jubeln', label: 'Jubeln' },
  { id: 'laufen', label: 'Laufen' },
  { id: 'staunen', label: 'Staunen' },
] as const;

/** Vorschau-Puppe für die Reiterbilder: immer gleich (mit dem eigenen Passtier), damit nur das Teil auffällt. */
const MANNEQUIN: FigureSpec = withFigureValue(DEFAULT_FIGURE, 'tier', 'fuchs', null);

/** Dauer für die Anzeige: „60 Minuten“, „10 Stunden“. */
const durationText = (minutes: number): string => (minutes >= 120 ? `${minutes / 60} Stunden` : `${minutes} Minuten`);

/** Passtiere in der Reihenfolge der Lebensräume (wie früher die Regale der Porträtgalerie, #801). */
const PETS_IN_ORDER: readonly AvatarId[] = GUEST_SHELVES.flatMap((shelf) => guestsOnShelf(shelf.id));
const isAvatar = (value: string | undefined): value is AvatarId => Boolean(value) && (AVATARS as readonly string[]).includes(value!);

/** Wartezeit, bis der Tierlaut erklingt (schnelles Durchtippen bleibt still). */
const SOUND_DELAY_MS = 260;
const playCall = (avatar: string) => {
  const spec = AVATAR_SOUNDS[avatar as AvatarId];
  if (spec) void sound.playFile(`avatare/${spec.slug}-laut.mp3`, { volume: 0.8 });
};

/** Ohne eigenen Abnehmer speichert die Wahl des Begleiters sofort das Passbild des eigenen Profils. */
function saveOwnAvatar(avatar: string) {
  const profile = storage.loadProfile();
  if (profile) saveOwnProfile({ ...profile, avatar });
}

/**
 * `avatar`: Passbild beim Öffnen (z. B. im Profilformular noch nicht gespeichert); ohne Angabe das eigene. `onAvatar`
 * nimmt ein neu gewähltes Passtier entgegen; ohne ihn wird es sofort ins eigene Profil gespeichert. `start` wählt den
 * ersten Reiter (`'tier'` = Begleiter).
 */
export function ConsoleFigure({ name, onClose, avatar: initialAvatar, onAvatar, start, shop }: { name: string; onClose: () => void; avatar?: string; onAvatar?: (avatar: string) => void; start?: string; /** Gleich mit der Auslage (Laden) öffnen, z. B. von den Marktständen im Dorf (#1905). */ shop?: boolean }) {
  const own = useFigure();
  const atTable = useCompanionsOn();
  const kind = useProfileKind();
  const choosable = !passBook.activeIsGuest();
  const [avatar, setAvatar] = useState<string | undefined>(() => initialAvatar ?? storage.loadProfile()?.avatar);
  const stored = avatar ? withPassPet(own, avatar) : own;
  const progress = useMemo(() => crestProgress(), []);
  // Laden (#1603): Was die gespeicherte Figur schon trägt, gehört ihr; alles andere nur nach dem Kauf. Anprobe (`trial`)
  // zeigt ein Teil an der Figur, ohne es zu speichern.
  const { state: village, owned } = useFigureShop();
  useLayoutEffect(() => grantWornParts(own), []); // eslint-disable-line react-hooks/exhaustive-deps
  const shopOn = useShopAllowed();
  const [shopWanted, setShopMode] = useState(shop === true);
  const shopMode = shopWanted && shopOn;
  const [trial, setTrial] = useState<FigureSpec | null>(null);
  const [offer, setOffer] = useState<{ slot: string; form: string; tier: ShopTier } | null>(null);
  const savedSpec = clampFigure(stored, progress, owned);
  const spec = trial ?? savedSpec;
  const [tab, setTab] = useState<Tab>(TABS.find((item) => item.slot === (start ?? 'haare')) ?? TABS[0]!);
  const soundTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(soundTimer.current), []);
  const tilesRef = useRef<HTMLDivElement>(null);
  const pickPet = (next: string) => {
    setAvatar(next);
    storage.rememberAvatar(next);
    (onAvatar ?? saveOwnAvatar)(next);
    setHint('');
    window.clearTimeout(soundTimer.current);
    if (speak) say(guestOf(next)?.name ?? next);
    else soundTimer.current = window.setTimeout(() => playCall(next), SOUND_DELAY_MS);
  };
  const [clip, setClip] = useState<{ id: string; n: number }>({ id: 'stehen', n: 0 });
  const [speak, setSpeak] = useState(false);
  const [hint, setHint] = useState('');
  const history = useRef<FigureSpec[]>([]);
  const webgl = useMemo(() => canUseWebGL(), []);
  const [in3d, setIn3d] = useState(false);
  const [style, setStyle] = useState<FigureStyle>(figureStyle);
  const [wheelOpen, setWheelOpen] = useState(false);

  const say = (text: string) => {
    if (speak) speakMathText(text, { force: true });
  };
  const change = (next: FigureSpec, spoken: string) => {
    history.current = [...history.current.slice(-39), savedSpec];
    saveFigure(clampFigure(next, progress, owned));
    setTrial(null);
    setOffer(null);
    setHint('');
    say(spoken);
  };
  const tokens = tokenCounts(usePendingVouchers());
  const buy = async (withToken = false) => {
    if (!offer || !trial) return;
    const key = shopKey(offer.slot, offer.form);
    if (withToken ? !(await buyFigurePartWithToken(offer.slot, offer.form)) : !buyFigurePart(offer.slot, offer.form)) {
      if (withToken) setHint(t('figure.shop.tokenFail'));
      return;
    }
    history.current = [...history.current.slice(-39), savedSpec];
    saveFigure(clampFigure(trial, progress, new Set([...owned, key])));
    setTrial(null);
    setOffer(null);
    setHint(t('figure.shop.bought', { name: figureLabel(offer.slot, offer.form) }));
    say(t('figure.shop.bought', { name: figureLabel(offer.slot, offer.form) }));
  };
  const current = figureValue(spec, tab.slot);
  // Der Begleiter ist das Passtier: Im Reiter „Begleiter“ stehen die Passtiere als Porträts (eigene Kacheln unten).
  const petTab = tab.slot === 'tier';
  const lockOf = (slot: string, form: string) => figureUnlock(slot, form, progress, owned);
  // Schrank: frei, gekauft und verdient (Ehrengaben mit Schloss); Laden: nur, was noch zu kaufen ist.
  const formsOf2 = (item: Tab) => item.forms.filter((form) => (lockOf(item.slot, form).tier !== undefined) === shopMode);
  const forms = petTab ? [] : formsOf2(tab);
  const shownTabs = shopMode ? TABS.filter((item) => formsOf2(item).length > 0) : TABS;
  // Der gewählte Reiter muss in der gewählten Ansicht vorkommen (im Laden nur Reiter mit etwas zu kaufen).
  useEffect(() => {
    if (!shownTabs.some((item) => item.slot === tab.slot)) setTab(shownTabs[0] ?? TABS[0]!);
  }, [shopMode, owned]); // eslint-disable-line react-hooks/exhaustive-deps
  const switchMode = (toShop: boolean) => {
    setShopMode(toShop);
    setTrial(null);
    setOffer(null);
    setHint('');
    say(toShop ? t('figure.shop.store') : t('figure.shop.closet'));
  };
  const guest = avatar ? guestOf(avatar) : undefined;
  // Beim Öffnen des Reiters „Begleiter“ das gewählte Tier in der Kachelfläche ins Bild holen (nur dort rollen).
  useEffect(() => {
    const box = tilesRef.current;
    const chosen = box?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (box && chosen) box.scrollTop = chosen.offsetTop - box.offsetTop - (box.clientHeight - chosen.offsetHeight) / 2;
  }, [petTab]);
  const missing = offer ? minutePrice(offer.tier) - backzeitAccount(village) : 0;
  const shopHint = !offer
    ? t('figure.shop.stock', { n: durationText(backzeitAccount(village)) })
    : `${figureLabel(offer.slot, offer.form)}: ${t('figure.shop.info', { tier: SHOP_TIERS[offer.tier].label, time: durationText(SHOP_TIERS[offer.tier].minutes) })}. ${missing > 0 ? t('figure.shop.poor', { n: durationText(missing) }) : t('figure.shop.tryOn')}`;
  const mannequin = withFigureValue(MANNEQUIN, 'tier', spec.pet.kind, null);
  const formName = (form: string) => (tab.slot === 'haut' ? t('figure.skinTone', { n: Number(form) + 1 }) : figureLabel(tab.slot, form));
  const showColors = tab.colors && current.form !== 'keine' && current.form !== 'keins';

  return (
    // Vollbild-Fenster ohne Seiten-Scrollen (Wunsch 14.12.2026): Bühne links bzw. oben, Reiter, Kacheln und Farben daneben
    // bzw. darunter; nur die Kachelfläche darf bei sehr kleinen Bildschirmen in sich rollen.
    <KnsDialog title={t('figure.title')} size="l" className="kns-fig kns-fig-dialog" layerClassName="kns-fig-layer" onClose={onClose}>
      <div className="kns-fig-stage">
        {in3d ? (
          <div className="kns-fig3d">
            <Suspense fallback={<PlayerFigure spec={spec} size="100%" clip={clip.id} play={clip.n} force={clip.id !== 'stehen'} label={t('figure.of', { name })} />}>
              <FigureStage spec={spec} style={style} quality={figure3dQuality()} clip={clip.id} play={clip.n} label={`${t('figure.of', { name })}. ${t('figure.turn')}`} />
            </Suspense>
          </div>
        ) : (
          <PlayerFigure spec={spec} size="100%" clip={clip.id} play={clip.n} force={clip.id !== 'stehen'} label={t('figure.of', { name })} />
        )}
        <div className="kns-fig-moves" role="group" aria-label={t('figure.moves')}>
          {MOVES.map((move) => (
            <KnsButton
              key={move.id}
              onClick={() => {
                setClip({ id: move.id, n: clip.n + 1 });
                say(move.label);
              }}
            >
              {move.label}
            </KnsButton>
          ))}
          {webgl && (
            <KnsButton
              aria-pressed={in3d}
              onClick={() => {
                setIn3d(!in3d);
                say(in3d ? t('figure.view2d') : t('figure.view3d'));
              }}
            >
              🧊 {in3d ? t('figure.view2d') : t('figure.view3d')}
            </KnsButton>
          )}
        </div>
        {isAvatar(avatar) && (
          <span className="kns-fig-portrait" aria-hidden="true">
            <Avatar value={avatar} own large />
          </span>
        )}
      </div>
      <div className="kns-fig-controls">
      <div className="kns-fig-tabs" role="tablist" aria-label={t('figure.parts')}>
        {shownTabs.map((item) => (
          <button
            key={item.slot}
            type="button"
            role="tab"
            className="kns-fig-tab"
            aria-selected={item.slot === tab.slot}
            aria-label={item.label}
            title={item.label}
            onClick={() => {
              setTab(item);
              setHint('');
              say(item.label);
            }}
          >
            <PlayerFigure spec={withFigureValue(mannequin, item.slot, item.slot === 'tier' ? spec.pet.kind : item.icon, item.slot === 'haut' ? 3 : null)} view={item.view} size="100%" clip="-" />
          </button>
        ))}
      </div>
      <div ref={tilesRef} className={`kns-fig-tiles${petTab ? ' kns-fig-pets' : ''}`} role="radiogroup" aria-label={tab.label}>
        {petTab &&
          PETS_IN_ORDER.map((pet) => (
            <button
              key={pet}
              type="button"
              role="radio"
              aria-checked={pet === avatar}
              aria-label={guestOf(pet)?.name ?? pet}
              title={guestOf(pet)?.name ?? pet}
              className="kns-fig-tile kns-fig-pet"
              onClick={() => pickPet(pet)}
            >
              <Avatar value={pet} />
            </button>
          ))}
        {shopMode && !petTab && forms.length === 0 && <p className="kns-fig-empty">{t('figure.shop.empty')}</p>}
        {forms.map((form) => {
          const lock = lockOf(tab.slot, form);
          const chosen = current.form === form;
          const price = lock.tier ? SHOP_TIERS[lock.tier] : null;
          const tierLabel = lock.tier && price ? t('figure.shop.info', { tier: price.label, time: durationText(price.minutes) }) : '';
          const result = withFigureValue(spec, tab.slot, form, tab.slot === 'haut' ? Number(form) : null);
          return (
            <button
              key={form}
              type="button"
              role="radio"
              aria-checked={chosen}
              aria-label={lock.tier ? `${formName(form)}, ${tierLabel}` : lock.ok ? formName(form) : `${formName(form)}, ${t('crest.locked', { hint: lock.hint })}`}
              className={`kns-fig-tile${lock.ok || lock.tier ? '' : ' kns-fig-locked'}`}
              onClick={() => {
                if (lock.tier) {
                  // Anprobe: an der Figur zeigen, nicht speichern.
                  setTrial(result);
                  setOffer({ slot: tab.slot, form, tier: lock.tier });
                  setHint('');
                  say(`${formName(form)}. ${tierLabel}`);
                  return;
                }
                if (!lock.ok) {
                  setHint(`${formName(form)}: ${lock.hint}`);
                  say(`${formName(form)}. ${lock.hint}`);
                  return;
                }
                change(result, formName(form));
              }}
            >
              <PlayerFigure spec={result} view={tab.view} size="100%" clip="-" />
              {!lock.ok && !lock.tier && <span className="kns-fig-lock" aria-hidden="true">🔒</span>}
              {lock.tier && <span className={`kns-fig-tier kns-fig-tier-${lock.tier}`} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {showColors && (
        <div className="kns-fig-colors" role="radiogroup" aria-label={t('figure.color')}>
          {tab.slot === 'tier' && (
            <button type="button" role="radio" aria-checked={current.color === -1} aria-label={t('figure.furNatural')} className="kns-fig-dot kns-fig-dot-natural" onClick={() => change(withFigureValue(spec, 'tier', null, -1), t('figure.furNatural'))} />
          )}
          {tab.colors!.map((color, i) => (
            <button key={color} type="button" role="radio" aria-checked={current.color === i} aria-label={t('figure.colorN', { n: i + 1 })} className="kns-fig-dot" style={{ background: color }} onClick={() => (offer ? setTrial(withFigureValue(spec, tab.slot, null, i)) : change(withFigureValue(spec, tab.slot, null, i), t('figure.color')))} />
          ))}
        </div>
      )}
      <div className="kns-fig-bar">
        {choosable && (
          <div className="kns-fig-mode" role="group" aria-label={t('picture.label')}>
            {(['pet', 'figure'] as const).map((value) => (
              <KnsButton
                key={value}
                aria-pressed={kind === value}
                onClick={() => {
                  saveProfileKind(value);
                  say(t(value === 'pet' ? 'picture.pet' : 'picture.figureNote'));
                }}
              >
                {t(value === 'pet' ? 'picture.pet' : 'picture.figure')}
              </KnsButton>
            ))}
          </div>
        )}
        {shopOn && (
          <div className="kns-fig-mode" role="group" aria-label={t('figure.shop.mode')}>
            <KnsButton aria-pressed={!shopMode} onClick={() => switchMode(false)}>
              {t('figure.shop.closet')}
            </KnsButton>
            <KnsButton aria-pressed={shopMode} onClick={() => switchMode(true)}>
              {t('figure.shop.store')}
            </KnsButton>
          </div>
        )}
        {shopMode && offer && (
          <KnsButton variant="primary" disabled={!canPayWithBackzeit(village, offer.tier)} onClick={() => void buy()}>
            {t('figure.shop.buy', { n: durationText(minutePrice(offer.tier)) })}
          </KnsButton>
        )}
        {shopMode && offer && tokens[tokenTier(offer.tier)] > 0 && (
          <KnsButton variant="primary" onClick={() => void buy(true)}>
            {t('figure.shop.token', { n: tokenTier(offer.tier) })}
          </KnsButton>
        )}
      </div>
      <p className="kns-fig-hint" aria-live="polite">
        {hint || (shopMode ? shopHint : petTab ? (guest ? `${guest.name}: ${guest.tale} ${t('figure.petIsPass')}` : t('figure.petIsPass')) : choosable && kind === 'figure' ? t('picture.figureNote') : '')}
      </p>
      <div className="kns-fig-tools">
        <KnsButton onClick={() => (petTab ? pickPet(AVATARS[Math.floor(Math.random() * AVATARS.length)]!) : change(randomFigure(Math.random, progress, savedSpec, owned), t('figure.random')))}>🎲 {t('figure.random')}</KnsButton>
        <KnsButton
          disabled={history.current.length === 0}
          onClick={() => {
            const last = history.current.pop();
            if (last) {
              saveFigure(last);
              say(t('figure.undo'));
            }
          }}
        >
          ↩️ {t('figure.undo')}
        </KnsButton>
        <KnsButton onClick={() => change(partnerLook(spec), t('figure.partner'))}>🐾 {t('figure.partner')}</KnsButton>
        <KnsButton aria-pressed={speak} onClick={() => setSpeak(!speak)}>
          🔊 {t('figure.speak')}
        </KnsButton>
        {webgl && (
          <KnsButton
            aria-pressed={style === 'kenney'}
            title={t('figure.style.hint')}
            onClick={() => {
              const next: FigureStyle = style === 'kenney' ? 'kloetzchen' : 'kenney';
              saveFigureStyle(next);
              setStyle(next);
              setIn3d(true);
              say(next === 'kenney' ? t('figure.style.kenney') : t('figure.style.blocks'));
            }}
          >
            {style === 'kenney' ? '✓' : '○'} {t('figure.style')}
          </KnsButton>
        )}
        <KnsButton onClick={() => setWheelOpen(true)}>🎡 {t('figure.wheel.open')}</KnsButton>
        <KnsButton aria-pressed={spec.inRoom} title={t('figure.inRoomHint')} onClick={() => change({ ...spec, inRoom: !spec.inRoom }, t('figure.inRoom'))}>
          {spec.inRoom ? '✓' : '○'} {t('figure.inRoomShort')}
        </KnsButton>
        <KnsButton aria-pressed={atTable} title={t('figure.atTableHint')} onClick={() => setCompanionsOn(!atTable)}>
          {atTable ? '✓' : '○'} {t('figure.atTable')}
        </KnsButton>
        <KnsButton variant="primary" onClick={onClose}>
          ✓ {t('crest.close')}
        </KnsButton>
      </div>
      </div>
    {wheelOpen && <ConsoleReactionWheel spec={spec} name={name} speak={speak} onClose={() => setWheelOpen(false)} />}
    </KnsDialog>
  );
}
