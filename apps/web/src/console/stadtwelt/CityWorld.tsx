/**
 * `#/welt/mutschelbach?stadtwelt=<offen, Klassencode oder freunde-Kennung>`: Alle in der Stadt graben und bauen am selben Stand (#2577, Schalter
 * `stadtwelt`, private Welten `freundeswelt`). In der Klassenstadt und unter Freunden darf jeder alles, öffentlich nur Eigenes ändern. Regeln in docs/spiele/stadtwelt.md.
 */
import { CrewFigures } from './CrewFigures';
import { citySite } from '@brett-und-blatt/fabrik-gelaende/cityDevice';
import type { CitySite } from '@brett-und-blatt/fabrik-gelaende/shared/city';
import { CITY_RULES } from '@brett-und-blatt/fabrik-gelaende/stadt';
import { STADT_NEU } from '@brett-und-blatt/world-mutschelbach/stadt-neu';
import { parseClassCode } from '@brett-und-blatt/online';
import { KnsButton, KnsEmpty, askAlert, askConfirm } from '@brett-und-blatt/ui';
import { plotCentre, plotOf } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cityLive, cityRequest, type City } from '../../lib/cityWork';
import { featureOn, loadFeatures, useFeature } from '../../lib/features';
import { friendWorldKey } from '../../lib/friendWorlds';
import type { LiveState } from '../../lib/groupLive';
import { enterKlassenstadt } from '../../lib/klassenstadt';
import { forgetCity } from '../../lib/minePurge';
import { passBook } from '../../lib/passes';
import { navigate, paths } from '../../lib/router';
import { storage } from '../../lib/storage';
import { cityKey, dropCityKey } from '../../lib/worksiteStore';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { RailMats } from '../bahn/RailMats';
import { cityLine } from '../bahn/CityPlans';
import { useRail, useRailStore } from '../bahn/useRail';
import { ConsoleLoading, ConsoleStatePage } from '../ConsoleState';
import { useFactoryShell } from '../fabrikGelaende/useFactoryShell';
import { FACTORY_SPOT } from '../fabrikGelaende/cleared';
import { useCityRoom } from '../graben/useCityRoom';
import { DigView } from '../graben/DigWorld';
import { useDigTools } from '../graben/useDigging';
import { meetingRoom } from '../freundeswelt/meeting';
import { useGroupFactory } from '../gruppen/useGroupFactory';
import { useLiveSite } from '../gruppen/useLiveSite';

const NOTE_CLASS = 'Die Fabrik eurer Klasse: Alle bauen mit. Häuser kosten Material aus dem Baulager und deinem Beutel.';
const NOTE_OPEN = 'Die Fabrik der Stadt: Alle bauen mit. Ändern und abreißen kannst du, was du selbst gebaut hast.';
const NOTE_FRIENDS = 'Eure Fabrik: Alle bauen mit. Häuser kosten Material aus dem Baulager und deinem Beutel.';
const NOTE_LOST = 'Keine Verbindung zur Stadt. Was du tust, kommt an, sobald sie wieder da ist.';
/** Danach geht es ohne die Figuren der anderen los; gemeinsam bauen kann man trotzdem. */
const WAIT_MS = 8_000;

type End = { title: string; text: string; reload?: true };
const ENDS: Partial<Record<LiveState, End>> = {
  version: STADT_NEU
    ? { title: 'Bitte neu laden', text: 'Es gibt eine neue Fassung. Lade die Seite einmal neu.', reload: true }
    : { title: 'Nicht in der alten Stadt', text: 'Gemeinsam gebaut wird nur in der neuen Stadt. Nimm „stadt=alt“ aus der Adresse und lade die Seite neu.' },
  denied: { title: 'Hier kannst du nicht mitbauen', text: 'In einer Klassenstadt bauen nur Mitglieder der Klasse.' },
  broken: { title: 'Der Stand lässt sich nicht lesen', text: 'Er bleibt unverändert liegen. Lade die Seite neu oder versuche es später noch einmal.', reload: true },
};
const NOT_FRIEND: End = { title: 'Du bist nicht in dieser Welt', text: 'Hinein kommst du mit einem Einladungslink. Frag die Person, die die Welt leitet.' };
const CLOSED: End = { title: 'Hier wird noch nicht gemeinsam gebaut', text: 'Das gemeinsame Bauen ist noch nicht freigeschaltet, oder der Spieleserver ist gerade nicht zu erreichen.' };

function EndPage({ title, text, reload }: End) {
  return (
    <ConsoleStatePage>
      <KnsEmpty
        icon="🏗️" title={title} text={text}
        action={
          <div className="kns-state-actions">
            {reload && <KnsButton variant="primary" data-bub-autofocus="" onClick={() => window.location.reload()}>Neu laden</KnsButton>}
            <KnsButton onClick={() => navigate(paths.world(LOBBY_WORLD_ID))}>In die Stadt</KnsButton>
          </div>
        }
      />
    </ConsoleStatePage>
  );
}

const LOADING = (
  <ConsoleStatePage>
    <ConsoleLoading title="Die Stadt wird geladen …" />
  </ConsoleStatePage>
);

/** `rail`: eigene Bahn (`bahn=1`). `plot`: Feld, auf dem man ankommt (`feld=…`), etwa von einer Meldung aus. */
export function CityWorld({ name, rail = false, plot, planning = false }: { name: string; rail?: boolean; plot?: string | undefined; planning?: boolean | undefined }) {
  const city = useMemo(() => cityNamed(name), [name]);
  const klasse = city && city !== 'offen' && 'klasse' in city ? city.klasse : null;
  const friends = name.startsWith('freunde-');
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    let gone = false;
    void loadFeatures().then(() => !gone && setOpen(friends ? featureOn('freundeswelt') : featureOn('stadtwelt', klasse)));
    return () => {
      gone = true;
    };
  }, [klasse, friends]);
  if (!city) return <EndPage {...(friends ? NOT_FRIEND : ENDS.denied!)} />;
  if (open === null) return LOADING;
  return open ? <CityPlay city={city} name={name} rail={rail} plot={plot} planning={planning} /> : <EndPage {...CLOSED} />;
}

/** `null`: So heißt keine Stadt. */
function cityNamed(name: string): City | null {
  if (name === 'offen') return name;
  const freunde = /^freunde-([0-9a-f]{32})$/.exec(name)?.[1];
  if (freunde) return { freunde };
  const klasse = parseClassCode(name);
  return klasse ? { klasse } : null;
}

/** Geschlossener Raum der Klasse oder der Freunde; `wait`: Der Server wird noch gefragt. `null`: ohne die anderen. */
function useClosedRoom(city: City): string | 'wait' | null {
  const [room, setRoom] = useState<string | 'wait' | null>(city === 'offen' ? null : 'wait');
  useEffect(() => {
    if (city === 'offen') return undefined;
    // Wer zuerst antwortet, gilt: Ein Raum, der erst später käme, setzte die Welt noch einmal neu auf.
    const settle = (next: string | null) => setRoom((now) => (now === 'wait' ? next : now));
    const timer = window.setTimeout(() => settle(null), WAIT_MS);
    ('klasse' in city ? enterKlassenstadt(city.klasse) : meetingRoom(city.freunde)).then(settle, () => settle(null));
    return () => window.clearTimeout(timer);
  }, [city]);
  return room;
}

async function leaveCity(): Promise<void> {
  const ok = await askConfirm({
    title: 'Beutel und Namen hier löschen?',
    text: 'Dein Beutel, dein Werkzeug und dein Name in der öffentlichen Stadt werden gelöscht. Was du gebaut hast, bleibt stehen; du kannst es dann nicht mehr ändern.',
    action: 'Löschen', danger: true,
  });
  if (!ok) return;
  const key = cityKey();
  dropCityKey();
  if (key) void forgetCity(key);
  navigate(paths.world(LOBBY_WORLD_ID));
}

/** Gemeldet wird nur der Ort; wer meldet, legt der Server nicht ab. */
async function reportHere(x: number, z: number): Promise<void> {
  const key = cityKey();
  const ok = await askConfirm({
    title: 'Bauwerk hier melden?',
    text: 'Hat hier jemand etwas Gemeines gebaut oder gegraben? Dann sieht der Betreiber nach und kann es entfernen. Gemeldet wird nur die Stelle, an der du stehst, nicht dein Name.',
    action: 'Melden',
  });
  if (!ok || !key) return;
  const answer = await cityRequest('offen', key, 'report', { plot: plotOf(x * 100, z * 100) });
  await askAlert(answer?.ok
    ? { title: 'Danke für den Hinweis', text: 'Die Stelle ist gemeldet. Bis jemand nachgesehen hat, bleibt das Bauwerk stehen.' }
    : { title: 'Das hat nicht geklappt', text: 'Der Spieleserver ist gerade nicht zu erreichen. Versuche es gleich noch einmal.' });
}
const report = (x: number, z: number) => void reportHere(x, z);

function CityPlay({ city, name: cityName, rail, plot, planning }: { city: City; name: string; rail: boolean; plot: string | undefined; planning: boolean }) {
  const open = city === 'offen';
  const friends = !open && 'freunde' in city;
  const [you, setYou] = useState('');
  const { site, state, banned } = useLiveSite<CitySite>(cityName, (hooks) => {
    const key = open ? cityKey() : 'klasse' in city ? storage.deviceToken() : friendWorldKey(city.freunde);
    const name = storage.loadProfile()?.name;
    return key
      ? cityLive<CitySite>({
          city, key, version: CITY_RULES, world: DIG_VERSIONS, ...(name && open ? { name } : {}), ...hooks,
          build: (worksite, me, base, send) => {
            // Nach einem Neuladen des Stands kann die Nummer eine andere sein; der Platz am Start bleibt.
            setYou((known) => known || me);
            return citySite(worksite, me, base, send, open);
          },
        })
      : null;
  });
  const until = banned > Date.now() ? new Date(banned).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  const warning = state === 'lost' ? NOTE_LOST : until ? `Die Leitung hat das Bauen für dich bis ${until} Uhr angehalten. Zuschauen geht.` : undefined;
  const loaded = useGroupFactory(site);
  // Die Nummer aus der Stadt gilt nur für diesen Besuch.
  const scope = useMemo(() => `stadt:${cityName}:${passBook.activeId() ?? ''}`, [cityName]);
  const tracks = useRailStore(loaded, scope, true);
  // Wie am Server nur global.
  const plansOn = useFeature('stadt-gleisplan');
  const guide = rail && loaded ? (at: boolean) => <RailMats runner={loaded.runner} rails={tracks.rails} building={at} earth={plansOn ? () => cityLine(loaded.runner) : undefined} /> : undefined;
  const { solids, inhalt, feet, baut, building, overlay, near, context, benutzen, werkzeuge, cleared, travel, reise, tasten } = useFactoryShell(loaded, open ? NOTE_OPEN : friends ? NOTE_FRIENDS : NOTE_CLASS, scope, warning, true, guide, tracks.planning);
  const railway = useRail(rail ? loaded : null, tracks.store, near && !building && !baut, feet, null, null, plansOn ? (loaded?.runner ?? null) : null);
  const frei = useMemo(() => [...cleared, ...railway.cleared], [cleared, railway.cleared]);
  const crew = site?.work ?? null;
  const szene = useCallback((digging: boolean) => <>{inhalt(digging)}{railway.layer}{crew ? <CrewFigures work={crew} /> : null}</>, [inhalt, railway.layer, crew]);
  const closedRoom = useClosedRoom(city);
  const cityRoom = useCityRoom(open);
  const room = !open ? closedRoom : cityRoom === 'wait' ? cityRoom : (cityRoom?.code ?? null);
  const work = site?.work ?? null;
  const digging = useDigTools(work);
  // Nebeneinander statt ineinander.
  const [start, spot] = useMemo(() => {
    const place = Number.parseInt(you || '0', 16) % 24;
    const beside = <T extends { x: number; z: number }>(at: T): T => ({ ...at, x: at.x + ((place % 6) - 2.5) * 1.6, z: at.z + Math.floor(place / 6) * 1.6 });
    const [x, z] = plot ? plotCentre(plot) : [DEPOSITS.start.x, DEPOSITS.start.z];
    return [beside({ ...DEPOSITS.start, x, z }), beside(FACTORY_SPOT)];
  }, [you, plot]);
  const other = useMemo(() => {
    if (open) return { label: 'Beutel und Namen löschen', hint: 'Nur deine Angaben in der öffentlichen Stadt; Gebautes bleibt', onSelect: () => void leaveCity() };
    return friends ? { label: 'Freunde und Einladung', hint: 'Wer mitbaut, Link holen, Welt verlassen', onSelect: () => navigate(paths.friendWorlds) } : undefined;
  }, [open, friends]);
  const end = friends && state === 'denied' ? NOT_FRIEND : ENDS[state];
  if (end) return <EndPage {...end} />;
  if (!work || room === 'wait') return LOADING;
  const guest = { inhalt: szene, solids, frei, travel, reise, field: loaded?.runner.works.field ?? null, covered: building || railway.covered, spot, near, context, benutzen, werkzeuge, tasten, baut: baut || railway.baut };
  return (
    <>
      <DigView digging={digging} start={start} code={room ?? undefined} warning={warning} other={other} onReport={open ? report : undefined} guest={guest} planning={!friends && (planning || !open)} />
      {railway.planning ? null : overlay(railway.offer)}
      {railway.overlay}
    </>
  );
}
