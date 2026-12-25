/*
 * Was man beim Rumpelpfad spürt und hört: Staub, Funken, Spritzer und Konfetti, Kamerastoß, Rütteln und Klänge. Nur
 * Beiwerk aus der eigenen Sicht, nichts davon geht übers Netz oder ändert den Lauf. Läuft nach der Kamera (gleiche Stufe,
 * später eingehängt), damit der Stoß auf ihre fertige Lage kommt.
 */
import { EffektSchicht, EffektVorrat, ruettle } from '@brett-und-blatt/welt3d/effekte';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { sound } from '../../lib/sound';
import { ballsAt, type RumpelHit } from './kugelbahn';
import type { RumpelUhr } from './RumpelHindernisse';
import { RUMPEL_BALL_ROADS, RUMPEL_GOAL_X, RUMPEL_GOAL_Y, RUMPEL_HALF_WIDTH, RUMPEL_WATER_Y, roundAt, surfaceAt } from './rumpelCourse';
import { announce } from '@brett-und-blatt/ui/announcer';

/** Rollen der Kugeln: Dauerklang, lauter je näher die nächste ist. */
const ROLL_LOOP = 'sg-schlitten-fahrt';
const HEAR = 26;

/** Meldet Ereignisse aus Steuerung und Sensoren an die Effekte. */
export class RumpelEffekte {
  readonly vorrat: EffektVorrat;
  constructor(ruhig: boolean) {
    this.vorrat = new EffektVorrat({ ruhig });
  }

  treffer(hit: RumpelHit, pos: readonly [number, number, number]): void {
    const ball = hit.lift !== undefined;
    const p = [pos[0], pos[1] + 0.8, pos[2]] as const;
    this.vorrat.funken(p, { staerke: ball ? 1.6 : 1, weg: [hit.dir[0], 0, hit.dir[1]] });
    this.vorrat.staub(pos, { staerke: ball ? 1.8 : 1, groesse: 0.16 });
    this.vorrat.stoss(ball ? 0.22 : 0.12, ball ? 0.45 : 0.3);
    ruettle(ball ? 'wumms' : 'stoss');
    sound.play('parcours-stups');
    sound.play(ball ? 'kenney-aufprall-weich' : 'kenney-aufprall-holz', { volume: 0.9 });
  }

  landung(pos: readonly [number, number, number], tempo: number): void {
    const s = Math.min(1.6, tempo / 9);
    this.vorrat.staub(pos, { staerke: s, groesse: 0.12 });
    sound.play('kenney-landen', { volume: Math.min(0.7, 0.2 + s * 0.3) });
    if (tempo > 12) ruettle('tipp');
  }

  wasser(x: number, z: number): void {
    this.vorrat.spritzer([x, RUMPEL_WATER_Y + 0.2, z]);
    this.vorrat.spritzer([x, RUMPEL_WATER_Y + 0.2, z], 0xffffff);
    sound.play('wasser-platschen');
    announce('platsch');
    ruettle('stoss');
  }

  rastplatz(x: number): void {
    const y = surfaceAt(x) ?? 0;
    for (const side of [-1, 1]) this.vorrat.konfetti([x, y + 1.5, side * (RUMPEL_HALF_WIDTH - 0.5)], 24);
    ruettle('tipp');
    announce('rastplatz');
  }

  ziel(): void {
    for (const z of [-5, 0, 5]) this.vorrat.konfetti([RUMPEL_GOAL_X, RUMPEL_GOAL_Y + 2.5, z], 75);
    this.vorrat.stoss(0.08, 0.3);
    ruettle('jubel');
    sound.play('parcours-ziel');
  }
}

export function RumpelErlebnis({ effekte, clock, poseRef, vr }: { effekte: RumpelEffekte; clock: RumpelUhr; poseRef: RefObject<AvatarPoseRefState>; vr: boolean }) {
  const merk = useRef({ grounded: true, fall: 0, sekunde: -1, phase: '', kugeln: new Map<string, { p: readonly [number, number, number]; staub: number }>(), laut: 0, spur: 0 });
  const roads = useMemo(() => RUMPEL_BALL_ROADS.map((road) => ({ road, mid: (road.x0 + road.x1) / 2, reach: (road.x1 - road.x0) / 2 + HEAR })), []);

  useEffect(() => {
    sound.preload(['countdown-tick', 'los-pfiff', 'parcours-stups', 'parcours-start', 'parcours-ziel', 'kenney-landen', 'kenney-aufprall-weich', 'kenney-aufprall-holz', 'wasser-platschen', ROLL_LOOP]);
    return () => sound.setLoop(ROLL_LOOP, 0);
  }, []);

  useFrame(({ camera, clock: bild }, dt) => {
    const m = merk.current;
    const pose = poseRef.current;
    const now = clock.nowMs();
    const info = roundAt(now, clock.origin());

    // Vorlauf: drei Ticks, dann der Pfiff.
    const sec = info.phase === 'countdown' ? Math.ceil(info.remainingMs / 1000) : 0;
    if (sec !== m.sekunde) {
      if (sec > 0 && sec <= 3) sound.play('countdown-tick');
      if (sec === 3) announce('countdown');
      m.sekunde = sec;
    }
    if (info.phase !== m.phase) {
      if (m.phase === 'countdown' && info.phase === 'race') sound.play('los-pfiff');
      m.phase = info.phase;
    }

    // Landung und Laufstaub der eigenen Figur.
    if (!pose.grounded) m.fall = Math.max(m.fall, -pose.vel[1]);
    else {
      if (!m.grounded && m.fall > 5) effekte.landung(pose.pos, m.fall);
      m.fall = 0;
      m.spur += Math.hypot(pose.vel[0], pose.vel[2]) * dt;
      if (m.spur > 2.6 && Math.hypot(pose.vel[0], pose.vel[2]) > 5.5) effekte.vorrat.staub(pose.pos, { staerke: 0.35, groesse: 0.09 });
      if (m.spur > 2.6) m.spur = 0;
    }
    m.grounded = pose.grounded;

    // Kugeln: Aufprall, Staubfahne, Zerplatzen an der Palisade und das Grollen.
    let nearest = Infinity;
    const live = new Set<string>();
    for (const { road, mid, reach } of roads) {
      if (Math.abs(pose.pos[0] - mid) > reach) continue;
      for (const ball of ballsAt(road, now)) {
        if (ball.ageMs <= 0) continue;
        live.add(ball.key);
        const d = Math.hypot(ball.pos[0] - pose.pos[0], ball.pos[1] - pose.pos[1], ball.pos[2] - pose.pos[2]);
        nearest = Math.min(nearest, d);
        let known = m.kugeln.get(ball.key);
        if (!known) m.kugeln.set(ball.key, (known = { p: ball.pos, staub: 0 }));
        known.p = ball.pos;
        known.staub += dt;
        if (known.staub > 0.16 && d < 30) {
          known.staub = 0;
          effekte.vorrat.staub([ball.pos[0], ball.pos[1] - road.radius + 0.1, ball.pos[2]], { staerke: 0.4, groesse: 0.17, farbe: road.shape === 'rinne' ? 0xcfeee6 : 0xd7e6a8 });
        }
        if (d < 4.5) effekte.vorrat.stoss(0.03, 0.12);
      }
      for (const [key, known] of m.kugeln) {
        if (live.has(key) || !key.startsWith(road.id)) continue;
        m.kugeln.delete(key);
        const d = Math.hypot(known.p[0] - pose.pos[0], known.p[2] - pose.pos[2]);
        if (d > 45 || known.p[0] > road.palisadeX + 4) continue;
        effekte.vorrat.staub(known.p, { staerke: 2.2, groesse: 0.24, farbe: Number.parseInt(road.colors[0].slice(1), 16) });
        effekte.vorrat.staub(known.p, { staerke: 1.4, groesse: 0.2, farbe: Number.parseInt(road.colors[1].slice(1), 16) });
        if (d < HEAR) sound.play('kenney-aufprall-holz', { volume: 0.6 * (1 - d / HEAR) });
      }
    }
    if (live.size === 0 && m.kugeln.size > 0) m.kugeln.clear();
    const laut = nearest < HEAR ? Math.round(((1 - nearest / HEAR) ** 1.5) * 8) / 10 : 0;
    if (laut !== m.laut) {
      m.laut = laut;
      sound.setLoop(ROLL_LOOP, laut);
    }

    if (!vr) {
      const [sx, sy] = effekte.vorrat.kameraVersatz(bild.elapsedTime);
      camera.position.x += sx * 0.4;
      camera.position.y += sy;
      camera.position.z += sx;
    }
  });

  return <EffektSchicht vorrat={effekte.vorrat} />;
}
