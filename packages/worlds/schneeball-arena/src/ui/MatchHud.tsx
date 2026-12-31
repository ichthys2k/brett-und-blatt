import {
  AbilityBar, AlertStrip, HudIconView, PeopleBand, PhraseWheel, ResultCard, ScoreBar, ShopWindow, StrategyMap, StratFrame, TeamBoard, WorldMenu, useHudPrefs, useStratForm, type PeopleBandProps, type WorldMenuItem, type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { hudSizeFactor, dismissAlert, expireAlerts, padKeyRows, pushAlert, stratMapSize, type HudAlert, type HudIcon } from '@brett-und-blatt/hud/light';
import { PING_KINDS, PING_LABELS, PING_SECONDS, TEAM_INFO, TEAM_PHRASES, type PingKind, type RosterEntry } from '@brett-und-blatt/strategie/light';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from 'react';

import { ARENA_SIZE } from '../arena';
import { MAPS } from '../maps';
import type { ArenaFrame, ArenaOwn } from '../game';
import { ARENA_HUD } from '../hud';
import { HEROES, HERO_IDS, SLOTS } from '../heroes';
import { ITEMS } from '../items';
import { TUNE } from '../tuning';
import { ARENA_KINDS, BUFF_KINDS, BUFF_LABELS } from '../types';
import { useArenaKeys, useArenaPad, type ArenaKeys } from './controls';
import type { Portraits } from './HeroPicker';
import { usePortraits } from './HeroPicker';
import { abilityViews, heroLabel, mapPoints, scoreSides, shopItems, teamBoard } from './hudData';
import { BUFF_BAD, BUFF_ICONS, ICON, ITEM_ICONS, KAMERA_ICON, PING_ICONS } from './icons';
import { MoveStick } from './MoveStick';
import { EventBar } from './EventBar';
import { MAP_COLORS, lookOf } from './scenery';
import type { ArenaNote, ArenaSession } from './session';
import type { ArenaSettings } from './settings';
import { StageLayer } from './StageLayer';
import { KIND, isFlipped } from './targets';
import { TipCard, useTips, type TipDevice } from './Tips';

const HALF = ARENA_SIZE / 2;
const BOUNDS = { minX: -HALF, maxX: HALF, minZ: -HALF, maxZ: HALF };
const TEAM_COLORS = [TEAM_INFO[1].color, TEAM_INFO[2].color] as const;

export interface MatchHudProps {
  session: ArenaSession;
  root: RefObject<HTMLDivElement | null>;
  team: 1 | 2;
  roster: readonly RosterEntry[];
  me: string;
  isHost: boolean;
  online: boolean;
  paused: boolean;
  settings: ArenaSettings;
  onSettings: (s: ArenaSettings) => void;
  /** Fenster offen: Im Einzelspiel ruht die Runde. */
  onWindow: (open: boolean) => void;
  onAgain: () => void;
  onLobby: () => void;
  onBack: () => void;
  roomItems: readonly WorldMenuItem[];
  menuExtra: readonly WorldMenuItem[];
  people: PeopleBandProps | undefined;
  overlayOpen: boolean;
}

export function MatchHud(p: MatchHudProps) {
  const { session, root, team, settings } = p;
  useSyncExternalStore(session.subscribe, session.getVersion, session.getVersion);
  const form = useStratForm(root);
  const phone = form !== 'desktop';
  const [prefs] = useHudPrefs();
  const [device, setDevice] = useState<TipDevice>(() => (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 'finger' : 'maus'));
  const [alerts, setAlerts] = useState<readonly HudAlert[]>([]);
  const [menu, setMenu] = useState(false);
  const [shop, setShop] = useState(false);
  const [board, setBoard] = useState(false);
  const [phrases, setPhrases] = useState(false);
  const [pingArm, setPingArm] = useState<PingKind | null>(null);
  const [advance, setAdvance] = useState(false);
  const [seenOver, setSeenOver] = useState(false);
  const wheelAt = useRef<readonly [number, number] | null>(null);
  const mine = usePortraits(team);
  const theirs = usePortraits(team === 1 ? 2 : 1);
  const faces = useMemo(() => ({ [team]: mine, [team === 1 ? 2 : 1]: theirs }) as Record<1 | 2, Portraits>, [team, mine, theirs]);

  const f = session.frame;
  const own = f?.own ?? null;
  const over = f?.over ?? null;
  const windowOpen = menu || shop || board;
  const tips = useTips(own, settings.tips && !over);

  session.hooks.note = (n: ArenaNote) =>
    setAlerts((list) => pushAlert(list, { id: n.id, text: n.text, tone: n.tone, kind: n.id, ...(n.icon ? { icon: n.icon } : {}), ...(n.id.startsWith('w-') ? { ttlMs: 2200, cooldownMs: 1500 } : { ttlMs: 5200 }), ...(n.at ? { onGo: () => session.look(n.at![0], n.at![1]) } : {}) }, performance.now()));
  const didRef = useRef(tips.did);
  didRef.current = tips.did;
  useEffect(() => {
    session.hooks.did = (what) => didRef.current(what);
  }, [session]);
  useEffect(() => {
    const t = window.setInterval(() => setAlerts((l) => expireAlerts(l, performance.now())), 500);
    return () => window.clearInterval(t);
  }, []);
  const { onWindow } = p;
  useEffect(() => onWindow(windowOpen || p.overlayOpen), [windowOpen, p.overlayOpen, onWindow]);
  useEffect(() => {
    if (!over) setSeenOver(false);
    else {
      setShop(false);
      setBoard(false);
      setPhrases(false);
    }
  }, [over]);

  const keys: ArenaKeys = {
    shopOrHome: () => (session.own?.home ? setShop(true) : session.recall()),
    shop: () => setShop(true),
    phrases: () => {
      wheelAt.current = session.pointerGround();
      setPhrases((o) => !o);
    },
    closePhrases: () => {
      setPhrases(false);
      return true;
    },
    phrasesOpen: () => phrases,
    board: () => setBoard((o) => !o),
    toggleFollow: () => {
      p.onSettings({ ...settings, follow: !settings.follow });
    },
    armAdvance: setAdvance,
    used: setDevice,
  };
  const active = !windowOpen && !p.overlayOpen && !over;
  useArenaKeys(session, keys, active);
  useArenaPad(session, keys, active);

  if (!f) return <div className="sba-wait">Der Schnee fällt schon …</div>;

  const views = own ? abilityViews(own, session.aiming?.slot ?? null, !phone && device !== 'pad') : [];
  const [left, right] = scoreSides(f);
  const mapId = f.map ?? 'marktplatz';
  const zoom = hudSizeFactor(prefs.size);
  const small: CSSProperties = { zoom: Math.min(zoom, form === 'phone-landscape' ? 1.05 : 1.12) };
  const slotOf = (id: string): number => (SLOTS as readonly string[]).indexOf(id);

  const abilityBar = own && (
    <AbilityBar
      abilities={views}
      compact={phone}
      {...(phone
        ? { main: { id: 'werfen', name: 'Werfen', icon: ICON.ball, hint: 'Wirft auf das nächste Ziel', cooldown: 0, cooldownMax: 1, ready: own.wet <= 0 }, onMain: () => session.throwNearest() }
        : {})}
      onPress={(id) => {
        const slot = slotOf(id);
        // Mit der Maus angeklickt: zielen, der nächste Klick auf den Boden löst aus.
        if (device === 'maus' && !phone && (session.ability(slot)?.aim ?? 'selbst') !== 'selbst') {
          if (session.aiming) session.cancelAim();
          else session.startAim(slot, 'taste');
        } else session.cast(slot, null);
      }}
      onAimStart={(id) => {
        setDevice('finger');
        session.startAim(slotOf(id), 'daumen');
      }}
      onAimMove={(_id, dx, dy, dist) => session.moveAim(dx, dy, dist)}
      onAimEnd={(_id, cast) => (cast ? session.release() : session.cancelAim())}
      onLevel={(id) => session.level(slotOf(id))}
    />
  );

  const sections: WorldMenuSection[] = [
    { id: 'restart', items: p.isHost ? [{ id: 'restart', label: 'Neue Runde', onSelect: p.onAgain, attrs: { 'data-action': 'restart' } }, { id: 'lobby', label: 'Zur Aufstellung', hint: 'Figur, Team und Bots neu wählen', onSelect: p.onLobby, attrs: { 'data-action': 'lobby' } }] : [] },
    {
      id: 'view',
      title: 'Spielen',
      items: [
        { id: 'aim', label: 'Zielhilfe', hint: 'Taste halten zeigt Reichweite und Form, loslassen wirkt', checked: settings.aimHelp, onToggle: (aimHelp) => p.onSettings({ ...settings, aimHelp }) },
        { id: 'follow', label: 'Kamera folgt der Figur', hint: 'Taste Y', checked: settings.follow, onToggle: (follow) => p.onSettings({ ...settings, follow }) },
        ...(own
          ? [
              { id: 'autolevel', label: 'Fähigkeiten von selbst verbessern', checked: own.auto[0] === 1, onToggle: (on: boolean) => session.hooks.command({ c: 'autoLevel', on }) },
              { id: 'autobuy', label: 'Von selbst einkaufen', checked: own.auto[1] === 1, onToggle: (on: boolean) => session.hooks.command({ c: 'autoBuy', on }) },
            ]
          : []),
        { id: 'tips', label: 'Hinweise zeigen', checked: settings.tips, onToggle: (on) => p.onSettings({ ...settings, tips: on }) },
      ],
    },
    { id: 'keys', title: 'Tasten', items: [{ id: 'keys', label: 'Tasten', content: <KeyHelp /> }] },
    { id: 'room', items: p.roomItems },
    { id: 'world', items: p.menuExtra },
  ];

  const buttons = (
    <div className="sba-buttons" role="group" aria-label="Aktionen">
      <QuickButton icon={ICON.bude} label="Bude" hint={own?.home ? 'B' : phone ? '' : 'am Ofen'} glow={Boolean(own?.home && own.next >= 0 && own.auto[1] === 0 && shopItems(own)[0]?.afford)} badge={own ? String(own.cookies) : ''} onPress={() => setShop(true)} id="bude" />
      <QuickButton icon={ICON.haus} label="Heimweg" hint="B" off={!own || own.home === 1 || own.wet > 0} active={Boolean(own && own.recall > 0)} onPress={() => session.recall()} id="heimweg" />
      <QuickButton icon={ICON.ruf} label="Zurufe" hint="G" active={phrases} onPress={keys.phrases} id="zurufe" />
      <QuickButton icon={ICON.team} label="Teams" hint="Tab" onPress={() => setBoard(true)} id="teams" />
      {!phone && <QuickButton icon={KAMERA_ICON} label="Folgen" hint="Y" active={settings.follow} onPress={keys.toggleFollow} id="kamera" />}
    </div>
  );

  const allies = (
    <div className="sba-allies" role="group" aria-label="Dein Team">
      {f.heroes
        .filter((h) => h[2] === team && h[0] !== own?.id)
        .map((h) => {
          const label = heroLabel(h, p.roster, own?.id ?? 0, p.me);
          const wet = h[4] === 2;
          const actor = session.book.byId.get(h[0]!);
          return (
            <button key={h[0]} type="button" className={`sba-ally bub-game-button${wet ? ' sba-ally-wet' : ''}`} aria-label={`${label}, Stufe ${h[3]}, ${wet ? `nass, noch ${h[6]} Sekunden` : `${h[5]} Prozent trocken`}`} data-ally={h[0]} onMouseDown={(e) => e.preventDefault()} onClick={() => actor && session.look(actor.x, actor.z)}>
              {mine[HERO_IDS[h[1]!]!] && <img src={mine[HERO_IDS[h[1]!]!]} alt="" draggable={false} />}
              <span className="sba-ally-level">{h[3]}</span>
              {wet && <span className="sba-ally-secs">{h[6]}</span>}
              <span className="sba-mini-bar">
                <span style={{ width: `${wet ? 0 : Math.max(0, h[5]!)}%` }} />
              </span>
              {!phone && <span className="sba-ally-name">{label}</span>}
            </button>
          );
        })}
    </div>
  );

  // Am Rechner links unter dem Team, damit die Mitte frei bleibt; solange man nass ist, gibt es nichts zu üben.
  const tip = tips.tip && !over && !(own && own.wet > 0) && <TipCard tip={tips.tip} ticked={tips.ticked} device={phone && device === 'maus' ? 'finger' : device} onSkip={tips.skip} />;

  const people = p.people && p.people.people.length > 0 ? <PeopleBand {...p.people} /> : null;
  // Handy quer: Knöpfe oben rechts über dem Daumenbogen, Hinweise neben der Karte.
  const wide = form === 'phone-landscape';

  const stick = <div style={small}><MoveStick onStick={(x, z) => { setDevice('finger'); session.setStick(x, z); }} /></div>;
  const arc = <div style={small}>{abilityBar}</div>;

  const target = [...session.live.selected][0];
  const mapSize = stratMapSize(form);
  const now = performance.now();

  return (
    <>
      <StageLayer
        session={session}
        team={team}
        mapId={mapId}
        pingArm={pingArm}
        onPinged={() => setPingArm(null)}
        advance={advance}
        onAdvanced={() => setAdvance(false)}
        onStall={() => setShop(true)}
        onDevice={setDevice}
      />
      <div className={`sba-hud sba-${form}${prefs.leftHanded ? ' sba-lefty' : ''}`}>
        <Plates session={session} f={f} roster={p.roster} me={p.me} team={team} />
        {own && own.wet > 0 && !over && <div className="sba-wet-veil" aria-hidden="true" />}
        <StratFrame
          form={form}
          footer="floating"
          top={
            <div className="sba-top">
              <ScoreBar left={left} right={right} timeLeft={Math.max(0, f.len - f.t)} center={f.thaw ? 'Tauwetter' : 'Fahnen'} leftText={String(f.flags[0])} rightText={String(f.flags[1])} />
              {(MAPS[mapId].event || MAPS[mapId].bakery) && !over && <EventBar f={f} />}
              {!phone && target !== undefined && <TargetCard session={session} id={target} f={f} roster={p.roster} me={p.me} />}
            </div>
          }
          topLeft={
            <div className="sba-corner">
              <WorldMenu title="Schneeball-Arena" eKey={false} onBack={p.onBack} sections={sections} compact={phone} onOpenChange={setMenu} />
              {allies}
              {!phone && tip}
            </div>
          }
          topRight={
            people || wide ? (
              <div className="sba-right">
                {people}
                {wide && buttons}
              </div>
            ) : undefined
          }
          alerts={
            <div className="sba-alerts">
              <AlertStrip alerts={wide ? alerts.slice(-1) : phone ? alerts.slice(-2) : alerts} onDismiss={(id) => setAlerts((l) => dismissAlert(l, id))} />
              {form === 'phone-portrait' && alerts.length === 0 && tip}
              {(pingArm || advance) && <p className="sba-arm bub-game-panel" role="status">{pingArm ? `„${PING_LABELS[pingArm]}“: Tippe auf den Boden oder die Karte.` : 'Vorrücken: Klick auf das Ziel, unterwegs wirfst du auf alle.'}</p>}
            </div>
          }
          map={
            <div className="sba-map">
            <StrategyMap
              size={mapSize}
              bounds={BOUNDS}
              fog={{ grid: session.ground.fog!, cells: ARENA_SIZE }}
              terrain={{ grid: lookOf(mapId).terrain, cells: ARENA_SIZE, colors: MAP_COLORS }}
              version={session.ground.version}
              points={mapPoints(session.book.list, f)}
              {...(session.apiRef.current ? { frame: session.apiRef.current.frame() } : {})}
              pings={f.pings.map((x) => ({ id: String(x[0]), x: x[2]! / 10, z: x[3]! / 10, kind: PING_KINDS[x[1]!] ?? 'hierhin', age: 0.2 + ((now / (PING_SECONDS * 1000)) % 0.5) }))}
              teamColors={TEAM_COLORS}
              onLook={(x, z) => session.look(x, z)}
              onCommand={(x, z) => session.moveTo(x, z)}
              onPing={(x, z) => {
                session.ping(pingArm ?? 'hierhin', x, z);
                setPingArm(null);
              }}
              pingMode={pingArm !== null}
              label="Karte der Arena"
            />
              {wide && alerts.length === 0 && tip}
            </div>
          }
          center={own ? <HeroPanel own={own} phone={phone} face={mine[HERO_IDS[own.hero]!]} bar={phone ? null : abilityBar} onShop={() => setShop(true)} /> : undefined}
          commands={wide ? undefined : buttons}
          {...(phone ? (prefs.leftHanded ? { touchLeft: arc, touchRight: stick } : { touchLeft: stick, touchRight: arc }) : {})}
        >
          {phrases ? (
            <PhraseWheel
              open
              pings={PING_KINDS.map((id) => ({ id, label: PING_LABELS[id], icon: PING_ICONS[id]! }))}
              phrases={TEAM_PHRASES}
              onPing={(id) => {
                const kind = id as PingKind;
                const [x, z] = session.at;
                if (kind === 'hilfe' || kind === 'danke') session.ping(kind, x, z);
                else if (wheelAt.current) session.ping(kind, wheelAt.current[0], wheelAt.current[1]);
                else if (device === 'pad') session.ping(kind, x, z);
                else setPingArm(kind);
                setPhrases(false);
              }}
              onPhrase={(i) => {
                session.hooks.command({ c: 'phrase', i });
                setPhrases(false);
              }}
              onClose={() => setPhrases(false)}
            />
          ) : over && !seenOver ? (
            <Result f={f} own={own} face={own ? mine[HERO_IDS[own.hero]!] : undefined} isHost={p.isHost} onAgain={p.isHost ? p.onAgain : () => setSeenOver(true)} onLobby={p.isHost ? p.onLobby : p.onBack} />
          ) : own && own.wet > 0 ? (
            <div className="sba-wet" role="status">
              <HudIconView icon={ICON.nass} />
              <b>Klatschnass!</b>
              <span>Am Ofen wirst du wieder trocken.</span>
              <strong>{own.wet}</strong>
            </div>
          ) : null}
        </StratFrame>
      </div>
      {shop && own && <Shop own={own} session={session} onClose={() => setShop(false)} />}
      {board && <TeamBoard title="Beide Teams" teams={teamBoard(f, p.roster, p.me, faces)} note="Fahnen gibt es für jeden geschmolzenen Schneemann der anderen. Wer nass ist, trocknet am Ofen und spielt dann weiter." onClose={() => setBoard(false)} />}
    </>
  );
}

function QuickButton({ id, icon, label, hint, badge, off = false, active = false, glow = false, onPress }: { id: string; icon: HudIcon; label: string; hint?: string; badge?: string; off?: boolean; active?: boolean; glow?: boolean; onPress: () => void }) {
  return (
    <button type="button" className={`sba-quick bub-game-button${off ? ' sba-quick-off' : ''}${active ? ' sba-quick-on' : ''}${glow ? ' sba-quick-glow' : ''}`} data-arena-button={id} aria-label={badge ? `${label}, ${badge} Kekse` : label} aria-pressed={active || undefined} title={hint ? `${label} (${hint})` : label} onMouseDown={(e) => e.preventDefault()} onClick={onPress}>
      <HudIconView icon={icon} />
      <span className="sba-quick-label">{label}</span>
      {badge && (
        <span className="sba-quick-badge" aria-hidden="true">
          <HudIconView icon={ICON.keks} />
          {badge}
        </span>
      )}
    </button>
  );
}

function Meter({ kind, value, max, extra = 0, label }: { kind: 'dry' | 'puste'; value: number; max: number; extra?: number; label: string }) {
  const share = Math.max(0, Math.min(1, value / Math.max(1, max)));
  return (
    <div className={`sba-meter sba-meter-${kind}${kind === 'dry' && share < 0.35 ? ' sba-meter-low' : ''}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <span className="sba-meter-fill" style={{ width: `${share * 100}%` }} />
      {extra > 0 && <span className="sba-meter-shield" style={{ width: `${Math.min(100, (extra / Math.max(1, max)) * 100)}%` }} />}
      <span className="sba-meter-text" aria-hidden="true">
        <span>{label}</span>
        <b>
          {value}
          <small>/{max}</small>
        </b>
      </span>
    </div>
  );
}

function HeroPanel({ own, phone, face, bar, onShop }: { own: ArenaOwn; phone: boolean; face: string | undefined; bar: ReactNode; onShop: () => void }) {
  const wet = own.wet > 0;
  return (
    <div className="sba-center">
      {own.recall > 0 && (
        <div className="sba-recall bub-game-panel" role="status">
          <span>Heimweg zum Ofen</span>
          <span className="sba-recall-bar">
            <span style={{ width: `${100 - (own.recall / TUNE.recall) * 100}%` }} />
          </span>
          <b>{own.recall.toFixed(1).replace('.', ',')} s</b>
        </div>
      )}
      {own.buffs.length > 0 && !wet && (
        <ul className="sba-buffs" aria-label="Zustände">
          {own.buffs.slice(0, 6).map(([k, t]) => (
            <li key={k} className={BUFF_BAD.includes(k!) ? 'sba-buff-bad' : ''} title={BUFF_LABELS[BUFF_KINDS[k!]!]}>
              <HudIconView icon={BUFF_ICONS[k!]!} />
              <span className="hud-sr">{BUFF_LABELS[BUFF_KINDS[k!]!]}</span>
              {t! > 0 && <small aria-hidden="true">{Math.ceil(t! / 10)}</small>}
            </li>
          ))}
        </ul>
      )}
      <div className="sba-hero bub-game-panel">
        <div className="sba-face" style={{ ['--sba-xp' as string]: `${own.xp}%` }} role="img" aria-label={`${HEROES[HERO_IDS[own.hero]!].name}, Stufe ${own.level}, ${own.xp} Prozent zur nächsten`}>
          <span className="sba-face-art">{face && <img src={face} alt="" draggable={false} />}</span>
          <b>{own.level}</b>
        </div>
        <div className="sba-meters">
          <Meter kind="dry" value={wet ? 0 : own.dry} max={own.max} extra={own.shield} label="Trocken" />
          <Meter kind="puste" value={own.puste} max={own.maxPuste} label="Puste" />
        </div>
        {bar}
        {!phone && (
          <button type="button" className="sba-bag bub-game-button" aria-label="Ausrüstung, Bude öffnen" onMouseDown={(e) => e.preventDefault()} onClick={onShop} data-arena-bag="">
            {own.items.map((i, n) => (
              <span key={n} className={i >= 0 ? 'sba-item' : 'sba-item sba-item-empty'} title={i >= 0 ? `${ITEMS[i]!.name}: ${ITEMS[i]!.text}` : undefined}>
                {i >= 0 && <HudIconView icon={ITEM_ICONS[ITEMS[i]!.id]!} />}
              </span>
            ))}
          </button>
        )}
      </div>
    </div>
  );
}

/** Namen, Stufen und Sprechblasen über den Figuren; den Ort setzt die Laufzeit je Bild. */
function Plates({ session, f, roster, me, team }: { session: ArenaSession; f: ArenaFrame; roster: readonly RosterEntry[]; me: string; team: 1 | 2 }) {
  const now = performance.now();
  return (
    <div className="sba-plates" aria-hidden="true">
      {f.heroes
        .filter((h) => h[4] !== 0)
        .map((h) => {
          const id = h[0]!;
          const carry = f.carry?.[f.heroes.indexOf(h)] ?? 0;
          const say = session.says.get(id);
          return (
            <div
              key={id}
              className="sba-plate"
              ref={(el) => {
                if (el) session.plates.set(id, el);
                else session.plates.delete(id);
              }}
            >
              {isFlipped(f.own) && id !== f.own?.id ? (
                <span className="sba-cardback" />
              ) : (
              <span className="sba-plate-in">
                {say && say.until > now && <span className="sba-say">{say.text}</span>}
                <span className={`sba-name${id === f.own?.id ? ' sba-name-me' : h[2] === team ? ' sba-name-friend' : ''}`} style={{ ['--sba-team' as string]: TEAM_INFO[h[2] as 1 | 2].color }}>
                  <i>{h[3]}</i>
                  {heroLabel(h, roster, f.own?.id ?? 0, me)}
                  {carry > 0 && <b className="sba-carried">{carry}</b>}
                </span>
              </span>
              )}
            </div>
          );
        })}
    </div>
  );
}

function TargetCard({ session, id, f, roster, me }: { session: ArenaSession; id: number; f: ArenaFrame; roster: readonly RosterEntry[]; me: string }) {
  const v = session.book.byId.get(id);
  if (!v) return null;
  const hero = f.heroes.find((h) => h[0] === id);
  const id2 = ARENA_KINDS[v.kind]?.id;
  const kind = id2 === 'mutschelmann' ? 'Riesen-Mutschelmann' : id2 === 'baeuerchen' ? 'Helfer' : id2 === 'schlitten' ? 'Helfer mit Schlitten' : id2 === 'schneemann' || id2 === 'attrappe' ? 'Schneemann' : id2 === 'teamfahne' ? 'Teamfahne' : id2 === 'bude' ? 'Bude' : id2 === 'lager' ? 'Waldlager' : '';
  const locked = v.kind === KIND.banner && v.team !== f.team && f.open[v.team - 1] !== 1;
  const secret = hero !== undefined && hero[5]! < 0;
  if (hero && id !== f.own?.id && isFlipped(f.own)) {
    return (
      <div className="sba-target bub-game-panel" style={{ ['--sba-team' as string]: '#9b8fc4' }}>
        <b>Verdeckte Karte</b>
        <small>Gleich siehst du wieder, wer das ist</small>
      </div>
    );
  }
  return (
    <div className="sba-target bub-game-panel" style={{ ['--sba-team' as string]: v.team ? TEAM_INFO[v.team].color : '#a8803a' }}>
      <b>{hero ? heroLabel(hero, roster, f.own?.id ?? 0, me) : kind}</b>
      <span className="sba-mini-bar">
        <span style={{ width: `${Math.round(v.dry * 100)}%` }} />
      </span>
      <small>{locked ? 'noch geschützt' : v.kind === KIND.stall ? 'offen, solange du am Ofen bist' : secret ? 'verdeckt' : `${Math.ceil(v.dry * 100)} %`}</small>
    </div>
  );
}

function Shop({ own, session, onClose }: { own: ArenaOwn; session: ArenaSession; onClose: () => void }) {
  const auto = own.auto[1] === 1;
  return (
    <ShopWindow
      title="Bude"
      purse={{ icon: ICON.keks, label: 'Kekse', value: own.cookies }}
      items={shopItems(own)}
      slots={own.items.map((i) => (i >= 0 ? { id: ITEMS[i]!.id, name: ITEMS[i]!.name, icon: ITEM_ICONS[ITEMS[i]!.id]! } : {}))}
      onBuy={(item) => session.hooks.command({ c: 'buy', item })}
      {...(own.home ? { onSell: (slot: number) => session.hooks.command({ c: 'sell', slot }) } : {})}
      onClose={onClose}
      tools={
        <div className="sba-shop-tools">
          <button type="button" role="switch" aria-checked={auto} className="sba-auto bub-game-button" data-arena-auto="" onClick={() => session.hooks.command({ c: 'autoBuy', on: !auto })}>
            <span className="kns-switch" data-on={auto ? '' : undefined} aria-hidden="true">
              <span className="kns-switch-knob" />
            </span>
            Die Bude packt von selbst ein, was empfohlen ist
          </button>
          {!own.home && <p>Du bist unterwegs: Hier siehst du die Auswahl, getauscht wird am Ofen.</p>}
        </div>
      }
    />
  );
}

const WHY: Readonly<Record<string, string>> = {
  teamfahne: 'Die Teamfahne ist aufgetaut.',
  fahnen: 'Mehr Fahnen gesammelt.',
  schneekraft: 'Gleich viele Fahnen – hier stand noch mehr Schnee.',
  gleich: 'Alles gleich – das war knapp!',
};

function Result({ f, own, face, isHost, onAgain, onLobby }: { f: ArenaFrame; own: ArenaOwn | null; face: string | undefined; isHost: boolean; onAgain: () => void; onLobby: () => void }) {
  const o = f.over!;
  const made = own?.made ?? [0, 0, 0, 0];
  const title = o.winner === 0 ? 'Unentschieden!' : `${TEAM_INFO[o.winner].name} gewinnt!`;
  const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
  const melted = Math.round(made[2]! / 10) / 10;
  const side = (team: 1 | 2) => (
    <span className={`sba-final-side${o.winner === team ? ' sba-final-win' : ''}`} style={{ ['--sba-team' as string]: TEAM_INFO[team].color }}>
      <HudIconView icon={ICON.fahne} />
      <b>{f.flags[team - 1]}</b>
      <span>{TEAM_INFO[team].name}</span>
    </span>
  );
  return (
    <div className="sba-result">
      <div className="sba-final" role="img" aria-label={`Fahnen: ${TEAM_INFO[1].name} ${f.flags[0]}, ${TEAM_INFO[2].name} ${f.flags[1]}`}>
        {side(1)}
        {face && <img src={face} alt="" draggable={false} />}
        {side(2)}
      </div>
      <ResultCard
        title={title}
        timeMs={null}
        rows={[
          { label: 'Du hast nass gemacht', value: `${count(made[0]!, 'Figur', 'Figuren')}, ${made[1]} Helfer` },
          { label: 'Du hast geschmolzen', value: `${String(melted).replace('.', ',')} ${melted === 1 ? 'Schneemann' : 'Schneemänner'}` },
          ...(made[3]! > 0 ? [{ label: 'Du hast getrocknet', value: `${made[3]} Nässe` }] : []),
        ]}
        note={`${WHY[o.why] ?? ''} ${o.winner === f.team ? 'Stark gespielt, alle zusammen!' : 'Schön gespielt – gleich noch mal?'}`}
        team={null}
        againLabel={isHost ? 'Nochmal' : 'Karte ausblenden'}
        backLabel={isHost ? 'Zur Aufstellung' : 'Welt verlassen'}
        onAgain={onAgain}
        onBack={onLobby}
      />
    </div>
  );
}

const KEYS: readonly (readonly [string, string])[] = [
  ['Rechtsklick', 'Laufen oder Ziel wählen'],
  ['Q W E R', 'Fähigkeiten zum Mauszeiger'],
  ['Umschalt + Q', 'Fähigkeit verbessern'],
  ['A, dann Klick', 'Vorrücken und unterwegs werfen'],
  ['S', 'Stehen bleiben'],
  ['B', 'Heimweg, am Ofen die Bude'],
  ['G', 'Zurufe ans Team'],
  ['Alt + Klick', 'Zeichen auf die Karte'],
  ['Tab', 'Beide Teams'],
  ['Leertaste', 'Kamera zur Figur'],
  ['Y', 'Kamera folgt oder ist frei'],
  ['Pfeile, Mausrad', 'Kamera schieben, zoomen'],
];
function KeyHelp() {
  return (
    <div className="sba-keys">
      <dl>
        {KEYS.map(([k, v]) => (
          <div key={k}>
            <dt>
              <kbd>{k}</kbd>
            </dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h4>Controller</h4>
      <dl>
        {padKeyRows(ARENA_HUD, 'spielen')
          .map((r) => (r.key === 'Rechter Stick' ? { ...r, verb: 'Richtung der Fähigkeit' } : r))
          .map((r) => (
            <div key={r.key}>
              <dt>
                <kbd>{r.key}</kbd>
              </dt>
              <dd>{r.verb}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
