/**
 * `#/welt/mutschelbach?stadtwelt=<offen oder Klassencode>`: Alle in der Stadt graben und bauen am selben Stand (#2577, Schalter
 * `stadtwelt`). In der Klassenstadt darf jeder alles, öffentlich nur Eigenes ändern. Regeln in docs/spiele/stadtwelt.md.
 */
import { citySite } from '@brett-und-blatt/fabrik-gelaende/cityDevice';
import type { CitySite } from '@brett-und-blatt/fabrik-gelaende/shared/city';
import { CITY_RULES } from '@brett-und-blatt/fabrik-gelaende/stadt';
import { parseClassCode } from '@brett-und-blatt/online';
import { KnsButton, KnsEmpty, askAlert, askConfirm } from '@brett-und-blatt/ui';
import { plotCentre, plotOf } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cityLive, cityRequest, type City } from '../../lib/cityWork';
import { featureOn, loadFeatures } from '../../lib/features';
import type { LiveState } from '../../lib/groupLive';
import { enterKlassenstadt } from '../../lib/klassenstadt';
import { forgetCity } from '../../lib/minePurge';
import { navigate, paths } from '../../lib/router';
import { storage } from '../../lib/storage';
import { cityKey, dropCityKey } from '../../lib/worksiteStore';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { RailMats } from '../bahn/RailMats';
import { useRail, useRailStore } from '../bahn/useRail';
import { ConsoleLoading, ConsoleStatePage } from '../ConsoleState';
import { FACTORY_SPOT, useFactoryShell } from '../fabrikGelaende/useFactoryShell';
import { useCityRoom } from '../graben/useCityRoom';
import { DigView } from '../graben/DigWorld';
import { useDigTools } from '../graben/useDigging';
import { useGroupFactory } from '../gruppen/useGroupFactory';
import { useLiveSite } from '../gruppen/useLiveSite';

const NOTE_CLASS = 'Die Fabrik eurer Klasse: Alle bauen mit. Häuser kosten Material aus dem Baulager und deinem Beutel.';
const NOTE_OPEN = 'Die Fabrik der Stadt: Alle bauen mit. Ändern und abreißen kannst du, was du selbst gebaut hast.';
const NOTE_LOST = 'Keine Verbindung zur Stadt. Was du tust, kommt an, sobald sie wieder da ist.';
/** Danach geht es ohne die Figuren der anderen los; gemeinsam bauen kann man trotzdem. */
const WAIT_MS = 8_000;

type End = { title: string; text: string; reload?: true };
const ENDS: Partial<Record<LiveState, End>> = {
  version: { title: 'Bitte neu laden', text: 'Es gibt eine neue Fassung. Lade die Seite einmal neu.', reload: true },
  denied: { title: 'Hier kannst du nicht mitbauen', text: 'In einer Klassenstadt bauen nur Mitglieder der Klasse.' },
  broken: { title: 'Der Stand lässt sich nicht lesen', text: 'Er bleibt unverändert liegen. Lade die Seite neu oder versuche es später noch einmal.', reload: true },
};
const CLOSED: End = { title: 'Hier wird noch nicht gemeinsam gebaut', text: 'Die gemeinsame Stadt ist noch nicht freigeschaltet, oder der Spieleserver ist gerade nicht zu erreichen.' };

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
export function CityWorld({ name, rail = false, plot }: { name: string; rail?: boolean; plot?: string | undefined }) {
  const klasse = name === 'offen' ? null : parseClassCode(name);
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    let gone = false;
    void loadFeatures().then(() => !gone && setOpen(featureOn('stadtwelt', klasse)));
    return () => {
      gone = true;
    };
  }, [klasse]);
  if (name !== 'offen' && !klasse) return <EndPage {...ENDS.denied!} />;
  if (open === null) return LOADING;
  return open ? <CityPlay klasse={klasse} rail={rail} plot={plot} /> : <EndPage {...CLOSED} />;
}

/** Raum der Klassenstadt; `wait`: Der Server wird noch gefragt. `null`: ohne die anderen. */
function useClassRoom(klasse: string | null): string | 'wait' | null {
  const [room, setRoom] = useState<string | 'wait' | null>(klasse ? 'wait' : null);
  useEffect(() => {
    if (!klasse) return undefined;
    // Wer zuerst antwortet, gilt: Ein Raum, der erst später käme, setzte die Welt noch einmal neu auf.
    const settle = (next: string | null) => setRoom((now) => (now === 'wait' ? next : now));
    const timer = window.setTimeout(() => settle(null), WAIT_MS);
    enterKlassenstadt(klasse).then(settle, () => settle(null));
    return () => window.clearTimeout(timer);
  }, [klasse]);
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

function CityPlay({ klasse, rail, plot }: { klasse: string | null; rail: boolean; plot: string | undefined }) {
  const [you, setYou] = useState('');
  const { site, state, banned } = useLiveSite<CitySite>(klasse ?? 'offen', (hooks) => {
    const city: City = klasse ? { klasse } : 'offen';
    const key = klasse ? storage.deviceToken() : cityKey();
    const name = storage.loadProfile()?.name;
    return key
      ? cityLive<CitySite>({
          city, key, version: CITY_RULES, world: DIG_VERSIONS, ...(name && !klasse ? { name } : {}), ...hooks,
          build: (worksite, me, base, send) => {
            setYou(me);
            return citySite(worksite, me, base, send, !klasse);
          },
        })
      : null;
  });
  const until = banned > Date.now() ? new Date(banned).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  const warning = state === 'lost' ? NOTE_LOST : until ? `Die Leitung hat das Bauen für dich bis ${until} Uhr angehalten. Zuschauen geht.` : undefined;
  const loaded = useGroupFactory(site);
  const scope = `stadt:${klasse ?? 'offen'}:${you}`;
  const tracks = useRailStore(loaded, scope, true);
  const guide = rail && loaded ? (at: boolean) => <RailMats runner={loaded.runner} rails={tracks.rails} building={at} /> : undefined;
  const { solids, inhalt, building, overlay, near, context, cleared, travel, reise, tasten } = useFactoryShell(loaded, klasse ? NOTE_CLASS : NOTE_OPEN, scope, warning, true, guide);
  const railway = useRail(rail ? loaded : null, tracks.store, near && !building);
  const frei = useMemo(() => [...cleared, ...railway.cleared], [cleared, railway.cleared]);
  const szene = useCallback((digging: boolean) => <>{inhalt(digging)}{railway.layer}</>, [inhalt, railway.layer]);
  const classRoom = useClassRoom(klasse);
  const cityRoom = useCityRoom(!klasse);
  const room = klasse ? classRoom : cityRoom === 'wait' ? cityRoom : (cityRoom?.code ?? null);
  const work = site?.work ?? null;
  const digging = useDigTools(work);
  // Nebeneinander statt ineinander.
  const [start, spot] = useMemo(() => {
    const place = Number.parseInt(you || '0', 16) % 24;
    const beside = <T extends { x: number; z: number }>(at: T): T => ({ ...at, x: at.x + ((place % 6) - 2.5) * 1.6, z: at.z + Math.floor(place / 6) * 1.6 });
    const [x, z] = plot ? plotCentre(plot) : [DEPOSITS.start.x, DEPOSITS.start.z];
    return [beside({ ...DEPOSITS.start, x, z }), beside(FACTORY_SPOT)];
  }, [you, plot]);
  const other = useMemo(() => (klasse ? undefined : { label: 'Beutel und Namen löschen', hint: 'Nur deine Angaben in der öffentlichen Stadt; Gebautes bleibt', onSelect: () => void leaveCity() }), [klasse]);
  const end = ENDS[state];
  if (end) return <EndPage {...end} />;
  if (!work || room === 'wait') return LOADING;
  const guest = { inhalt: szene, solids, frei, travel, reise, field: loaded?.runner.works.field ?? null, covered: building || railway.planning, spot, near, context, tasten };
  return (
    <>
      <DigView digging={digging} start={start} code={room ?? undefined} warning={warning} other={other} onReport={klasse ? undefined : report} guest={guest} />
      {railway.planning ? null : overlay}
      {railway.overlay}
    </>
  );
}
