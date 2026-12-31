import { AlertStrip, CommandDeck, HudIconView, PeopleBand, ProductionPanel, ResourceBar, ScoreBar, StratFrame, StrategyMap, UnitCards, WorldMenu, type PeopleBandProps, type WorldMenuSection } from '@brett-und-blatt/hud';
import { stratMapSize, symbolIcon, type DeckCommand, type HudAlert, type StratFormKind, type StrategyMapPoint, type UnitCardView } from '@brett-und-blatt/hud/light';
import { FLAG_UNBUILT, TEAM_INFO } from '@brett-und-blatt/strategie/light';
import { useMemo, type ReactNode } from 'react';
import { CELLS, Ground, QUEUE_MAX, ROOMS, SOURCES, UNITS, UNIT_KINDS, actorLabel, blockAt, kindOf, nestOf, roomOf, sourceOf, unitOf, type AntMap, type Duty } from '../rules';
import type { AntActions } from './actions';
import { ROOM_ICONS, UNIT_ICONS, deckFor } from './deck';
import type { AntSession } from './session';

/* Alle Anzeigen der laufenden Runde. Liest den Stand der Sitzung; wird höchstens achtmal je Sekunde neu gezeichnet. */

const BOUNDS = { minX: -CELLS / 2, maxX: CELLS / 2, minZ: -CELLS / 2, maxZ: CELLS / 2 };
const TEAM_COLORS: readonly [string, string] = [TEAM_INFO[1].paint, TEAM_INFO[2].paint];
/** Wiese, Bau, Hindernis. */
const TERRAIN = ['#9cc96b', '#b98a5c', '#5f8a4a'] as const;
const DUTY_TEXT: Readonly<Record<Duty, string>> = { frei: 'wartet', gehen: 'unterwegs', sammeln: 'sammelt', heim: 'trägt heim', graben: 'gräbt', bauen: 'richtet ein', spritzen: 'spritzt', nass: 'nass' };

export const TIPS = [
  { id: 'waehlen', title: 'Wähle Arbeiterinnen', mouse: 'Zieh mit der linken Maustaste einen Rahmen um deine Ameisen.', touch: 'Tippe „Alle“ unten links an.' },
  { id: 'sammeln', title: 'Schick sie zum Futter', mouse: 'Rechtsklick auf einen Krümelhaufen. Sie tragen von allein weiter.', touch: 'Tippe unten auf den Korb oder oben auf einen Krümelhaufen. Sie tragen von allein weiter.' },
  { id: 'schluepfen', title: 'Lass Nachwuchs schlüpfen', mouse: 'Ohne Auswahl (Esc) liegt die Arbeiterin auf Q.', touch: '„Abwählen“, dann unten die Arbeiterin antippen.' },
  { id: 'graben', title: 'Grabt einen Raum', mouse: 'Rechtsklick auf helle Erde im Bau. Die nächsten Ameisen kommen.', touch: 'Tippe helle Erde im Bau an, dann „Graben“.' },
  { id: 'kammer', title: 'Richte eine Kammer ein', mouse: 'Klick den freien Raum an und wähle eine Kammer. Die Kinderstube schafft Platz.', touch: 'Tippe den freien Raum an und wähle eine Kammer. Die Kinderstube schafft Platz.' },
] as const;

function terrainOf(map: AntMap): { grid: Uint8Array; cells: number; colors: readonly string[] } {
  const grid = new Uint8Array(CELLS * CELLS);
  for (let z = 0; z < CELLS; z += 1) {
    for (let x = 0; x < CELLS; x += 1) {
      const [wx, wz] = [x + 0.5 - CELLS / 2, z + 0.5 - CELLS / 2];
      grid[z * CELLS + x] = nestOf(blockAt(wx, wz)) ? 1 : map.obstacles.some((o) => Math.hypot(o.x - wx, o.z - wz) < o.r + 0.5) ? 2 : 0;
    }
  }
  return { grid, cells: CELLS, colors: TERRAIN };
}

export interface GameHudProps {
  s: AntSession;
  actions: AntActions;
  map: AntMap;
  form: StratFormKind;
  touch: boolean;
  alerts: readonly HudAlert[];
  onDismiss: (id: string) => void;
  tip: (typeof TIPS)[number] | null;
  onTipsOff: () => void;
  menuSections: readonly WorldMenuSection[];
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  onBack: () => void;
  people: PeopleBandProps | undefined;
  lasso: boolean;
  onLasso: (on: boolean) => void;
  bigMap: boolean;
  onBigMap: (open: boolean) => void;
  shaking: boolean;
  keys: boolean;
  paused: boolean;
  onPause: ((on: boolean) => void) | null;
  onBlocked: (c: DeckCommand) => void;
  result: ReactNode;
}

export function GameHud(p: GameHudProps) {
  const { s, actions, form } = p;
  const f = s.frame;
  const phone = form !== 'desktop';
  const landscape = form === 'phone-landscape';
  const terrain = useMemo(() => terrainOf(p.map), [p.map]);
  const fog = useMemo(() => ({ grid: s.ground.fog!, cells: CELLS }), [s]);
  const [crumbs, used, supply] = f?.v ?? [0, 0, 0];
  const deck = deckFor(s);
  const units = s.selectedUnits();
  const picked = s.picked();
  const idle = s.idleWorkers().length;
  const over = f?.over != null;

  const points: StrategyMapPoint[] = [];
  for (const v of s.book.list) {
    const k = kindOf(v.kind);
    if (k === 'erde' || k === 'stein' || k === 'platz') continue;
    const at = { id: String(v.id), x: v.x, z: v.z };
    if (sourceOf(v.kind)) points.push({ ...at, shape: 'dot', color: v.extra > 0 ? '#e5404b' : '#8a7a66', size: 3.4 });
    else points.push({ ...at, shape: k === 'koenigin' ? 'flag' : roomOf(v.kind) ? 'square' : v.team === 1 ? 'dot' : 'diamond', color: v.team ? TEAM_INFO[v.team].color : '#777777', size: k === 'koenigin' ? 5 : roomOf(v.kind) ? 4 : s.live.selected.has(v.id) ? 3.4 : 2.4 });
  }
  const map = (size: number, label: string) => (
    <StrategyMap
      size={size}
      bounds={BOUNDS}
      terrain={terrain}
      fog={fog}
      version={s.ground.version}
      points={points}
      {...(s.api.current ? { frame: s.api.current.frame() } : {})}
      teamColors={TEAM_COLORS}
      label={label}
      onLook={(x, z) => s.api.current?.focus(x, z, { glide: false })}
      onCommand={(x, z) => (s.targeting ? actions.target(x, z, null) : void actions.context(null, x, z))}
      commandMode={s.targeting !== null}
    />
  );

  const cards: UnitCardView[] = units.map((v) => {
    const k = unitOf(v.kind)!;
    return { id: String(v.id), name: UNITS[k].name, kind: UNITS[k].plural, icon: UNIT_ICONS[k], dry: v.dry, note: DUTY_TEXT[s.note(v.id).duty] };
  });

  const queue = () => {
    const [progress = 0, ...eggs] = f?.q ?? [];
    return (
      <ProductionPanel
        title="Königin"
        icon={symbolIcon('herz')}
        note={eggs.length > 0 ? 'Ein Ei nach dem anderen schlüpft.' : used >= supply && f ? 'Kein Platz mehr: Richte eine Kinderstube ein.' : phone ? 'Lass Arbeiterinnen schlüpfen.' : 'Lass Arbeiterinnen schlüpfen oder wähle Erde im Bau zum Graben.'}
        queue={eggs.map((code, i) => ({ key: `${i}-${code}`, icon: UNIT_ICONS[UNIT_KINDS[code] ?? 'arbeiterin'], label: UNITS[UNIT_KINDS[code] ?? 'arbeiterin'].name, ...(i === 0 ? { progress: progress / 100 } : {}) }))}
        max={QUEUE_MAX}
        // Zurücknehmen geht nur von hinten; ein Tipp auf irgendein Ei nimmt das letzte.
        onCancel={() => actions.deck('cancel')}
      />
    );
  };
  const info = () => {
    const v = picked!;
    const room = roomOf(v.kind);
    const src = sourceOf(v.kind);
    const unit = unitOf(v.kind);
    const k = kindOf(v.kind);
    const text = room
      ? v.flags & FLAG_UNBUILT
        ? `${v.extra} % eingerichtet.`
        : ROOMS[room].text
      : src
        ? v.extra === 0
          ? 'Leer. Nach einer Weile liegt hier wieder etwas.'
          : `Noch etwa ${Math.max(1, Math.round((v.extra / 255) * SOURCES[src].max))} Krümel.`
        : unit
          ? UNITS[unit].text
          : k === 'erde'
            ? v.extra === 1
              ? 'Hier könnt ihr graben. Manchmal liegt ein Samen darin.'
              : 'Grabt zuerst den Block davor.'
            : k === 'platz'
              ? 'Platz für eine Kammer.'
              : k === 'koenigin'
                ? 'Die Königin des anderen Volks.'
                : 'Zu hart zum Graben.';
    return (
      <div className="hud-production bub-game-panel abu-info">
        <div className="hud-production-head">
          <HudIconView icon={room ? ROOM_ICONS[room] : unit ? UNIT_ICONS[unit] : symbolIcon(src ? 'keks' : 'bauen')} />
          <span className="hud-production-titles">
            <b>{actorLabel(v.kind)}</b>
            <small>{text}</small>
          </span>
        </div>
      </div>
    );
  };

  const banner = s.targeting && (
    <div className="abu-banner bub-game-panel" role="status">
      <span>{`${s.targeting.mode === 'go' ? 'Gehen' : 'Vorrücken'}: Ziel ${p.touch ? 'antippen' : 'anklicken'}`}</span>
      <button type="button" className="bub-game-button" onMouseDown={(e) => e.preventDefault()} onClick={() => actions.escape()}>
        Abbrechen
      </button>
    </div>
  );
  const clear = (phone || p.touch) && s.live.selected.size > 0 && (
    <button type="button" className="bub-game-button abu-small" aria-label="Auswahl aufheben" data-abu-clear="" onMouseDown={(e) => e.preventDefault()} onClick={() => actions.clear()}>
      Abwählen
    </button>
  );
  const own = picked && kindOf(picked.kind) === 'koenigin' && picked.team === s.team;
  const center = (
    <div className="hud-stack abu-center">
      {phone && banner}
      <div className="abu-with-clear">
        {units.length > 0 ? (
          <div className="abu-selection bub-game-panel" data-abu-selection={units.length}>
            <b>{units.length === 1 ? `${cards[0]!.name}, ${cards[0]!.note}` : `${units.length} Ameisen`}</b>
            <UnitCards
              units={cards}
              max={form === 'phone-portrait' ? 4 : phone ? 5 : 14}
              onPick={(_, mode, ids) => {
                const list = ids.map(Number);
                if (mode === 'drop') s.select([...s.live.selected].filter((id) => !list.includes(id)));
                else if (mode === 'kind' && ids.length === 1) actions.selectKindOnScreen(list[0]!, false);
                else actions.select(list);
              }}
            />
          </div>
        ) : picked && !own ? (
          info()
        ) : phone && (f?.q.length ?? 0) === 0 ? null : (
          queue()
        )}
        {clear}
      </div>
    </div>
  );

  const step = p.tip ? TIPS.findIndex((t) => t.id === p.tip!.id) : -1;
  const tipCard = p.tip && !over && (
    <div className="abu-tip bub-game-panel" role="note" data-abu-tip={p.tip.id}>
      <div className="abu-tip-head">
        <small>{`Schritt ${step + 1} von ${TIPS.length}`}</small>
        <button type="button" className="bub-game-button abu-tip-close" aria-label="Anleitung ausblenden" onMouseDown={(e) => e.preventDefault()} onClick={p.onTipsOff}>
          ✕
        </button>
      </div>
      <b>{p.tip.title}</b>
      <span>{p.touch ? p.tip.touch : p.tip.mouse}</span>
    </div>
  );

  const goal = f?.goal ?? 1000;
  const side = (t: 1 | 2) => ({ name: TEAM_INFO[t].name, share: Math.min(1, (f?.s[t - 1] ?? 0) / goal), color: TEAM_INFO[t].color, mark: TEAM_INFO[t].mark });
  const score = <ScoreBar left={side(1)} right={side(2)} leftText={String(f?.s[0] ?? 0)} rightText={String(f?.s[1] ?? 0)} timeLeft={f ? Math.max(0, f.len - f.t) : 0} center={`Ziel ${goal}`} />;
  const resources = (
    <div className={`abu-stock${p.shaking ? ' abu-shake' : ''}`} data-abu-stock="">
      <ResourceBar
        items={[
          { id: 'kruemel', label: 'Krümel', icon: symbolIcon('keks'), value: crumbs },
          { id: 'plaetze', label: 'Plätze', icon: symbolIcon('plaetze'), value: used, max: supply, low: used >= supply && f !== null },
        ]}
      />
    </div>
  );
  const menu = <WorldMenu title="Ameisenbau" eKey={false} subtitle="Prototyp" onBack={p.onBack} sections={p.menuSections} open={p.menuOpen} onOpenChange={p.onMenu} compact={phone} />;
  const people = <PeopleBand {...(p.people ?? { people: [] })} />;
  const toggle = (id: string, label: string, icon: string, on: boolean | null, run: () => void, badge = 0) => (
    <button type="button" className="bub-game-button abu-touch-button" {...(on !== null ? { 'aria-pressed': on } : {})} data-abu-action={id} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      <HudIconView icon={symbolIcon(icon)} />
      <small>{label}</small>
      {badge > 0 && <span className="abu-badge">{badge}</span>}
    </button>
  );
  const helpers = (
    <div className="abu-touch" role="group" aria-label="Auswahl">
      {toggle('workers', phone ? 'Alle' : 'Alle Arbeiterinnen', 'gruppe', null, () => actions.selectWorkers())}
      {toggle('guards', phone ? 'Wache' : 'Wächterinnen', 'schild', null, () => actions.selectFighters())}
      {(phone || p.touch) && toggle('lasso', 'Umkreisen', 'auswaehlen', p.lasso, () => p.onLasso(!p.lasso))}
      {toggle('idle', phone ? 'Freie' : 'Freie Arbeiterin', 'bauer', null, () => actions.nextIdle(), idle)}
    </div>
  );
  const tools = (
    <div className="abu-touch" role="group" aria-label="Karte und Zeit">
      {phone && toggle('map', 'Karte', 'karte', null, () => p.onBigMap(true))}
      {p.onPause && toggle('pause', p.paused ? 'Weiter' : 'Pause', p.paused ? 'vor' : 'pause', p.paused, () => p.onPause!(!p.paused))}
    </div>
  );
  const alerts = (
    <div className="hud-stack">
      <AlertStrip alerts={p.alerts} onDismiss={p.onDismiss} />
      {form === 'phone-portrait' && p.alerts.every((a) => a.gone) && !banner && tipCard}
    </div>
  );

  return (
    <>
      {!phone && banner && <div className="abu-banner-dock">{banner}</div>}
      <StratFrame
        form={form}
        topLeft={
          phone ? (
            <div className="abu-topline">
              {menu}
              {landscape && resources}
            </div>
          ) : (
            <div className="hud-stack abu-topleft">
              {menu}
              {resources}
              {tipCard}
            </div>
          )
        }
        top={
          form === 'phone-portrait' ? (
            <div className="hud-stack abu-topmid">
              {score}
              {resources}
            </div>
          ) : (
            score
          )
        }
        topRight={
          landscape ? (
            <div className="hud-stack abu-topright">
              {people}
              {tipCard}
            </div>
          ) : (
            people
          )
        }
        alerts={alerts}
        map={
          phone ? (
            <div className="hud-stack abu-mapstack">
              {map(stratMapSize(form), 'Karte: antippen zum Hinsehen, lange drücken für einen Befehl')}
              {tools}
            </div>
          ) : (
            map(190, 'Karte: anklicken zum Hinsehen, Rechtsklick für einen Befehl')
          )
        }
        center={over ? null : center}
        commands={over ? null : <CommandDeck spec={deck} mode={deck.page} keysActive={p.keys} onCommand={(_, c) => actions.deck(c.id)} onBlocked={(_, c) => p.onBlocked(c)} />}
        touchLeft={over || (phone && s.targeting) ? null : helpers}
        touchRight={over || phone ? null : tools}
      >
        {p.result ??
          (p.bigMap ? (
            <div className="abu-bigmap bub-game-panel" role="dialog" aria-label="Große Karte">
              <div className="abu-bigmap-head">
                <b>Karte</b>
                <button type="button" className="bub-game-button" aria-label="Karte schließen" onClick={() => p.onBigMap(false)}>
                  ✕
                </button>
              </div>
              {map(typeof window === 'undefined' ? 480 : Math.max(220, Math.min(620, window.innerWidth - 60, window.innerHeight - 160)), 'Große Karte')}
            </div>
          ) : p.paused ? (
            <div className="abu-pause bub-game-panel" role="status">
              <b>Pause</b>
              <button type="button" className="bub-game-button bub-game-button-primary" onClick={() => p.onPause?.(false)}>
                Weiterspielen
              </button>
            </div>
          ) : null)}
      </StratFrame>
    </>
  );
}
