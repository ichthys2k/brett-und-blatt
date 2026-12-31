import { amBahnstart } from '../../../schlitten/fahrt';
import { BERG as GONDEL_BERG, TAL as GONDEL_TAL } from '../../../schlitten/gondel';
import { imAcker } from '../../../ruebenacker/huegel';
import { bahnAn, imPark } from '../../../golf/park';
import { amTurmplatz, anTafel } from '../../../turm/platz';
import { ortschaftAn } from '../../../ortschaften';
import { imStausee } from '../../../stausee/form';
import { anSeeTafel } from '../../../stausee/platz';
import { horstAn } from '../../../greifen';
import { freierSitz, type Sitzplatz } from '../../../sitzen';
import { auenOrtAn } from '../../../auenOrte';
import { landschaftAn } from '../../../landschaften';
import { bambusWegWelt, urwaldWegWelt, wuestenWegWelt } from '../../../lande';
import { amBoot } from '../../../boot';
import { NEUE_LANDSCHAFT } from '../../../geo/landschaft';
import { amKahn } from '../../../stocherkahn/strecke';
import { anFaehre } from '../../../faehre';
import { gasthofAn } from '../../../gasthof';
import { stempelAn } from '../../../stempel';
import { feldNah, imFeld, nachbarNah } from '../../../feldflur';
import { naechsterOrt } from '../../../orte';
import { stadtteilAt } from '../../../stadtteile';
import { STADT_NEU } from '../../../stadtNeu/an';
import { viertelName } from '../../../stadtNeu/plan';
import { nebenOrtName, nebenwelten, stuben, TUER_REICHWEITE } from '../../../nebenwelt/index';
import { TOR_PLAETZE, TOR_REICHWEITE, torFront } from '../../../nebenwelt/tore';
import { TISCH_NAH, TISCH_NAH_WEG, TISCH_FERN, TISCH_FERN_MAX, TISCHE } from '../constants';
import type { TorWeltId } from '../../../nebenwelt/typen';
import type { TorNah, OrtStelle } from '../types';
import type { Frame, FrameEnv, SceneRefs } from './types';

/** Meldet, was in Reichweite ist: Tore, Orte, Spiele, Tische, Felder, Bänke. */
export function updateNearby(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { remotes, poseRefs, onNear, onDistrict, onMusikOrt, onBank, onAuenOrt, onTor, greif, mitmachen, golf, turm, see, schlitten, feld, orte, onStelle, golfLage, tore, plaetze, baenke, setFern } = env;
  const { stelleRef, turmNah, seeNah, golfNah, mitKennung, feldKennung, nachbarKennung, horstKennung, torKennung, tischNah, tischAt, fernKennung, tablesRef, nearId, districtId, klangOrtId, auenOrtRef, bankId, bankAt, stationNah } = refs;
  const { s, xrSession, flug, fahrt: boot0, rodelt, gondelt, ritt, golfApi, amBall, sitz, dort } = frame;
  const fahrt = boot0 ?? env.mitmachen.stocherkahn.ref.current;
  const teil = dort ? nebenOrtName(dort, s.pos[0], s.pos[2]) : (imPark(s.pos[0], s.pos[2]) ? 'Minigolf-Park' : imAcker(s.pos[0], s.pos[2]) ? 'Königsgarten' : amTurmplatz(s.pos[0], s.pos[2]) ? 'Turmplatz' : imStausee(s.pos[0], s.pos[2], 0) ? 'Stausee Glems' : (STADT_NEU ? viertelName(s.pos[0], s.pos[2]) : null) ?? stadtteilAt(s.pos[0], s.pos[2])?.name ?? ortschaftAn(s.pos[0], s.pos[2])?.name ?? (imFeld(s.pos[0], s.pos[2]) ? 'Feldflur' : undefined) ?? landschaftAn(s.pos[0], s.pos[2])?.name ?? (bambusWegWelt(s.pos[0], s.pos[2]) < 70 ? 'Westschlucht' : urwaldWegWelt(s.pos[0], s.pos[2]) < 70 ? 'Nordschlucht' : wuestenWegWelt(s.pos[0], s.pos[2]) < 70 ? 'Sandschlucht' : 'Vor den Toren'));
  let tor: TorNah | null = null;
  if (flug || fahrt) {
    // Unterwegs ist nichts in Reichweite.
  } else if (dort) {
    if (Math.hypot(dort.ausgang[0] - s.pos[0], dort.ausgang[1] - s.pos[2]) <= TOR_REICHWEITE) {
      if (dort.zurueck) {
        tor = { welt: dort.id, drinnen: true, ziel: dort.zurueck };
      } else if (dort.id !== 'stube') {
        const draussen = tore.tore.find((t) => t.welt === dort.id);
        const [fx, fz] = draussen?.front ?? torFront(TOR_PLAETZE[dort.id][0]!);
        const [tx, tz] = draussen ? [draussen.x, draussen.z] : TOR_PLAETZE[dort.id][0]!;
        tor = { welt: dort.id, drinnen: true, ziel: [fx, fz, Math.atan2(fx - tx, fz - tz)] };
      }
    } else if (dort.spiel && Math.hypot(dort.spiel.x - s.pos[0], dort.spiel.z - s.pos[2]) <= dort.spiel.r) {
      tor = { welt: dort.id, drinnen: true, ziel: dort.ankunft, spiel: dort.spiel };
    }
  } else {
    const t = tore.tore.find((e) => Math.hypot(e.x - s.pos[0], e.z - s.pos[2]) <= TOR_REICHWEITE);
    if (t) tor = { welt: t.welt, drinnen: false, ziel: nebenwelten()[t.welt as TorWeltId].ankunft };
    const tuer = env.tueren.find((e) => Math.hypot(e.x - s.pos[0], e.z - s.pos[2]) <= TUER_REICHWEITE);
    if (tuer) tor = { welt: 'stube', drinnen: false, ziel: stuben()[tuer.stube]!.ankunft };
  }
  const torJetzt = tor ? `${tor.welt}:${tor.drinnen}:${tor.ziel[1]}:${tor.spiel?.id ?? ''}` : '';
  if (torJetzt !== torKennung.current) {
    torKennung.current = torJetzt;
    onTor(tor);
  }
  // Ort für die Ambiente-Musik: die Stadt samt Turmplatz oder die Landschaft, sonst keiner (auch nicht beim Minigolf).
  const klangOrt = dort || imPark(s.pos[0], s.pos[2]) ? null : amTurmplatz(s.pos[0], s.pos[2]) || stadtteilAt(s.pos[0], s.pos[2]) ? 'stadt' : landschaftAn(s.pos[0], s.pos[2])?.id ?? null;
  if (klangOrt !== klangOrtId.current) {
    klangOrtId.current = klangOrt;
    onMusikOrt(klangOrt);
  }
  if (teil !== districtId.current) {
    districtId.current = teil;
    onDistrict(teil);
  }
  const near = flug || fahrt ? null : naechsterOrt(s.pos[0], s.pos[2]);
  if ((near?.id ?? null) !== nearId.current) {
    nearId.current = near?.id ?? null;
    onNear(near);
  }
  // Abschlag in Reichweite, oder der eigene Ball, der noch auf der Bahn liegt.
  let abschlag = flug || fahrt || dort || amBall ? null : bahnAn(s.pos[0], s.pos[2]);
  const liegt = golfApi.runde;
  if (abschlag === null && !flug && !fahrt && !dort && !amBall && liegt.bahn !== null && liegt.schlaege > 0) {
    const o = golfLage.bahnen[liegt.bahn - 1]!;
    if (Math.hypot(o[0] + liegt.ball[0] / 1024 - s.pos[0], o[2] + liegt.ball[2] / 1024 - s.pos[2]) < 2.3) abschlag = liegt.bahn;
  }
  const bei = (o: readonly [number, number]): boolean => Math.hypot(s.pos[0] - o[0], s.pos[2] - o[1]) < 14;
  const station = flug || fahrt || dort || rodelt || gondelt ? null : bei(GONDEL_TAL) ? 'tal' : bei(GONDEL_BERG) || amBahnstart(schlitten.bahn, s.pos[0], s.pos[2]) ? 'berg' : null;
  if (station !== stationNah.current) {
    stationNah.current = station;
    schlitten.setStation(station);
  }
  const amSee = !flug && !fahrt && !dort && !see.lageRef.current.aktiv && anSeeTafel(s.pos[0], s.pos[2]);
  if (amSee !== seeNah.current) {
    seeNah.current = amSee;
    see.onNah(amSee);
  }
  const tafel = !flug && !fahrt && !dort && !turm.lageRef.current.aktiv && anTafel(s.pos[0], s.pos[2]);
  if (tafel !== turmNah.current) {
    turmNah.current = tafel;
    turm.onNah(tafel);
  }
  if (abschlag !== golfNah.current) {
    golfNah.current = abschlag;
    golf.onNah(abschlag);
  }
  const amOrt = flug || fahrt ? null : auenOrtAn(plaetze.orte, s.pos[0], s.pos[2]);
  if (amOrt !== auenOrtRef.current) {
    auenOrtRef.current = amOrt;
    onAuenOrt(amOrt);
  }
  if (tablesRef.current && performance.now() - tischAt.current > 400) {
    tischAt.current = performance.now();
    const nach = TISCHE.map((o) => ({ id: o.id, d: Math.hypot(o.x - s.pos[0], o.z - s.pos[2]) })).sort((a, b) => a.d - b.d);
    const bisher = nach.find((t) => t.id === tischNah.current);
    const erster = nach[0];
    const nahId = xrSession !== null ? null : bisher && bisher.d < TISCH_NAH_WEG && !(erster && erster.d < bisher.d - 1.5) ? bisher.id : erster && erster.d < TISCH_NAH ? erster.id : null;
    if (nahId !== tischNah.current) {
      tischNah.current = nahId;
      tablesRef.current.onNear(nahId);
    }
    const weit: Record<string, number> = {};
    if (xrSession === null) {
      for (const t of nach.filter((e) => e.d < TISCH_FERN && (tablesRef.current?.counts[e.id] ?? 0) > 0).slice(0, TISCH_FERN_MAX)) weit[t.id] = tablesRef.current.counts[t.id]!;
    }
    const kennung = JSON.stringify(weit);
    if (kennung !== fernKennung.current) {
      fernKennung.current = kennung;
      setFern(weit);
    }
  }
  const frei = !flug && !fahrt && !dort;
  const amFeld = frei && feld.eigene ? feldNah(feld.eigene, feld.beete.length, s.pos[0], s.pos[2]) : null;
  const feldJetzt = amFeld ? (amFeld.art === 'beet' ? `beet-${amFeld.index}` : 'schild') : '';
  if (feldJetzt !== feldKennung.current) {
    feldKennung.current = feldJetzt;
    feld.onNah(amFeld);
  }
  const beimNachbarn = frei ? nachbarNah(feld.nachbarn, s.pos[0], s.pos[2]) : null;
  if (beimNachbarn !== nachbarKennung.current) {
    nachbarKennung.current = beimNachbarn;
    feld.onNachbar(beimNachbarn);
  }
  const stelle = frei ? stempelAn(mitmachen.stellen, s.pos[0], s.pos[2]) : null;
  const gast = frei ? gasthofAn(mitmachen.gasthof, s.pos[0], s.pos[2]) : null;
  const boot = !frei ? null : amBoot(mitmachen.runde, s.pos[0], s.pos[2]) ? mitmachen.runde : anFaehre(mitmachen.faehren, s.pos[0], s.pos[2]);
  mitmachen.stocherkahn.nah(frei && NEUE_LANDSCHAFT && amKahn(s.pos[0], s.pos[2]));
  const mit = `${stelle?.id ?? ''}|${gast ?? ''}|${boot ? `${boot.steg[0]},${boot.steg[2]}` : ''}`;
  if (mit !== mitKennung.current) {
    mitKennung.current = mit;
    mitmachen.onStempel(stelle);
    mitmachen.onGast(gast);
    mitmachen.onAmBoot(boot);
  }
  let stelleDort: OrtStelle | null = null;
  if (frei) {
    for (const ort of orte) {
      const station = ort.stationAn(s.pos[0], s.pos[2]);
      if (station) stelleDort = { ort: ort.id, station };
    }
  }
  const stelleKennung = stelleDort ? `${stelleDort.ort}-${stelleDort.station}` : '';
  if (stelleKennung !== stelleRef.current) {
    stelleRef.current = stelleKennung;
    onStelle(stelleDort);
  }
  const horst = flug || fahrt || ritt || dort ? null : horstAn(greif.horste, s.pos[0], s.pos[2]);
  if ((horst?.id ?? '') !== horstKennung.current) {
    horstKennung.current = horst?.id ?? '';
    greif.onHorst(horst);
  }
  if (performance.now() - bankAt.current > 200) {
    bankAt.current = performance.now();
    let platz: Sitzplatz | null = null;
    if (!near && !sitz && !flug && !fahrt && !ritt) {
      const besetzt: [number, number][] = [];
      for (const r of remotes) {
        const p = poseRefs.current.get(r.id)?.current.pos;
        if (p) besetzt.push([p[0], p[2]]);
      }
      platz = freierSitz(baenke, s.pos[0], s.pos[2], besetzt);
    }
    const kennung = platz ? `${platz.x.toFixed(2)}:${platz.z.toFixed(2)}:${platz.yaw.toFixed(2)}` : '';
    if (kennung !== bankId.current) {
      bankId.current = kennung;
      onBank(platz);
    }
  }
}
