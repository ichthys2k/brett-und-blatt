import { clipForMotion, prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { NEBEN_AB_X } from '../../../spec';
import { RAND_SATZ, randBei } from '../../../geo/grenze';
import { clampElevation } from '@brett-und-blatt/welt3d/light';
import { haltung } from '../../../schlitten/fahrt';
import { BERG as GONDEL_BERG, TAL as GONDEL_TAL } from '../../../schlitten/gondel';
import { schlittenOrt } from '../../useSchlitten';
import { BLOCK_H, SOCKEL_H, TURM_ORT, sockelVon } from '../../../turm/platz';
import { GRUND_Y } from '../../../stausee/form';
import { SEE_SOCKEL, STOCK_H } from '../../../stausee/platz';
import { OBEN, mitteOben } from '../../Turm';
import { flugLage, flugSchritt, flugTempo, type Flug } from '../../../greifen';
import { schritt as dracheSchritt } from '../../../drache/flug';
import { fliege } from '../../../folgen';
import { ABFLUG_AB, ABFLUG_DAUER, abflugLage, ankunftLage, ankunftSchritt, aufsitzKurs, fertig as angekommen, figurGang, type Ankunft } from '../../../drache/ankunft';
import { ABSPRUNG_DAUER } from '../../useDrache';
import { ruettle } from '@brett-und-blatt/welt3d/effekte/light';
import { begrenze } from '../../../ferne';
import { BOOT_SITZ_Y, bootsLage, bootsSchritt, type Fahrt } from '../../../boot';
import { standHoehe } from '../../../bruecke';
import { moveKahn } from './kahn';
import { schrittKlangAt } from '../../../untergrund';
import { HALT_SATZ } from '../../usePferd';
import { SPAWN } from '../../../spec';
import { freierPlatz } from '../../../welt';
import { FLUG_VR_TEMPO, flugDrehen, flugVignette } from '../../../greifVr';
import { SPRUNG_MELDEN_MS, ABSTURZ_Y, SCHRITT_STRECKE } from '../constants';
import type { Frame, FrameEnv, SceneRefs } from './types';

/** Greifenflug: Die Bahn gibt Lage und Richtung vor. */
function moveFlight(env: FrameEnv, refs: SceneRefs, frame: Frame, flug: Flug): void {
  const { welt, vr, greif } = env;
  const { flieger, sitze, flugKurs, flugDreh, blickZeit, pose, physikRef, teleportRef, teleportBis } = refs;
  const { dt, s, smp, xrSession, gang } = frame;
  // Der Greif trägt: die Bahn gibt Lage und Richtung vor, die Physik ruht.
  frame.gelandet = flugSchritt(flug, xrSession !== null ? dt * FLUG_VR_TEMPO : dt);
  const lage = flugLage(flug);
  s.pos = [lage.pos[0], lage.pos[1], lage.pos[2]];
  [frame.vx, frame.vy, frame.vz] = lage.vel;
  frame.grounded = false;
  frame.clip = 'sitzen';
  pose.current.motion = undefined;
  pose.current.yaw = lage.yaw;
  flieger.current.set('ich', { x: s.pos[0], y: s.pos[1], z: s.pos[2], yaw: lage.yaw, neigung: Math.atan2(frame.vy, Math.hypot(frame.vx, frame.vz) || 1) * 0.6, fliegt: true });
  if (xrSession !== null) {
    // In der Brille: beim ersten Bild nach vorn ausrichten, danach ruhig mitdrehen; Umsehen bleibt dem Kopf.
    if (flugKurs.current === null) {
      s.yaw = lage.yaw + Math.PI - (gang.viewYaw - gang.rigYaw);
      flugKurs.current = lage.yaw;
    }
    const kurs = flugDrehen(flugKurs.current, lage.yaw, dt);
    s.yaw += kurs - flugKurs.current;
    flugDreh.current += kurs - flugKurs.current;
    const rate = (kurs - flugKurs.current) / Math.max(dt, 1e-3);
    flugKurs.current = kurs;
    if (vr.vignette && !prefersReducedMotion()) vr.comfort.current = Math.max(vr.comfort.current ?? 0, flugVignette(flugTempo(flug.s, flug.ende), rate));
  } else if (Math.abs(smp.input.lookDelta[0]) + Math.abs(smp.input.lookDelta[1]) > 1e-4) blickZeit.current = performance.now();
  else if (performance.now() - blickZeit.current > 2500) {
    const hinten = lage.yaw + Math.PI;
    s.yaw += Math.atan2(Math.sin(hinten - s.yaw), Math.cos(hinten - s.yaw)) * (1 - Math.exp(-dt * 2.5));
  }
  if (frame.gelandet) {
    greif.flugRef.current = null;
    flieger.current.delete('ich');
    sitze.current.delete('ich');
    // Neben dem Greif absteigen.
    const [ax, az] = freierPlatz(welt, s.pos[0] + Math.cos(lage.yaw) * 2.2, s.pos[2] - Math.sin(lage.yaw) * 2.2);
    const y = standHoehe(welt.relief, ax, az);
    s.pos = [ax, y, az];
    teleportRef.current = [ax, y + 0.05, az];
    // Der Stand der ruhenden Physik ist der vom Abflug.
    physikRef.current = null;
    teleportBis.current = performance.now() + 250;
    frame.clip = 'stehen';
    frame.grounded = true;
    frame.vx = frame.vy = frame.vz = 0;
    greif.onEnde(flug.ziel);
  }
}

/** Bootsrunde auf der Echaz. */
function moveBoat(env: FrameEnv, refs: SceneRefs, frame: Frame, fahrt: Fahrt): void {
  const { mitmachen } = env;
  const { boote, blickZeit, pose, physikRef, teleportRef, teleportBis, meldeSprungBis } = refs;
  const { dt, s, smp } = frame;
  // Die Rundfahrt: das Boot gibt Lage und Richtung vor, die Physik ruht.
  const fertig = bootsSchritt(fahrt, dt);
  const lage = bootsLage(fahrt);
  s.pos = [lage.x, BOOT_SITZ_Y, lage.z];
  [frame.vx, frame.vy, frame.vz] = [lage.vx, 0, lage.vz];
  frame.clip = 'sitzen';
  pose.current.motion = undefined;
  pose.current.yaw = lage.yaw;
  boote.current.set('ich', { x: lage.x, z: lage.z, yaw: lage.yaw });
  if (Math.abs(smp.input.lookDelta[0]) + Math.abs(smp.input.lookDelta[1]) > 1e-4) blickZeit.current = performance.now();
  else if (performance.now() - blickZeit.current > 2500) {
    const hinten = lage.yaw + Math.PI;
    s.yaw += Math.atan2(Math.sin(hinten - s.yaw), Math.cos(hinten - s.yaw)) * (1 - Math.exp(-dt * 1.2));
  }
  if (fertig) {
    const [ax, ay, az] = fahrt.runde.ziel ?? fahrt.runde.steg;
    mitmachen.fahrtRef.current = null;
    boote.current.delete('ich');
    s.pos = [ax, ay, az];
    teleportRef.current = [ax, ay + 0.05, az];
    physikRef.current = null;
    teleportBis.current = performance.now() + 250;
    meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
    frame.clip = 'stehen';
    frame.vx = frame.vz = 0;
    mitmachen.onFahrtEnde(true, !!fahrt.runde.ziel);
  }
}

/** Fahrt auf der Schlittenbahn. */
function moveSled(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { overlayRef, manager, schlitten, drache } = env;
  const { sitze, pose, physikRef, teleportBis, meldeSprungBis, sprungGehalten, warSchlitten } = refs;
  const { dt, s, smp, ritt } = frame;
  // Schlittenbahn: Die Fahrt rechnet für sich, die Figur sitzt auf dem Schlitten.
  manager.stopAutoRun();
  // Schlitten oder Drache, nie beides.
  if (ritt) drache.ende();
  schlitten.bild(dt, {
    seite: overlayRef.current ? 0 : smp.input.move[0],
    ducken: smp.input.crouchHeld === true || smp.input.move[1] > 0.5,
    bremsen: smp.input.move[1] < -0.5,
    sprung: smp.input.jumpHeld && !sprungGehalten.current,
  });
  sprungGehalten.current = smp.input.jumpHeld;
  const f = schlitten.lageRef.current.zeig[0] ?? schlitten.lageRef.current.f;
  const o = schlittenOrt(schlitten.bahn, f.s, f.d, f.y);
  s.pos = o.pos;
  pose.current.motion = undefined;
  // Die Figur neigt und dreht sich mit dem Schlitten; die Kamera bleibt an der Bahn.
  const h = haltung(schlitten.bahn, f, schlitten.lageRef.current.lenkung.seite);
  sitze.current.set('ich', { pos: o.pos, tier: [o.pos[0] + o.vor[0] * 0.55, o.pos[1] + 0.3, o.pos[2] + o.vor[1] * 0.55], yaw: h.yaw, neigung: h.nick, rolle: h.rolle });
  pose.current.yaw = h.yaw;
  s.yaw = Math.atan2(o.vor[0], o.vor[1]) - Math.PI;
  frame.clip = 'sitzen';
  frame.grounded = !f.luft;
  physikRef.current = null;
  teleportBis.current = performance.now() + 250;
  meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
  warSchlitten.current = true;
}

/** Fahrt mit der Seilbahn. */
function moveGondola(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { welt, manager, schlitten } = env;
  const { sitze, pose, physikRef, teleportRef, teleportBis, meldeSprungBis } = refs;
  const { dt, s } = frame;
  // Seilbahn: Die Figur sitzt auf der Bank, der Begleiter daneben; die Physik ruht.
  manager.stopAutoRun();
  const einstieg = schlitten.lageRef.current.gondel === 0;
  const g = schlitten.gondelBild(dt);
  // Beim Einsteigen schaut die Kamera schräg bergauf (nicht am Seil entlang); danach darf man sich frei umsehen.
  if (einstieg) s.yaw = g.dreh - Math.PI + 0.5;
  s.pos = g.oben ? [GONDEL_BERG[0] - 6, welt.relief.y(GONDEL_BERG[0] - 6, GONDEL_BERG[1] - 6), GONDEL_BERG[1] - 6] : g.pos;
  sitze.current.set('ich', { pos: g.pos, tier: g.tier, yaw: g.dreh, neigung: 0, rolle: 0 });
  pose.current.motion = undefined;
  pose.current.yaw = g.dreh;
  frame.clip = g.oben ? 'stehen' : 'sitzen';
  physikRef.current = null;
  if (g.oben) teleportRef.current = [s.pos[0], s.pos[1] + 0.05, s.pos[2]];
  teleportBis.current = performance.now() + 250;
  meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
}

/** Nach der Schlittenfahrt. */
function leaveSled(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { welt } = env;
  const { physikRef, teleportRef, teleportBis, meldeSprungBis, warSchlitten } = refs;
  const { s } = frame;
  // Fahrt beendet: neben die Gondel im Tal.
  warSchlitten.current = false;
  s.pos = [GONDEL_TAL[0] - 7, welt.relief.y(GONDEL_TAL[0] - 7, GONDEL_TAL[1] - 5), GONDEL_TAL[1] - 5];
  teleportRef.current = [s.pos[0], s.pos[1] + 0.05, s.pos[2]];
  physikRef.current = null;
  teleportBis.current = performance.now() + 250;
  meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
}

/** Ritt auf dem eigenen Drachen. */
function moveDragon(env: FrameEnv, refs: SceneRefs, frame: Frame, ritt: NonNullable<Frame['ritt']>): void {
  const { overlayRef, onMeldung, drache, dracheUmgebung } = env;
  const { drachen, pose, fangAm, physikRef, teleportBis, meldeSprungBis } = refs;
  const { dt, s, smp } = frame;
  // Der eigene Drache: Er rechnet seinen Flug selbst, die Figur sitzt im Sattel.
  const ruht = overlayRef.current;
  const feuer = drache.feuerSchritt(!ruht && smp.input.secondaryPressed === true && performance.now() - fangAm.current > 350, dt);
  const lenkung = drache.lenkung({
    blickYaw: ruht ? 0 : smp.input.lookDelta[0],
    blickNeigung: ruht ? 0 : smp.input.lookDelta[1],
    seite: ruht ? 0 : smp.input.move[0],
    vor: ruht ? 0 : smp.input.move[1],
    sprung: !ruht && smp.input.jumpHeld,
    rennen: !ruht && smp.input.sprintHeld,
    ducken: !ruht && smp.input.crouchHeld === true,
    // Der Klick, der eben erst die Maus gefangen hat, zählt nicht.
    klick: !ruht && smp.input.primaryPressed === true && performance.now() - fangAm.current > 350,
    aktion: !ruht && smp.input.actionPressed === true,
  });
  if (frame.folgt) {
    // Beim Folgen fliegt er von selbst hinter dem Vorbild her.
    if (fliege(env.folgen.ref.current.spur, ritt, frame.folgt, dracheUmgebung, dt)) env.drache.klang.current('drache-landung');
  } else {
    for (const e of dracheSchritt(ritt, lenkung, dracheUmgebung, dt)) {
      if (e === 'leer') onMeldung('Der Drache braucht eine Verschnaufpause: keine Kraft mehr.');
      else if (e === 'rand') meldeRand(onMeldung, ritt.x, ritt.z);
      else if (e === 'gelandet') {
        drache.klang.current('drache-landung');
        drache.vorrat.staub([ritt.x, ritt.y + 0.2, ritt.z], { staerke: 3, groesse: 0.5 });
        ruettle('wumms');
      }
    }
  }
  drache.melde(dracheUmgebung.boden(ritt.x, ritt.z));
  s.pos = [ritt.x, ritt.y, ritt.z];
  const flach = Math.cos(ritt.neigung) * ritt.tempo;
  [frame.vx, frame.vy, frame.vz] = [Math.sin(ritt.yaw) * flach, Math.sin(ritt.neigung) * ritt.tempo, Math.cos(ritt.yaw) * flach];
  frame.grounded = !ritt.luft;
  frame.clip = 'sitzen';
  pose.current.motion = undefined;
  pose.current.yaw = ritt.yaw;
  drachen.current.set('ich', { x: ritt.x, y: ritt.y, z: ritt.z, yaw: ritt.yaw, neigung: ritt.neigung, rolle: ritt.rolle, luft: ritt.luft, tempo: ritt.tempo, wirbel: ritt.wirbel, schlag: ritt.schlag, feuer });
  // Die Kamera folgt der Lenkung; am Boden schaut man frei um.
  if (!frame.folgt) s.yaw = ritt.zielYaw + Math.PI;
  else if (Math.abs(smp.input.lookDelta[0]) + Math.abs(smp.input.lookDelta[1]) <= 1e-4) {
    const hinten = ritt.yaw + Math.PI;
    s.yaw += Math.atan2(Math.sin(hinten - s.yaw), Math.cos(hinten - s.yaw)) * (1 - Math.exp(-dt * 2.5));
  }
  if (!ritt.luft) s.pitch = clampElevation(s.pitch - lenkung.blickNeigung);
  physikRef.current = null;
  teleportBis.current = performance.now() + 250;
  meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
}

/** Der gerufene Drache kommt angeflogen: Die Figur wartet, springt am Ende auf und reitet los. */
function moveArrival(env: FrameEnv, refs: SceneRefs, frame: Frame, a: Ankunft): void {
  const { drache, dracheUmgebung, overlayRef } = env;
  const { drachen, pose, fangAm, physikRef, teleportRef, teleportBis, meldeSprungBis } = refs;
  const { dt, s, smp } = frame;
  const augenblicke = ankunftSchritt(a, dracheUmgebung, dt);
  const lage = ankunftLage(a, dracheUmgebung);
  const { vorrat } = drache;
  const [zx, zy, zz] = a.ziel;
  for (const e of augenblicke) {
    if (e === 'vorbei') {
      // Der Windstoß beim Überflug wirbelt Staub auf.
      drache.klang.current('drache-ueberflug');
      vorrat.stoss(0.12, 0.5);
      ruettle('stoss');
      vorrat.staub([a.start[0], a.start[1] + 0.1, a.start[2]], { staerke: 4, groesse: 0.3 });
    } else if (e === 'aufgesetzt') {
      drache.klang.current('drache-landung');
      vorrat.stoss(0.25, 0.8);
      ruettle('wumms');
      for (let i = 0; i < 14; i += 1) {
        const w = (i / 14) * Math.PI * 2;
        vorrat.staub([zx + Math.cos(w) * 3.5, zy + 0.2, zz + Math.sin(w) * 3.5], { staerke: 1.6, groesse: 0.6 });
      }
    } else if (e === 'aufsteigen') {
      drache.klang.current('drache-aufsprung');
    } else if (e === 'bruellen') {
      drache.klang.current('drache-feuer');
      vorrat.stoss(0.1, 0.6);
      ruettle('jubel');
    }
  }
  // Glut im Anflug hinter ihm her; beim Brüllen speit er Feuer.
  if (lage.luft && Math.random() < dt * 40) vorrat.funken([lage.x, lage.y + 1, lage.z], { staerke: 0.5, weg: [0, 0.2, 0], groesse: 0.16 });
  drachen.current.set('ich', { ...lage, feuer: lage.schlag < 0.7 ? 0.7 - lage.schlag : 0 });
  const gang = figurGang(a);
  const kurs = aufsitzKurs(a);
  const [px, , pz] = s.pos;
  s.pos = gang.pos;
  // Die Schrittbewegung der Figur richtet sich nach dem Tempo.
  [frame.vx, frame.vy, frame.vz] = gang.tut === 'laeuft' && dt > 0 ? [(gang.pos[0] - px) / dt, 0, (gang.pos[2] - pz) / dt] : [0, 0, 0];
  frame.grounded = !a.luft;
  frame.clip = gang.tut === 'sitzt' || a.luft ? 'sitzen' : gang.tut === 'laeuft' ? 'gehen' : 'stehen';
  pose.current.motion = undefined;
  pose.current.yaw = gang.yaw;
  s.yaw = kurs + Math.PI;
  physikRef.current = null;
  // Die ruhende Physikfigur bleibt am Rufplatz stehen.
  if (!a.luft && angekommen(a)) teleportRef.current = [zx, zy + 0.05, zz];
  teleportBis.current = performance.now() + 250;
  meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
  // Überspringen: Springen oder Benutzen, sobald er einen Augenblick unterwegs ist.
  const weiter = !overlayRef.current && a.t > 0.5 && (smp.input.jumpPressed || smp.input.actionPressed === true || (smp.input.primaryPressed === true && performance.now() - fangAm.current > 350));
  if (angekommen(a) || weiter) {
    const [x, y, z] = a.luft ? a.start : a.ziel;
    // Wer überspringt, hört den Aufsprung trotzdem.
    if (!angekommen(a)) drache.klang.current('drache-aufsprung');
    drache.rufen(x, y, z, kurs, a.luft);
    drachen.current.delete('ich');
    if (!a.luft) s.pos = [x, y, z];
  }
}

/** Der davonfliegende Drache; läuft in jedem Bild weiter, was die Figur auch tut. */
function moveDeparture(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { drache, dracheUmgebung } = env;
  const { drachen, sitze } = refs;
  const weg = drache.abschiedRef.current.flug;
  if (!weg) return;
  weg.t += frame.dt;
  if (!weg.los && weg.t >= ABFLUG_AB) {
    weg.los = true;
    drache.klang.current('drache-ueberflug');
    drache.vorrat.staub([weg.von[0], weg.von[1] + 0.2, weg.von[2]], { staerke: 3, groesse: 0.5 });
  }
  if (weg.t < ABFLUG_DAUER) {
    drachen.current.set('weg', abflugLage(weg.von, weg.yaw, dracheUmgebung, weg.t));
    return;
  }
  drachen.current.delete('weg');
  sitze.current.delete('weg');
  drache.abschiedRef.current.flug = null;
}

/** Der Sprung aus dem Sattel neben den Drachen. */
function moveDismount(env: FrameEnv, refs: SceneRefs, frame: Frame, sprung: { t: number; von: [number, number, number]; nach: [number, number, number] }): void {
  const { drache, onSound } = env;
  const { drachen, sitze, pose, physikRef, teleportRef, teleportBis, meldeSprungBis } = refs;
  const { dt, s } = frame;
  sprung.t += dt;
  const k = Math.min(1, sprung.t / ABSPRUNG_DAUER);
  const [von, nach] = [sprung.von, sprung.nach];
  drachen.current.delete('ich');
  sitze.current.delete('ich');
  s.pos = [von[0] + (nach[0] - von[0]) * k, von[1] + (nach[1] - von[1]) * k * k + Math.sin(Math.PI * k) * 0.9, von[2] + (nach[2] - von[2]) * k];
  [frame.vx, frame.vy, frame.vz] = [0, 0, 0];
  frame.grounded = k >= 1;
  frame.clip = 'stehen';
  pose.current.motion = undefined;
  pose.current.yaw = s.yaw - Math.PI;
  physikRef.current = null;
  teleportBis.current = performance.now() + 250;
  meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
  if (k < 1) return;
  teleportRef.current = [nach[0], nach[1] + 0.05, nach[2]];
  onSound?.('schritt-gras', { volume: 0.7 });
  drache.gehuepft();
}

/** Im Sattel: Das Pferd rechnet für sich, die Figur sitzt darauf. */
function moveHorse(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { overlayRef, onMeldung, pferd } = env;
  const { pose, fangAm, physikRef, teleportBis, meldeSprungBis } = refs;
  const { dt, s, smp } = frame;
  const ruht = overlayRef.current;
  const ereignisse = pferd.reiten(
    {
      kurs: frame.pferdKurs,
      rennen: !ruht && smp.input.sprintHeld,
      ducken: !ruht && smp.input.crouchHeld === true,
      sprung: !ruht && smp.input.jumpHeld,
      // Der Klick, der eben erst die Maus gefangen hat, zählt nicht.
      klick: !ruht && smp.input.primaryPressed === true && performance.now() - fangAm.current > 350,
    },
    dt,
  );
  const p = pferd.ref.current.p!;
  // Die Klänge spielt `usePferd` selbst.
  for (const e of ereignisse) {
    if (e === 'erschoepft') onMeldung('Dein Pferd ist außer Puste und trabt erst einmal.');
    else if (e !== 'huf' && e !== 'landung' && e !== 'sprung' && e !== 'steigen') onMeldung(HALT_SATZ[e]);
  }
  s.pos = [p.x, p.y, p.z];
  [frame.vx, frame.vy, frame.vz] = [Math.sin(p.yaw) * p.v, p.luft ? p.vy : 0, Math.cos(p.yaw) * p.v];
  frame.grounded = !p.luft;
  frame.clip = 'sitzen';
  pose.current.motion = undefined;
  pose.current.yaw = p.yaw;
  physikRef.current = null;
  teleportBis.current = performance.now() + 250;
  meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
}

/** Auf dem Turm im Stausee. */
function standOnLakeTower(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { see } = env;
  const { pose } = refs;
  const { s } = frame;
  // Stausee: Die Figur steht oben auf ihrem Turm, die Physik ruht.
  const platz = see.lageRef.current.ich ?? 0;
  const [x, z] = SEE_SOCKEL[platz]!;
  s.pos = [x, GRUND_Y + (see.lageRef.current.ist[platz] ?? 0) * STOCK_H, z];
  pose.current.motion = undefined;
  pose.current.yaw = Math.PI;
  frame.clip = 'stehen';
}

/** Auf dem Turm am Turmplatz. */
function standOnTower(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { welt, turm } = env;
  const { pose } = refs;
  const { s } = frame;
  // Turmbau: Die Figur steht oben auf ihrem Turm (im Hochwasser dem gemeinsamen in der Mitte), die Physik ruht.
  const lage = turm.lageRef.current;
  if (lage.flut) {
    const [dx, dz] = OBEN[0]!;
    s.pos = [TURM_ORT.x + dx, welt.relief.y(TURM_ORT.x, TURM_ORT.z) + mitteOben(lage.flut.istTurm), TURM_ORT.z + dz];
  } else {
    const [x, z] = sockelVon(lage.ich!);
    s.pos = [x, welt.relief.y(x, z) + SOCKEL_H + (lage.ist[lage.ich!] ?? 0) * BLOCK_H, z];
  }
  pose.current.motion = undefined;
  pose.current.yaw = -Math.PI / 2;
  frame.clip = 'stehen';
}

let randGemeldet = 0;

/** Höchstens alle paar Sekunden derselbe Hinweis. */
function meldeRand(onMeldung: FrameEnv['onMeldung'], x: number, z: number): void {
  if (performance.now() - randGemeldet < 6000) return;
  randGemeldet = performance.now();
  onMeldung(RAND_SATZ[randBei(x, z)]);
}

/** Zu Fuß: Die Figur folgt der Physik. */
function followPhysics(env: FrameEnv, refs: SceneRefs, frame: Frame, phys: NonNullable<Frame['phys']>): void {
  const { welt, onSound } = env;
  const { schritt, pose, viewPosRef } = refs;
  const { s, golfApi, amBall, len, steuer, sprint, hier } = frame;
  const vorher: [number, number] = [s.pos[0], s.pos[2]];
  const fuss = viewPosRef.current ?? phys.pos;
  let [px, pz] = begrenze(fuss[0], fuss[2]);
  // Am Rand der Welt: ein kurzer Satz, und Wind oder Wasser drehen die Figur um.
  const [dx, dz] = [px - fuss[0], pz - fuss[2]];
  const ueber = Math.hypot(dx, dz);
  if (ueber > 0.05 && fuss[0] < NEBEN_AB_X) {
    px += (dx / ueber) * 4;
    pz += (dz / ueber) * 4;
    refs.teleportRef.current = [px, fuss[1] + 0.05, pz];
    pose.current.yaw = Math.atan2(dx, dz);
    meldeRand(env.onMeldung, px, pz);
  }
  s.pos[0] = px;
  s.pos[1] = fuss[1];
  s.pos[2] = pz;
  [frame.vx, frame.vy, frame.vz] = phys.vel;
  frame.grounded = phys.grounded;
  const speed = Math.hypot(frame.vx, frame.vz);
  pose.current.motion = phys;
  frame.clip = clipForMotion(phys, { steering: len > 0.05 || (steuer !== null && Math.hypot(steuer.x, steuer.z) > 0.05) }) ?? (speed > 0.3 ? (sprint || speed > 7 ? 'laufen' : 'gehen') : 'stehen');
  if (speed > 0.4) pose.current.yaw = Math.atan2(frame.vx, frame.vz);
  else if (amBall && golfApi.blick !== null) pose.current.yaw = golfApi.blick;
  // Schritte nach zurückgelegter Strecke, je Untergrund; nur am Boden, nicht nach Sprüngen (Teleport) und höchstens alle 220 ms.
  const gegangen = Math.hypot(s.pos[0] - vorher[0], s.pos[2] - vorher[1]);
  if (onSound && frame.grounded && gegangen < 3) {
    schritt.current.strecke += gegangen;
    const jetzt = performance.now();
    if (schritt.current.strecke >= SCHRITT_STRECKE && jetzt - schritt.current.letzterMs > 220) {
      schritt.current.strecke = 0;
      schritt.current.letzterMs = jetzt;
      const name = hier ? (hier.id === 'hoehlen' ? 'schritt-stein' : 'schritt-gras') : schrittKlangAt(welt.relief, s.pos[0], s.pos[2]);
      if (name) onSound(name, { volume: sprint ? 0.5 : 0.4 });
    }
  }
}

/** Bewegt die Figur: Flug, Fahrten, Türme oder zu Fuß mit der Physik. */
export function moveFigure(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { welt, turm, see } = env;
  const { nebenRef, physikRef, teleportRef, teleportBis, meldeSprungBis, warSchlitten } = refs;
  const { s, flug, fahrt, rodelt, gondelt, ritt, ankunft } = frame;
  moveDeparture(env, refs, frame);
  frame.phys = physikRef.current;
  const phys = frame.phys;
  // Sicherung: Wer doch aus der Welt fällt, landet wieder am Startplatz.
  frame.hier = nebenRef.current;
  const hier = frame.hier;
  const kahn = env.mitmachen.stocherkahn.ref.current;
  if (!flug && !fahrt && !kahn && phys && phys.pos[1] < ABSTURZ_Y && performance.now() > teleportBis.current) {
    const [x, z] = hier ? [hier.ankunft[0], hier.ankunft[1]] : SPAWN;
    const y = hier ? 0 : standHoehe(welt.relief, x, z);
    s.pos = [x, y, z];
    teleportRef.current = [x, y + 0.05, z];
    teleportBis.current = performance.now() + 250;
    meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
  }
  if (flug) {
    moveFlight(env, refs, frame, flug);
  } else if (fahrt) {
    moveBoat(env, refs, frame, fahrt);
  } else if (kahn) {
    moveKahn(env, refs, frame, kahn);
  } else if (rodelt) {
    moveSled(env, refs, frame);
  } else if (gondelt) {
    moveGondola(env, refs, frame);
  } else if (warSchlitten.current) {
    leaveSled(env, refs, frame);
  } else if (env.drache.abschiedRef.current.sprung) {
    moveDismount(env, refs, frame, env.drache.abschiedRef.current.sprung);
  } else if (ritt) {
    moveDragon(env, refs, frame, ritt);
  } else if (ankunft) {
    moveArrival(env, refs, frame, ankunft);
  } else if (frame.beritten && env.pferd.ref.current.p) {
    moveHorse(env, refs, frame);
  } else if (see.lageRef.current.reitet) {
    standOnLakeTower(env, refs, frame);
  } else if (turm.lageRef.current.aktiv && turm.lageRef.current.ich !== null) {
    standOnTower(env, refs, frame);
  } else if (phys && performance.now() > teleportBis.current) {
    followPhysics(env, refs, frame, phys);
  }
  if (!frame.beritten && env.pferd.warte(s.pos, refs.pose.current.yaw, frame.dt).includes('scheu')) env.onMeldung('Das Pferd weicht zurück. Geh langsam auf es zu.');
}
