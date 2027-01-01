import { drinImSchoenberg, imSchoenberg } from '../../../schoenberg/plan';
import { STADT_NEU } from '../../../stadtNeu/an';
import { GASSE_ABSTAND, inDerStrasse, laengsBlick } from '../../../stadtNeu/spreuerhof';
import { AUFSTIEG_AB, aufsitzKurs, BRUELLEN, figurOrt } from '../../../drache/ankunft';
import { inKartenOrt } from '../../../kartenorte';
import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { BENCH, BENCH_DREHEN } from '@brett-und-blatt/welt3d/grafik';
import { ORBIT_DEFAULT, ORBIT_EYE, ORBIT_EYE_CROUCHED, orbitCamera } from '@brett-und-blatt/welt3d/light';
import { isDucking, isInWater } from '@brett-und-blatt/physik3d/light';
import { PerspectiveCamera } from 'three';
import { BECKEN } from '../../../parcours';
import { rennKamera } from '../../../schlitten/kamera';
import { huegelY } from '../../../ruebenacker/huegel';
import { imPark, imTor } from '../../../golf/park';
import { TURM_ORT } from '../../../turm/platz';
import { mitteOben } from '../../Turm';
import { flugTempo } from '../../../greifen';
import { REITHOEHE } from '../../Greifen';
import { haengeWelt, urwaldDeckWelt } from '../../../lande';
import { imRathausSaal, RATHAUS_DECKE } from '../../../rathaus';
import { STUBE_DECKE, imErdhaus } from '../../../ammerauen';
import { ortMitId } from '../../../orte';
import { TISCH_HOEHE } from '../../../tischSitze';
import { WASSER_Y } from '../../../relief';
import { seeSpiegel } from '../../../stausee/platz';
import { kameraHoehe, standHoehe, tiefeKamera } from '../../../bruecke';
import { KAMERA_FOV, KAMERA_UNTER_DECKE, imSeeBau, imBaustein, flugWeite } from '../constants';
import type { Frame, FrameEnv, SceneRefs } from './types';

/** Abstand und Höhe der Benchmark-Kamera „von oben“ in Metern. */
const WEIT_WEG = 45;
const WEIT_HOCH = 35;

/** Führt die Kamera am Bildschirm nach und meldet, ob sie unter Wasser ist. */
export function placeCamera(env: FrameEnv, refs: SceneRefs, frame: Frame): void {
  const { welt, onUnterWasser, zoomRef, blickRef, mitmachen, turm, see, schlitten, drache, golfVerstellt, ackerGrund, dracheUmgebung, nebenKollision, werkKollision, camera, ichAnsicht, setIchAnsicht } = env;
  const { flugSicht, weitwinkel, wasser, abstand, pose, warInVr, warFov, dracheSicht, rennRef, drachen } = refs;
  const { dt, s, xrSession, flug, fahrt: boot, amBall, phys, dort, beritten } = frame;
  const fahrt = boot ?? env.mitmachen.stocherkahn.ref.current;
    const pferdTempo = beritten ? (env.pferd.ref.current.p?.v ?? 0) : 0;
  if (xrSession === null) {
    // Die Brille hat den Bildwinkel der Kamera überschrieben: nach der Sitzung wieder wie vorher.
    if (warInVr.current && camera instanceof PerspectiveCamera) {
      camera.fov = KAMERA_FOV;
      camera.updateProjectionMatrix();
    }
    // Kamera wie bei Roblox: Abstand gleitet zum Ziel, ganz nah ist die Ich-Ansicht; Wände schieben sie heran.
    // Benchmark: gleichmäßig rundum schauen.
    s.yaw += BENCH_DREHEN * dt;
    abstand.current += (zoomRef.current - abstand.current) * (1 - Math.exp(-dt * 14));
    if (Math.abs(zoomRef.current - abstand.current) < 0.05) abstand.current = zoomRef.current;
    const taucht = phys !== null && isInWater(phys) && phys.swim?.mode === 'dive';
    const schwimmt = !flug && !fahrt && phys !== null && isInWater(phys);
    flugSicht.current += ((flug ? 1 : 0) - flugSicht.current) * (1 - Math.exp(-dt * 2.5));
    const hoch = flug ? flugSicht.current : 0;
    // In der Spreuerhofstraße (`stadt=neu`) schaut die Kamera längs, sonst läge sie in den Hauswänden.
    const gasse = STADT_NEU && !dort && !flug && inDerStrasse(s.pos[0], s.pos[2]);
    if (gasse) s.yaw = laengsBlick(s.yaw, dt);
    const kamera = orbitCamera({
      feet: flug ? [s.pos[0], s.pos[1] + REITHOEHE * hoch, s.pos[2]] : beritten ? [s.pos[0], s.pos[1] + 0.25, s.pos[2]] : s.pos,
      yaw: s.yaw,
      elevation: s.pitch,
      // Im Flug weiter weg, damit der Greif ganz im Bild ist.
      distance: !flug && !dort && drinImSchoenberg(s.pos, welt.relief) ? 0 : flug ? abstand.current + (Math.max(10, abstand.current) * flugWeite(camera) - abstand.current) * hoch : fahrt ? Math.max(6.5, abstand.current) : beritten && abstand.current > 0 ? Math.max(7, abstand.current) + pferdTempo * 0.08 : gasse ? Math.min(abstand.current, GASSE_ABSTAND) : abstand.current,
      eye: phys && isDucking(phys) ? ORBIT_EYE_CROUCHED : ORBIT_EYE,
      blocked: (x, z, y) =>
        dort
          ? nebenKollision!.blockedAt(x, z, 0.2, y) || (dort.decke !== undefined && y > dort.decke - KAMERA_UNTER_DECKE)
          : (imRathausSaal(s.pos[0], s.pos[2]) && y > RATHAUS_DECKE - 0.4) || (imErdhaus(s.pos[0], s.pos[2]) && y > STUBE_DECKE - 0.4) || welt.kollision.blockedAt(x, z, 0.2, y) || Boolean(werkKollision?.blockedAt(x, z, 0.2, y)) || imBaustein(x, z, y) || imTor(x, z, y) || imSchoenberg(x, z, y, welt.relief) || imSeeBau(x, z, y) || inKartenOrt(x, z, y) || (imPark(x, z) && golfVerstellt(x, z, y)) || Boolean(mitmachen.gasthof?.kollision.blockedAt(x, z, 0.2, y)),
      // Über Wasser bleibt die Kamera über Spiegel und Steg; im Wasser zählt der Steg nicht (man ist darunter).
      ground: (x, z) => {
        if (dort) return 0;
        // Unter Hängebrücken, Stegen und Plattformen zählt der Boden, nicht das Deck darüber.
        const deck = haengeWelt(x, z) ?? urwaldDeckWelt(x, z);
        // Im vollaufenden Stausee bleibt die Kamera über dessen Spiegel.
        const spiegel = taucht ? null : seeSpiegel(see.lageRef.current, x, z);
        if (spiegel !== null) return Math.max(welt.relief.y(x, z), spiegel);
        if (taucht || schwimmt || (deck !== null && s.pos[1] < deck - 2)) return Math.max(welt.relief.y(x, z), taucht ? -Infinity : WASSER_Y);
        return Math.max(standHoehe(welt.relief, x, z), huegelY(ackerGrund, x, z), WASSER_Y);
      },
    });
    // Beim Tauchen und beim Schwimmen nahe der Brücke geht die Kamera tief mit, sonst verdeckt Wasser oder Steg die Figur.
    // In der Ich-Ansicht bleibt die Kamera am Auge (sonst blickte sie senkrecht nach unten).
    // Im Becken des Parcours bleibt die Kamera oben: Es liegt über dem Boden, nicht im Fluss.
    const imBecken = s.pos[0] > BECKEN.x0 && s.pos[0] < BECKEN.x1 && s.pos[2] > BECKEN.z0 && s.pos[2] < BECKEN.z1;
    // Auch im Stausee: Sein Wasser liegt weit über den Flüssen.
    const imSee = seeSpiegel(see.lageRef.current, s.pos[0], s.pos[2]) !== null;
    const tief = !flug && schwimmt && !imBecken && !imSee && !kamera.hideFigure ? kameraHoehe(taucht, s.pos[0], s.pos[2]) : null;
    if (tief !== null) {
      const figur: [number, number, number] = [s.pos[0], s.pos[1] + 0.7, s.pos[2]];
      camera.position.set(...tiefeKamera(welt.relief, kamera.position, figur, tief));
      camera.lookAt(...figur);
    } else {
      camera.position.set(...kamera.position);
      // Das Ziel liegt 1 m vor der Kamera, 0,22 m tiefer sind gut 12 Grad.
      // Beim Turmbau unter die Figur schauen: Sie rückt nach oben, ihr Turm bleibt über der Fragetafel sichtbar.
      const [zx, zy, zz] = kamera.target;
      const lage = turm.lageRef.current;
      // Wer nur leitet oder zuschaut, schaut zum gemeinsamen Turm statt zur eigenen Figur.
      if (lage.aktiv && lage.ich === null && lage.flut) camera.lookAt(TURM_ORT.x, welt.relief.y(TURM_ORT.x, TURM_ORT.z) + mitteOben(lage.flut.istTurm) * 0.7, TURM_ORT.z);
      else camera.lookAt(zx, ((lage.aktiv && lage.ich !== null) || see.lageRef.current.reitet) && !kamera.hideFigure ? zy - 0.22 : zy, zz);
    }
    // Benchmark `bench=weit`: über den Dächern, an Häusern vorbei (die Wand-Prüfung zöge die Kamera sonst heran).
    if (BENCH === 'weit') {
      camera.position.set(s.pos[0] - Math.sin(s.yaw) * WEIT_WEG, s.pos[1] + WEIT_HOCH, s.pos[2] - Math.cos(s.yaw) * WEIT_WEG);
      camera.lookAt(...s.pos);
    }
    // Wer beim Reiten nicht selbst umsieht, dem folgt die Kamera hinter das Pferd.
    if (beritten && pferdTempo > 0.5) {
      const p = env.pferd.ref.current.p!;
      if (Math.abs(frame.smp.input.lookDelta[0]) + Math.abs(frame.smp.input.lookDelta[1]) > 1e-4) refs.blickZeit.current = performance.now();
      else if (performance.now() - refs.blickZeit.current > 1500) {
        const hinten = p.yaw + Math.PI;
        s.yaw += Math.atan2(Math.sin(hinten - s.yaw), Math.cos(hinten - s.yaw)) * (1 - Math.exp(-dt * 0.9));
      }
    }
    const tisch = blickRef.current && !dort ? ortMitId(blickRef.current) : null;
    if (tisch) {
      // Blick auf den Tisch: Umsehen dreht um das Brett, das Mausrad holt näher heran.
      const hoch = Math.min(1.45, Math.max(0.55, s.pitch + 0.75));
      // Im Hochformat weiter weg, sonst ragt das Brett seitlich aus dem Bild.
      const schmal = camera instanceof PerspectiveCamera ? Math.max(1, 1 / camera.aspect) : 1;
      const weg = (1.3 + Math.min(8, zoomRef.current) * 0.16) * schmal;
      const oben = welt.relief.y(tisch.x, tisch.z) + TISCH_HOEHE;
      camera.position.set(tisch.x + Math.sin(s.yaw) * Math.cos(hoch) * weg, oben + Math.sin(hoch) * weg, tisch.z + Math.cos(s.yaw) * Math.cos(hoch) * weg);
      camera.lookAt(tisch.x, oben, tisch.z);
    }
    // Im schnellen Flug weitet sich das Blickfeld ein wenig (nicht in VR und nicht bei „weniger Bewegung“).
    if (camera instanceof PerspectiveCamera && xrSession === null) {
      const tempo = flug ? Math.max(0, Math.min(1, (flugTempo(flug.s, flug.ende) - 6) / 24)) : 0;
      const ziel = prefersReducedMotion() ? 0 : beritten ? Math.max(0, pferdTempo - 9) * 1.2 : tempo * 10;
      const neu = weitwinkel.current + (ziel - weitwinkel.current) * (1 - Math.exp(-dt * 3));
      const wert = neu < 0.02 && ziel === 0 ? 0 : neu;
      if (wert !== weitwinkel.current) {
        camera.fov += wert - weitwinkel.current;
        weitwinkel.current = wert;
        camera.updateProjectionMatrix();
      }
    }
    const reiter = drache.ref.current.d;
    const ankunft = drache.ankunftRef.current;
    if (!schlitten.lageRef.current.aktiv) rennRef.current = null;
    if (schlitten.lageRef.current.aktiv) {
      // Rennkamera (`schlitten/kamera.ts`): mit demselben Stand, den Schlitten und Figur in diesem Bild zeigen.
      const f = schlitten.lageRef.current.vorig;
      const blick = rennKamera(schlitten.bahn, rennRef.current, f, schlitten.lageRef.current.vorigDt);
      rennRef.current = blick.kamera;
      camera.position.set(...blick.pos);
      camera.lookAt(...blick.ziel);
      if (camera instanceof PerspectiveCamera) {
        const fov = KAMERA_FOV + (prefersReducedMotion() ? 0 : Math.min(22, Math.max(0, f.v - 8) * 0.9));
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 4));
        camera.updateProjectionMatrix();
      }
      warFov.current = true;
    } else if (!reiter && !ankunft && warFov.current && camera instanceof PerspectiveCamera) {
      warFov.current = false;
      camera.fov = KAMERA_FOV;
      camera.updateProjectionMatrix();
    }
    if (ankunft && !reiter) {
      // Ankunftskamera: hinter der Figur, der Blick folgt dem Drachen, ohne sich nach hinten umzudrehen.
      const [ax, ay, az] = figurOrt(ankunft);
      // Beim Aufsteigen dreht sie mit dem Drachen mit, damit der Übergang zum Ritt nicht springt.
      const k = Math.max(0, Math.min(1, (ankunft.t - BRUELLEN) / (AUFSTIEG_AB - BRUELLEN)));
      const kamKurs = ankunft.yaw + Math.atan2(Math.sin(aufsitzKurs(ankunft) - ankunft.yaw), Math.cos(aufsitzKurs(ankunft) - ankunft.yaw)) * k * k * (3 - 2 * k);
      const [vx, vz] = [Math.sin(kamKurs), Math.cos(kamKurs)];
      const da = drachen.current.get('ich');
      let dreh = 0;
      let hoch = 0;
      if (da) {
        const vor = (da.x - ax) * vx + (da.z - az) * vz;
        const quer = (da.x - ax) * vz - (da.z - az) * vx;
        // Was hinter der Figur ist, zieht den Blick erst, wenn es nach vorn kommt.
        const sichtbar = Math.max(0, Math.min(1, (vor + 4) / 14));
        dreh = Math.max(-0.7, Math.min(0.7, Math.atan2(quer, Math.max(6, vor)))) * sichtbar;
        hoch = Math.max(-0.1, Math.min(0.55, Math.atan2(da.y + 1.5 - ay - 2, Math.max(8, vor)))) * sichtbar;
      }
      let sicht = dracheSicht.current;
      if (sicht?.d !== ankunft) sicht = dracheSicht.current = { d: ankunft, kurs: 0, nick: 0, weit: abstand.current };
      sicht.kurs += (dreh - sicht.kurs) * (1 - Math.exp(-dt * 4));
      sicht.nick += (hoch - sicht.nick) * (1 - Math.exp(-dt * 4));
      sicht.weit += (11 * flugWeite(camera) - sicht.weit) * (1 - Math.exp(-dt * 2.5));
      const cx = ax - vx * sicht.weit;
      const cz = az - vz * sicht.weit;
      camera.position.set(cx, Math.max((ankunft.luft ? ankunft.start[1] : ankunft.ziel[1]) + 3.6, dracheUmgebung.unter(cx, cz) + 1.5), cz);
      const blickKurs = kamKurs + sicht.kurs;
      camera.lookAt(cx + Math.sin(blickKurs) * 20, camera.position.y - 1.6 + Math.tan(sicht.nick) * 20, cz + Math.cos(blickKurs) * 20);
      if (camera instanceof PerspectiveCamera) {
        camera.fov += (KAMERA_FOV + (prefersReducedMotion() ? 0 : 5) - camera.fov) * (1 - Math.exp(-dt * 3));
        camera.updateProjectionMatrix();
      }
      warFov.current = true;
    }
    if (reiter) {
      // Drachenkamera: hinter dem Drachen, mit dem Tempo weiter weg und mit weiterem Blickwinkel.
      const schnell = reiter.luft ? Math.max(0, Math.min(1, (reiter.tempo - 18) / 40)) : 0;
      const weitZiel = (reiter.luft ? 12 + schnell * 5 : 11) * flugWeite(camera) + Math.max(0, abstand.current - ORBIT_DEFAULT);
      const nickZiel = reiter.luft ? Math.max(-1, Math.min(0.8, reiter.neigung * 0.75 + (reiter.zielNeigung - reiter.neigung) * 0.4)) - 0.22 : -s.pitch * 0.6 - 0.25;
      // In der Kurve bleibt die Kamera hinter dem Drachen und schaut nur ein Stück voraus.
      const kursZiel = reiter.luft ? reiter.yaw + Math.atan2(Math.sin(reiter.zielYaw - reiter.yaw), Math.cos(reiter.zielYaw - reiter.yaw)) * 0.3 : s.yaw - Math.PI;
      // Geglättet werden Richtung und Abstand, nicht der Ort: So fällt die Kamera auch bei hohem Tempo nicht zurück.
      let sicht = dracheSicht.current;
      if (sicht?.d !== reiter) sicht = dracheSicht.current = { d: reiter, kurs: kursZiel, nick: nickZiel, weit: weitZiel };
      sicht.kurs += Math.atan2(Math.sin(kursZiel - sicht.kurs), Math.cos(kursZiel - sicht.kurs)) * (1 - Math.exp(-dt * 7));
      sicht.nick += (nickZiel - sicht.nick) * (1 - Math.exp(-dt * 6));
      sicht.weit += (weitZiel - sicht.weit) * (1 - Math.exp(-dt * 3));
      const { kurs, nick, weit } = sicht;
      const [kx, kz] = [Math.sin(kurs), Math.cos(kurs)];
      const hx = reiter.x - kx * Math.cos(nick) * weit;
      const hz = reiter.z - kz * Math.cos(nick) * weit;
      camera.position.set(hx, Math.max(reiter.y + 3.4 - Math.sin(nick) * weit, dracheUmgebung.unter(hx, hz) + 1), hz);
      camera.lookAt(reiter.x + kx * 6, reiter.y + 2.4 + Math.sin(nick) * 6, reiter.z + kz * 6);
      if (camera instanceof PerspectiveCamera) {
        const fov = KAMERA_FOV + (prefersReducedMotion() ? 0 : schnell * 24);
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 3));
        camera.updateProjectionMatrix();
      }
      warFov.current = true;
    }
    if (reiter || ankunft) {
      const [dx, dy] = drache.vorrat.kameraVersatz(performance.now() / 1000);
      camera.position.x += dx;
      camera.position.y += dy;
    }
    // Die eigene Figur steht dann nicht im Bild.
    const verdeckt = !amBall && !reiter && !ankunft && !schlitten.lageRef.current.aktiv && (kamera.hideFigure || Boolean(tisch));
    if (verdeckt !== ichAnsicht) setIchAnsicht(verdeckt);
    // In der Ich-Ansicht blickt die Figur dorthin, wohin man schaut.
    if (zoomRef.current === 0 && !flug && !beritten && !amBall && !reiter && !schlitten.lageRef.current.aktiv) pose.current.yaw = s.yaw + Math.PI;
  }
  warInVr.current = xrSession !== null;
  const seeOben = seeSpiegel(see.lageRef.current, camera.position.x, camera.position.z);
  const unterSee = seeOben !== null && camera.position.y < seeOben;
  const unter = !dort && xrSession === null && (unterSee || (camera.position.y < WASSER_Y && welt.relief.y(camera.position.x, camera.position.z) < WASSER_Y));
  if (unter !== wasser.current.unter) {
    wasser.current.unter = unter;
    onUnterWasser(unter);
  }

}
