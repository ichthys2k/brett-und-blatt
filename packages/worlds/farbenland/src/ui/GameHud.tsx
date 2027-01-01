import {
  AlertStrip,
  CommandDeck,
  ControlGroups,
  HudIconView,
  PeopleBand,
  PhraseWheel,
  ProductionPanel,
  ResourceBar,
  ScoreBar,
  StatSpark,
  StratFrame,
  StrategyMap,
  UnitCards,
  WorldMenu,
  type PeopleBandProps,
  type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { stratMapSize, symbolIcon, type DeckCommand, type HudAlert, type StratFormKind, type StrategyMapPing, type StrategyMapPoint, type UnitCardView } from '@brett-und-blatt/hud/light';
import { FLAG_UNBUILT, FLAG_WET, PING_KINDS, PING_LABELS, PING_SECONDS, TEAM_INFO, TEAM_PHRASES, type PingKind } from '@brett-und-blatt/strategie/light';
import { useMemo, type ReactNode } from 'react';
import { BUILDINGS, LEAD, QUEUE_MAX, UNITS } from '../data';
import type { Land } from '../land';
import { BUILDING_KINDS, MAP_SIZE, UNIT_KINDS, type UnitKind } from '../types';
import type { LandActions } from './actions';
import { QUICK_UNITS, deckFor } from './deck';
import { BUILDING_ICONS, DUTY_TEXT, UNIT_ICONS, actorLabel, buildingOf, isResource, missingText, queueJob, unitOf } from './kinds';
import { ABILITY, trainBlock, trainerFor } from './orders';
import type { LandSession, Targeting } from './session';
import { TIPS, type useTips } from './tips';

/* Alle Anzeigen der laufenden Runde. Liest den Stand der Sitzung; wird höchstens achtmal je Sekunde neu gezeichnet. */

const BOUNDS = { minX: -MAP_SIZE / 2, maxX: MAP_SIZE / 2, minZ: -MAP_SIZE / 2, maxZ: MAP_SIZE / 2 };
const TEAM_COLORS: readonly [string, string] = [TEAM_INFO[1].paint, TEAM_INFO[2].paint];
const TERRAIN: Readonly<Record<Land['theme'], readonly string[]>> = {
  wiese: ['#9cc37a', '#d9c48f', '#cbb98c', '#5db4dc', '#4d7f47'],
  herbst: ['#c9b26a', '#dcc79a', '#cdb68a', '#5aa3c9', '#9a6a32'],
  strand: ['#ecd9a3', '#f4e8c4', '#dcc692', '#4fbfd6', '#7ea85a'],
};
const PING_ICONS: Readonly<Record<PingKind, string>> = { hierhin: 'gehen', achtung: 'ping', hilfe: 'herz', danke: 'stern' };
export const PINGS = PING_KINDS.map((id) => ({ id, label: PING_LABELS[id], icon: symbolIcon(PING_ICONS[id]) }));

export function terrainOf(land: Land): { grid: Uint8Array; cells: number; colors: readonly string[] } {
  const grid = new Uint8Array(MAP_SIZE * MAP_SIZE);
  for (let i = 0; i < grid.length; i += 1) grid[i] = land.water[i] ? 3 : !land.paintable[i] ? 4 : (land.floor[i] ?? 0) > 2 ? 0 : (land.floor[i] ?? 0);
  return { grid, cells: MAP_SIZE, colors: TERRAIN[land.theme] };
}

export function targetingText(t: Targeting, touch: boolean): string {
  const pick = touch ? 'antippen' : 'anklicken';
  switch (t.mode) {
    case 'go':
      return `Gehen: Ziel ${pick}`;
    case 'advance':
      return `Vorrücken: Ziel ${pick}`;
    case 'patrol':
      return `Streife: anderes Ende ${pick}`;
    case 'rally':
      return `Sammelpunkt: Stelle ${pick}`;
    case 'ability':
      return `${ABILITY[t.ability].name}: Stelle im hellen Kreis ${pick}`;
    case 'build':
      return touch ? `${BUILDINGS[t.building].name}: Platz suchen, dann bauen` : `${BUILDINGS[t.building].name}: Platz ${pick}`;
    case 'ping':
      return `„${PING_LABELS[t.ping]}“: Stelle ${pick}`;
  }
}

export interface GameHudProps {
  s: LandSession;
  actions: LandActions;
  land: Land;
  form: StratFormKind;
  /** Bedienung mit Fingern (Knöpfe, kein Schweben). */
  touch: boolean;
  alerts: readonly HudAlert[];
  onDismiss: (id: string) => void;
  tips: ReturnType<typeof useTips>;
  menuSections: readonly WorldMenuSection[];
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  onBack: () => void;
  people: PeopleBandProps | undefined;
  storing: boolean;
  onStoring: (on: boolean) => void;
  lasso: boolean;
  onLasso: (on: boolean) => void;
  wheel: boolean;
  onWheel: (open: boolean) => void;
  onPing: (kind: PingKind) => void;
  onPhrase: (i: number) => void;
  bigMap: boolean;
  onBigMap: (open: boolean) => void;
  shaking: boolean;
  keys: boolean;
  paused: boolean;
  /** Nur im Einzelspiel. */
  onPause: ((on: boolean) => void) | null;
  onBlocked: (c: DeckCommand) => void;
  result: ReactNode;
}

export function GameHud(p: GameHudProps) {
  const { s, actions, form } = p;
  const f = s.frame;
  const phone = form !== 'desktop';
  const terrain = useMemo(() => terrainOf(p.land), [p.land]);
  const paint = useMemo(() => ({ grid: s.ground.paint!, cells: MAP_SIZE }), [s]);
  const fog = useMemo(() => ({ grid: s.ground.fog!, cells: MAP_SIZE }), [s]);
  const stock = s.stock();
  const deck = deckFor(s);
  const units = s.selectedUnits();
  const building = units.length === 0 ? s.selectedBuildings() : [];
  const other = units.length === 0 && building.length === 0 ? [...s.live.selected].map((id) => s.book.byId.get(id)).find((v) => v) : undefined;
  const idle = s.idleWorkers().length;
  const now = performance.now();
  const over = f?.over != null;

  const points: StrategyMapPoint[] = [];
  for (const v of s.book.list) {
    if (isResource(v.kind)) continue;
    const b = buildingOf(v.kind);
    points.push({ id: String(v.id), x: v.x, z: v.z, shape: b === 'haus' ? 'flag' : b ? 'square' : v.team === 1 ? 'dot' : 'diamond', color: v.team ? TEAM_INFO[v.team].color : '#777777', size: b === 'haus' ? 5 : b ? 4 : s.live.selected.has(v.id) ? 3.4 : 2.4 });
  }
  const pings: StrategyMapPing[] = s.pings.map((x) => ({ id: x.id, x: x.x, z: x.z, kind: x.kind, age: Math.min(1, (now - x.bornMs) / (PING_SECONDS * 1000)) }));
  const map = (size: number, label: string) => (
    <StrategyMap
      size={size}
      bounds={BOUNDS}
      terrain={terrain}
      paint={paint}
      fog={fog}
      version={s.ground.version}
      points={points}
      pings={pings}
      {...(s.api.current ? { frame: s.api.current.frame() } : {})}
      teamColors={TEAM_COLORS}
      label={label}
      onLook={(x, z) => s.api.current?.focus(x, z, { glide: false })}
      onCommand={(x, z) => (s.targeting ? actions.target(x, z, null) : void actions.context(null, x, z))}
      commandMode={s.targeting !== null && s.targeting.mode !== 'ping' && s.targeting.mode !== 'build' && s.targeting.mode !== 'ability'}
      onPing={(x, z) => (s.targeting?.mode === 'ping' ? actions.target(x, z, null) : actions.ping('hierhin', { x, z }))}
      pingMode={s.targeting?.mode === 'ping'}
    />
  );

  const cards: UnitCardView[] = units.map((v) => {
    const k = unitOf(v.kind)!;
    const note = s.note(v.id);
    return { id: String(v.id), name: UNITS[k].name, kind: UNITS[k].plural, icon: UNIT_ICONS[k], dry: v.dry, note: DUTY_TEXT[note.duty] };
  });
  const lead = s.leadKind();
  const summary = units.length === 1 ? `${UNITS[lead!].name}, ${cards[0]!.note}` : units.length > 1 ? `${units.length} Figuren${s.selectedKinds().length > 1 ? `, Befehle für ${UNITS[lead!].plural}` : ''}` : '';

  const production = () => {
    const b = [...building].sort((x, y) => s.queueOf(y.id).jobs.length - s.queueOf(x.id).jobs.length)[0]!;
    const kind = buildingOf(b.kind)!;
    const def = BUILDINGS[kind];
    const unbuilt = (b.flags & FLAG_UNBUILT) !== 0;
    const q = s.queueOf(b.id);
    const makes = def.trains.length > 0;
    const note = unbuilt ? 'Im Bau. Mehr Bauern bauen schneller.' : b.dry < 0.995 ? `Wird umgefärbt: noch ${Math.round(b.dry * 100)} %. Bauern bessern aus.` : makes ? (phone ? undefined : p.touch ? 'Sammelpunkt: Fahnen-Knopf, dann Stelle antippen' : 'Rechtsklick setzt den Sammelpunkt') : def.text;
    return (
      <ProductionPanel
        title={building.length > 1 ? `${def.name} (${building.length} gewählt)` : def.name}
        icon={BUILDING_ICONS[kind]}
        {...(note ? { note } : {})}
        {...(unbuilt ? { progress: b.extra / 100 } : {})}
        queue={q.jobs.map((code, i) => {
          const job = queueJob(code);
          return { key: `${i}-${code}`, icon: job.icon, label: job.name, ...(i === 0 ? { progress: q.progress } : {}) };
        })}
        max={unbuilt || !makes ? 0 : QUEUE_MAX}
        onCancel={(i) => actions.cancel(i, b.id)}
      />
    );
  };
  const info = () => {
    const v = other!;
    const u = unitOf(v.kind);
    const b = buildingOf(v.kind);
    const text = u ? UNITS[u].text : b ? BUILDINGS[b].text : actorLabel(v.kind) === 'Farbblume' ? 'Bauern sammeln hier Farbe.' : 'Bauern sammeln hier Holz.';
    return (
      <div className="hud-production bub-game-panel fbl-info">
        <div className="hud-production-head">
          <HudIconView icon={u ? UNIT_ICONS[u] : b ? BUILDING_ICONS[b] : symbolIcon(actorLabel(v.kind) === 'Farbblume' ? 'farbe' : 'holz')} />
          <span className="hud-production-titles">
            <b>{actorLabel(v.kind)}</b>
            <small>{v.team ? TEAM_INFO[v.team].name : 'Rohstoff'}</small>
          </span>
        </div>
        <small>{text}</small>
      </div>
    );
  };

  /** Ohne Auswahl: alles, was dem Team gehört, je Art ein Knopf zum Auswählen. */
  const overview = () => {
    const unitKinds = UNIT_KINDS.map((k) => ({ key: k, name: UNITS[k].name, plural: UNITS[k].plural, icon: UNIT_ICONS[k], ids: s.ownUnits(k).map((v) => v.id) }));
    const wet = s.book.list.filter((v) => v.team === s.team && unitOf(v.kind) !== null && v.flags & FLAG_WET).length;
    const houses = BUILDING_KINDS.map((k) => ({ key: k, name: BUILDINGS[k].name, plural: BUILDINGS[k].name, icon: BUILDING_ICONS[k], ids: s.ownBuildings(k).map((v) => v.id) }));
    return (
      <div className="fbl-overview" role="group" aria-label="Euer Team" data-fbl-overview="">
        <b>Euer Team</b>
        <div className="fbl-overview-row">
          {[...unitKinds, ...houses].filter((e) => e.ids.length > 0).map((e) => (
            <button key={e.key} type="button" className="bub-game-button fbl-overview-button" aria-label={`${e.name}: ${e.ids.length}, alle auswählen`} data-fbl-kind={e.key} onMouseDown={(ev) => ev.preventDefault()} onClick={() => actions.select(e.ids)}>
              <HudIconView icon={e.icon} />
              <strong>{e.ids.length}</strong>
              <small>{e.ids.length > 1 ? e.plural : e.name}</small>
            </button>
          ))}
        </div>
        <span>{wet > 0 ? `${wet} ${wet === 1 ? 'Figur läuft' : 'Figuren laufen'} zum Trocknen heim.` : 'Zieh einen Rahmen um Figuren oder klick ein Gebäude an.'}</span>
      </div>
    );
  };

  const groupsShown = !phone || p.storing || s.groups.some((g) => g.length > 0);
  const groups = (
    <ControlGroups
      groups={s.groups.map((g) => {
        const first = s.book.byId.get(g[0] ?? -1);
        const u = first ? unitOf(first.kind) : null;
        const b = first ? buildingOf(first.kind) : null;
        return { count: g.length, ...(u ? { icon: UNIT_ICONS[u] } : b ? { icon: BUILDING_ICONS[b] } : {}) };
      })}
      storing={p.storing}
      onGroup={(i, store) => {
        actions.group(i, store);
        p.onStoring(false);
      }}
      {...(phone ? {} : { onStoreToggle: () => p.onStoring(!p.storing) })}
    />
  );
  const banner = s.targeting && (
    <div className="fbl-banner bub-game-panel" role="status" data-fbl-banner="">
      <span>{targetingText(s.targeting, p.touch)}</span>
      {s.targeting.mode === 'build' && p.touch && (
        <button type="button" className="bub-game-button bub-game-button-primary" data-fbl-place="" onClick={() => s.targeting?.mode === 'build' && s.ghost && actions.place(s.targeting.building, s.ghost.x, s.ghost.z, false)}>
          Hier bauen
        </button>
      )}
      <button type="button" className="bub-game-button" onMouseDown={(e) => e.preventDefault()} onClick={() => actions.escape()}>
        Abbrechen
      </button>
    </div>
  );
  const clear = (
    <button type="button" className="bub-game-button fbl-small" aria-label="Auswahl aufheben" data-fbl-clear="" onMouseDown={(e) => e.preventDefault()} onClick={() => actions.clear()}>
      Abwählen
    </button>
  );
  // Ohne Maus und Tasten braucht es den Knopf, auch am großen Bildschirm (Tablet quer).
  const fingers = phone || p.touch;
  const center = (
    <div className="hud-stack fbl-center">
      {phone && banner}
      {phone && groupsShown && groups}
      {phone && s.targeting ? null : units.length > 0 ? (
        <div className="fbl-selection bub-game-panel" data-fbl-selection={units.length}>
          <div className="fbl-selection-head">
            <span>{summary}</span>
          </div>
          <UnitCards
            units={cards}
            max={phone ? 6 : 14}
            onPick={(_, mode, ids) => {
              const list = ids.map(Number);
              if (mode === 'drop') s.select([...s.live.selected].filter((id) => !list.includes(id)));
              else if (mode === 'kind' && ids.length === 1) {
                const k = s.book.byId.get(list[0]!)?.kind;
                actions.select(units.filter((v) => v.kind === k).map((v) => v.id));
              } else actions.select(list);
            }}
          />
          {fingers && (
            <span className="fbl-selection-tools">
              {phone && <button type="button" className="bub-game-button fbl-small" aria-pressed={p.storing} aria-label={p.storing ? 'Merken abbrechen' : 'Auswahl in einer Gruppe merken'} data-fbl-store="" onMouseDown={(e) => e.preventDefault()} onClick={() => p.onStoring(!p.storing)}>
                Merken
              </button>}
              {clear}
            </span>
          )}
        </div>
      ) : building.length > 0 ? (
        fingers ? (
          <div className="fbl-with-clear">
            {production()}
            {clear}
          </div>
        ) : (
          production()
        )
      ) : other ? (
        fingers ? (
          <div className="fbl-with-clear">
            {info()}
            {clear}
          </div>
        ) : (
          info()
        )
      ) : (
        !phone && overview()
      )}
      {!phone && groups}
    </div>
  );

  const tip = over ? null : p.tips.current;
  const step = tip ? TIPS.findIndex((t) => t.id === tip.id) : -1;
  const tipCard = tip && (
    <div className="fbl-tip bub-game-panel" role="note" data-fbl-tip={tip.id}>
      <div className="fbl-tip-head">
        <span className="fbl-tip-dots" aria-label={`Schritt ${step + 1} von ${TIPS.length}`}>
          {TIPS.map((t) => (
            <i key={t.id} data-on={p.tips.state.done.includes(t.id) ? '' : undefined} data-now={t.id === tip.id ? '' : undefined} />
          ))}
        </span>
        <button type="button" className="bub-game-button fbl-tip-close" aria-label="Anleitung ausblenden" onMouseDown={(e) => e.preventDefault()} onClick={p.tips.dismiss}>
          ✕
        </button>
      </div>
      <b>{tip.title}</b>
      <span>{p.touch ? tip.touch : tip.mouse}</span>
    </div>
  );

  const [leadTeam = 0, leadFor = 0] = f?.k ?? [];
  const left = f ? Math.max(0, f.len - f.t) : 0;
  const score = (
    <ScoreBar
      left={{ name: TEAM_INFO[1].name, share: (f?.s[0] ?? 0) / 1000, color: TEAM_INFO[1].color, mark: TEAM_INFO[1].mark }}
      right={{ name: TEAM_INFO[2].name, share: (f?.s[1] ?? 0) / 1000, color: TEAM_INFO[2].color, mark: TEAM_INFO[2].mark }}
      timeLeft={left}
      {...(phone ? {} : { center: 'Fläche' })}
      {...(leadTeam === 1 || leadTeam === 2 ? { note: `${TEAM_INFO[leadTeam].name} hält 70 %: noch ${Math.max(0, Math.ceil(LEAD.seconds - leadFor))} s` } : {})}
    />
  );
  const resources = (
    <div className={`fbl-stock${p.shaking ? ' fbl-shake' : ''}`} data-fbl-stock="">
      <ResourceBar
        items={[
          { id: 'farbe', label: 'Farbe', icon: symbolIcon('farbe'), value: stock.color, ...(stock.perMinute > 0 && !phone ? { gain: stock.perMinute } : {}) },
          { id: 'holz', label: 'Holz', icon: symbolIcon('holz'), value: stock.wood },
          { id: 'plaetze', label: 'Plätze', icon: symbolIcon('plaetze'), value: stock.used, max: stock.supply, low: stock.used >= stock.supply && f !== null },
        ]}
      />
    </div>
  );
  // Kurve erst ab zwei Messpunkten; im Querformat am Handy ist kein Platz frei.
  const area = s.area.values.length > 1 && (
    <div className="fbl-area bub-game-panel" data-fbl-area="">
      <small aria-hidden="true">Eure Fläche</small>
      <StatSpark label="Eure Fläche in Prozent" values={s.area.values} ceiling={25} width={phone ? 80 : 140} height={phone ? 22 : 36} />
    </div>
  );
  const menu = <WorldMenu title="Farbenland" eKey={false} subtitle={f ? `Ihr spielt für ${TEAM_INFO[s.team].name}` : ''} onBack={p.onBack} sections={p.menuSections} open={p.menuOpen} onOpenChange={p.onMenu} compact={phone} />;
  const people = <PeopleBand {...(p.people ?? { people: [] })} />;

  const quick = (
    <div className="fbl-quick" role="group" aria-label="Schnell-Bau" data-fbl-quick="">
      {QUICK_UNITS.filter((k) => trainerFor(s, k) || k === 'bauer' || k === 'laeufer').map((k: UnitKind) => {
        const at = trainerFor(s, k);
        const queued = (f?.q ?? []).reduce((n, r) => n + r.slice(2).filter((c) => c === UNIT_KINDS.indexOf(k)).length, 0);
        const why = at ? trainBlock(s, k, s.queueOf(at.id).jobs.length) : 'Das Haus fehlt';
        return (
          <button key={k} type="button" className={`bub-game-button fbl-quick-button${why ? ' fbl-quick-off' : ''}`} aria-label={`${UNITS[k].name} herstellen, Kosten ${UNITS[k].color} Farbe${UNITS[k].wood ? ` und ${UNITS[k].wood} Holz` : ''}${why ? `. ${why}` : ''}`} data-fbl-train={k} onClick={() => actions.train(k, 1)}>
            <HudIconView icon={UNIT_ICONS[k]} />
            <small className={missingText(UNITS[k], stock) ? 'fbl-cost-off' : ''}>{UNITS[k].color}</small>
            {queued > 0 && <span className="fbl-badge">{queued}</span>}
          </button>
        );
      })}
    </div>
  );
  const toggle = (id: string, label: string, icon: string, on: boolean | null, run: () => void, badge = 0) => (
    <button type="button" className="bub-game-button fbl-touch-button" {...(on !== null ? { 'aria-pressed': on } : {})} data-fbl-action={id} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      <HudIconView icon={symbolIcon(icon)} />
      <small>{label}</small>
      {badge > 0 && <span className="fbl-badge">{badge}</span>}
    </button>
  );
  const helpers = (
    <div className="fbl-touch" role="group" aria-label="Auswahl">
      {toggle('all', phone ? 'Alle' : 'Alle Figuren', 'gruppe', null, () => actions.selectFighters())}
      {(phone || p.touch) && toggle('lasso', 'Auswählen', 'auswaehlen', p.lasso, () => p.onLasso(!p.lasso))}
      {toggle('idle', phone ? 'Bauer' : 'Freier Bauer', 'bauer', null, () => actions.nextIdle(), idle)}
    </div>
  );
  const tools = (
    <div className="fbl-touch" role="group" aria-label="Team und Zeit">
      {toggle('phrases', 'Zurufe', 'sprechblase', p.wheel, () => p.onWheel(!p.wheel))}
      {phone && toggle('map', 'Karte', 'karte', null, () => p.onBigMap(true))}
      {p.onPause && toggle('pause', p.paused ? 'Weiter' : 'Pause', p.paused ? 'vor' : 'pause', p.paused, () => p.onPause!(!p.paused))}
    </div>
  );
  // Am Handy bleibt die Leiste ohne Auswahl weg: Schnell-Bau und Karte haben dort eigene Knöpfe.
  const commands = over || (phone && (deck.page === 'leer' || deck.page === 'fremd')) ? null : (
    <CommandDeck spec={deck} mode={deck.page} keysActive={p.keys} onCommand={(_, c) => actions.deck(c.id)} onBlocked={(_, c) => p.onBlocked(c)} />
  );
  const landscape = form === 'phone-landscape';
  const alerts = (
    <div className="hud-stack fbl-alerts">
      <AlertStrip alerts={p.alerts} onDismiss={p.onDismiss} />
      {form === 'phone-portrait' && p.alerts.every((a) => a.gone) && !banner && units.length === 0 && tipCard}
    </div>
  );

  return (
    <>
    {!phone && banner && <div className="fbl-banner-dock">{banner}</div>}
    <StratFrame
      form={form}
      topLeft={
        phone ? (
          <div className="fbl-topline">
            {menu}
            {landscape && resources}
          </div>
        ) : (
          <div className="hud-stack fbl-topleft">
            {menu}
            {resources}
            {area}
            {tipCard}
          </div>
        )
      }
      top={
        phone && !landscape ? (
          <div className="hud-stack fbl-topmid">
            {score}
            {resources}
            {area}
          </div>
        ) : (
          score
        )
      }
      topRight={
        landscape ? (
          <div className="hud-stack fbl-topright">
            {people}
            {units.length === 0 && building.length === 0 && tipCard}
          </div>
        ) : (
          people
        )
      }
      alerts={alerts}
      map={
        phone ? (
          <div className="hud-stack fbl-mapstack">
            {map(stratMapSize(form), 'Karte: antippen zum Hinsehen, lange drücken für einen Befehl')}
            {tools}
          </div>
        ) : (
          map(190, 'Karte: anklicken zum Hinsehen, Rechtsklick für einen Befehl, Alt-Klick für ein Zeichen')
        )
      }
      center={over ? null : center}
      commands={
        landscape && commands ? (
          <div className="hud-stack fbl-right">
            {quick}
            {commands}
          </div>
        ) : (
          commands
        )
      }
      touchLeft={over || (phone && s.targeting) ? null : helpers}
      touchRight={over || (landscape && commands) || (phone && s.targeting) ? null : phone ? quick : tools}
    >
      {p.result ??
        (p.wheel ? (
          <PhraseWheel open pings={PINGS} phrases={TEAM_PHRASES} onPing={(id) => p.onPing(id as PingKind)} onPhrase={p.onPhrase} onClose={() => p.onWheel(false)} />
        ) : p.bigMap ? (
          <div className="fbl-bigmap bub-game-panel" role="dialog" aria-label="Große Karte">
            <div className="fbl-bigmap-head">
              <b>Karte</b>
              <button type="button" className="bub-game-button" aria-label="Karte schließen" onClick={() => p.onBigMap(false)}>
                ✕
              </button>
            </div>
            {map(bigMapSize(), 'Große Karte')}
          </div>
        ) : p.paused ? (
          <div className="fbl-pause bub-game-panel" role="status">
            <b>Pause</b>
            <span>Die Farbe trocknet nicht weg.</span>
            <button type="button" className="bub-game-button bub-game-button-primary" onClick={() => p.onPause?.(false)}>
              Weiterspielen
            </button>
          </div>
        ) : null)}
    </StratFrame>
    </>
  );
}

const bigMapSize = (): number => (typeof window === 'undefined' ? 480 : Math.max(220, Math.min(620, window.innerWidth - 60, window.innerHeight - 160)));
