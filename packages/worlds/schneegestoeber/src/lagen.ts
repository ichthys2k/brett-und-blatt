import type { KitId } from './bau/saetze';
import { turned } from './bau/teile';
import { areaOf, blockedAt, buildingsOf, clampTo, firstPart, floorAt, heightAt, inArea, roofAt, slopeAt, treeAt, treesNear, treesOf } from './map';
import { dismount, mount, sledOf } from './schlitten';
import * as T from './tuning';
import type { Figure, RoundState, SledKind, Vec2 } from './types';

/*
 * Testlagen: stellen in einer laufenden Runde gezielt eine Lage her (Fangen, Auftauen, Rückkehr, Eule, Rundenende), damit
 * Proben und Bildschirmfotos nicht auf den Zufall warten müssen. Nur über `window.__schneegestoeber.lage(…)` und in Tests.
 */

export const LAGEN = ['fangen', 'treffer', 'bergab', 'eingeschneit', 'auftauen', 'muetze', 'feuer', 'eule', 'ende', 'strasse', 'haus', 'oben', 'scheune', 'turm', 'ruine', 'bergfried', 'hoehle', 'eingang', 'wasserfall', 'wald', 'feld', 'schlitten', 'fahrt', 'zuzweit', 'rempler', 'gipfel', 'aussicht', 'burg', 'gasthof', 'hof', 'ortsrand', 'pferch', 'schloss', 'schlosshof', 'schlossturm', 'altan', 'honau', 'altburg', 'olgahoehle', 'quelle', 'traifelberg', 'geruest', 'sprungturm'] as const;
export type Lage = (typeof LAGEN)[number];

/**
 * Lagen an einem Schauplatz: Ort, Bausatz und Stelle darin (Koordinaten des Bausatzes, Höhe über dem Fußboden). Der Ausschnitt der
 * Runde rückt dorthin.
 */
const SCENES: Partial<Record<Lage, { place: string; kit: KitId; x: number; z: number; y?: number }>> = {
  strasse: { place: 'bad-urach', kit: 'fachwerk', x: -3, z: 13 },
  haus: { place: 'bad-urach', kit: 'fachwerk', x: -1, z: 1.6, y: 0 },
  oben: { place: 'bad-urach', kit: 'fachwerk', x: 0.6, z: 1, y: 2.9 },
  scheune: { place: 'saegewerk', kit: 'scheune', x: 0.4, z: 3.6, y: 0 },
  turm: { place: 'bad-urach', kit: 'turm', x: 0.8, z: 1.4, y: 9 },
  ruine: { place: 'hohenurach', kit: 'ruine', x: 2, z: 1.2 },
  bergfried: { place: 'hohenurach', kit: 'ruine', x: -2.6, z: -11, y: 9.4 },
  hoehle: { place: 'grotte', kit: 'hoehle', x: -0.6, z: -1.4 },
  eingang: { place: 'grotte', kit: 'hoehle', x: -3, z: 13 },
  wasserfall: { place: 'wasserfall', kit: 'wasserfall', x: 1, z: 13 },
  // Karte „Achalm“
  gipfel: { place: 'gipfel', kit: 'turm', x: -7, z: 7 },
  aussicht: { place: 'gipfel', kit: 'turm', x: 0.8, z: 1.4, y: 9 },
  burg: { place: 'gipfel', kit: 'burgrest', x: 0, z: 8.6 },
  gasthof: { place: 'gasthof', kit: 'gasthof', x: 3, z: 14 },
  hof: { place: 'scheibengipfel', kit: 'fachwerk', x: 2, z: 14 },
  ortsrand: { place: 'eningen', kit: 'fachwerk', x: -3, z: 13 },
  pferch: { place: 'schafstall', kit: 'pferch', x: 1, z: 4 },
  // Karte „Lichtenstein“
  schloss: { place: 'schloss', kit: 'schloss', x: 0, z: 27 },
  schlosshof: { place: 'schloss', kit: 'schloss', x: 0.5, z: 8 },
  schlossturm: { place: 'schloss', kit: 'schloss', x: -8.3, z: -9.6, y: 12 },
  altan: { place: 'schloss', kit: 'schloss', x: 4, z: -15.4, y: 8 },
  honau: { place: 'honau', kit: 'fachwerk', x: -3, z: 13 },
  altburg: { place: 'alter-lichtenstein', kit: 'burgrest', x: 0, z: 8.6 },
  olgahoehle: { place: 'olgahoehle', kit: 'hoehle', x: -0.6, z: -1.4 },
  quelle: { place: 'echazquelle', kit: 'quelle', x: 1, z: 9 },
  traifelberg: { place: 'traifelberg', kit: 'gasthof', x: 3, z: 14 },
  // Parcours auf dem Uracher Kessel: vor den Stufen und vor Sprungfeder und Laufwand.
  geruest: { place: 'bad-urach', kit: 'geruest', x: 2, z: 9 },
  sprungturm: { place: 'talmuehle', kit: 'sprungturm', x: -0.5, z: 9 },
};

/** Stelle auf einem Weg, von der es möglichst lange bergab geht, samt Richtung. */
function slopeRun(s: RoundState): (Vec2 & { yaw: number }) | null {
  let best: (Vec2 & { yaw: number }) | null = null;
  let most = 0;
  for (const path of s.map.paths ?? []) {
    for (const dir of [2, -2]) {
      for (let i = dir > 0 ? 0 : path.length - 2; i >= 0 && i < path.length; i += dir) {
        const at = { x: path[i]!, z: path[i + 1]! };
        if (!inArea(s.area, at, 60)) continue;
        let [far, j] = [0, i];
        while (far < 160 && j + dir >= 0 && j + dir < path.length) {
          far += Math.hypot(path[j + dir]! - path[j]!, path[j + dir + 1]! - path[j + 1]!);
          j += dir;
        }
        const fall = (heightAt(s.map, at.x, at.z) - heightAt(s.map, path[j]!, path[j + 1]!)) / Math.max(120, far);
        if (fall > most && j !== i) [most, best] = [fall, { ...at, yaw: Math.atan2(path[i + dir]! - at.x, -(path[i + dir + 1]! - at.z)) }];
      }
    }
  }
  return best;
}

/** Stelle einer Schauplatz-Lage auf der Karte; `null`, wenn die Karte den Ort nicht hat. */
function sceneSpot(s: RoundState, lage: Lage): (Vec2 & { y?: number; yaw?: number }) | null {
  if (lage === 'fahrt' || lage === 'zuzweit') return slopeRun(s);
  if (lage === 'wald' || lage === 'rempler') {
    // Mitten im dichtesten Hangwald des Ausschnitts, neben einem Stamm.
    const all = treesOf(s.map).filter((q) => inArea(s.area, q, 200) && slopeAt(s.map, q.x, q.z).steep < 0.35);
    const crowd = (q: Vec2): number => all.filter((o) => Math.hypot(o.x - q.x, o.z - q.z) < 60).length;
    const step = Math.max(1, Math.floor(all.length / 60));
    const t = all.filter((_, i) => i % step === 0).reduce<(Vec2 & { n: number }) | null>((best, q) => { const n = crowd(q); return best && best.n >= n ? best : { x: q.x, z: q.z, n }; }, null);
    return t ? near(s, { x: t.x + 3, z: t.z + 3 }) : null;
  }
  if (lage === 'feld') return near(s, s.area);
  const scene = SCENES[lage];
  const b = scene && buildingsOf(s.map).find((q) => q.place === scene.place && q.kit === scene.kit);
  if (!b) return null;
  const [dx, dz] = turned(scene.x, scene.z, b.turn);
  const p = { x: b.x + dx, z: b.z + dz };
  if (scene.y === undefined) return p;
  // Fußboden: die Oberkante an der Schwelle liegt am tiefsten; von dort zählt die Höhe des Geschosses.
  const level = floorAt(s.map, p.x, p.z, heightAt(s.map, p.x, p.z) + 1.2);
  return { ...p, y: floorAt(s.map, p.x, p.z, level + scene.y) };
}

/** Kann dort jemand stehen (nichts im Weg, kein Dach, nicht zu steil)? */
const footing = (s: RoundState, p: Vec2, steep = 0.8): boolean => inArea(s.area, p, 5) && !blockedAt(s.map, s.walls, p.x, p.z, 1) && roofAt(s.map, p.x, p.z, 1) === null && slopeAt(s.map, p.x, p.z).steep < steep;
const free = (s: RoundState, p: Vec2): boolean => footing(s, p, 0.35);

/** Nächster freier Platz um `p`. */
function near(s: RoundState, p: Vec2): Vec2 {
  for (let i = 0; i < 400; i += 1) {
    const r = i * 0.15;
    const q = { x: p.x + Math.cos(i * 2.4) * r, z: p.z + Math.sin(i * 2.4) * r };
    if (free(s, q)) return q;
  }
  return p;
}

/** Kante mit freier Bahn hinunter: oben steht man selbst, 12 oder 18 m weiter und möglichst viel tiefer jemand anderes. */
function ledge(s: RoundState): { up: Vec2; down: Vec2 } | null {
  let best: { up: Vec2; down: Vec2 } | null = null;
  let most = 0.35;
  const half = Math.min(s.area.w, s.area.d) / 2 - 40;
  for (let x = s.area.x - half; x < s.area.x + half; x += 12) {
    for (let z = s.area.z - half; z < s.area.z + half; z += 12) {
      const [up, top] = [{ x, z }, heightAt(s.map, x, z)];
      for (let i = 0; i < 24; i += 1) {
        const [a, d] = [(i % 12) * (Math.PI / 6), i < 12 ? 12 : 18];
        const down = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d };
        const low = heightAt(s.map, down.x, down.z);
        const fall = (top - low) / d;
        if (fall <= most || fall > 1.1 || !footing(s, up) || !footing(s, down)) continue;
        const clear = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].every((k) => {
          const p = { x: up.x + (down.x - up.x) * k, z: up.z + (down.z - up.z) * k };
          return top + T.HAND_HEIGHT + (low + 0.9 - top - T.HAND_HEIGHT) * k > heightAt(s.map, p.x, p.z) + 0.4 && treeAt(s.map, p.x, p.z, 1) === null && !blockedAt(s.map, s.walls, p.x, p.z, 0.5);
        });
        if (clear && firstPart(s.map, up.x, top + T.HAND_HEIGHT, up.z, down.x, low + 0.9, down.z) === null) [most, best] = [fall, { up, down }];
      }
    }
  }
  return best;
}

function put(s: RoundState, f: Figure, p: Vec2 & { y?: number }, yaw = 0): void {
  const sled = sledOf(s.sleds, f);
  if (sled) {
    dismount(s, sled, f);
    sled.v = 0;
  }
  delete f.motion;
  delete f.duck;
  Object.assign(f, {
    state: 'up', x: p.x, z: p.z, y: p.y ?? heightAt(s.map, p.x, p.z), yaw, warmth: T.MAX_WARMTH, clothing: 0, glide: null, thaw: null, using: null, snowT: 0, coldT: 0,
    cooldown: 0, catchT: 0, catchCooldown: 0, slowT: 0, springT: 0, redeemT: 0, packT: 0, sled: -1, dazeT: 0, shield: -1, caps: [], balls: Math.max(f.balls, T.START_BALLS),
  } satisfies Partial<Figure>);
}

/** Stellt die Lage um die Figur `me` her und gibt ihren Ort zurück. Braucht außer bei `fangen`, `treffer` und `bergab` ein Squad ab zwei. */
export function stage(s: RoundState, me: number, lage: Lage): Vec2 {
  const mine = s.figures[me]!;
  const mates = s.figures.filter((f) => f.squad === mine.squad && f.id !== me);
  const foes = s.figures.filter((f) => f.squad !== mine.squad);
  s.phase = 'play';
  s.phaseT = Math.max(s.phaseT, 1);
  s.balls = [];
  const scene = SCENES[lage];
  const place = scene && s.map.places.find((p) => p.id === scene.place);
  if (place) s.area = { ...s.area, ...clampTo({ ...areaOf(s.map), w: areaOf(s.map).w - s.area.w + 2, d: areaOf(s.map).d - s.area.d + 2 }, place) };
  const edge = lage === 'bergab' ? ledge(s) : null;
  const spot = edge?.up ?? sceneSpot(s, lage);
  // Der Sturm bleibt weit draußen, die Fremden stehen am Rand des Ausschnitts.
  Object.assign(s.storm, { step: 0, stage: 'wait', t: 100, x: s.area.x, z: s.area.z, r: Math.max(s.area.w, s.area.d) });
  foes.forEach((f, i) => {
    if (f.state === 'out') return;
    const a = (i / foes.length) * Math.PI * 2;
    put(s, f, near(s, { x: s.area.x + Math.cos(a) * s.area.w * 0.46, z: s.area.z + Math.sin(a) * s.area.d * 0.46 }));
  });
  const fire = [...s.map.campfires].filter((c) => inArea(s.area, c, 60)).sort((a, b) => Math.hypot(a.x - s.area.x, a.z - s.area.z) - Math.hypot(b.x - s.area.x, b.z - s.area.z))[0] ?? { x: s.area.x, z: s.area.z };
  const at = spot ?? near(s, { x: fire.x, z: fire.z + (lage === 'feuer' ? 2 : 14) });
  put(s, mine, at);
  mates.forEach((m, i) => put(s, m, near(s, { x: at.x + 4 + i * 3, z: at.z + 5 })));
  const mate = mates[0];
  const cap = (x: number, z: number): void => void s.items.push({ id: s.nextId++, type: 'cap', rarity: 1, count: 1, x, z, owner: mate!.id });
  const leave = (f: Figure): void => void Object.assign(f, { state: 'out', warmth: 0, balls: 0, clothing: 0, caps: [] });
  /** Stellt einen freien Schlitten der Art hierher (notfalls wird einer umgebaut). */
  const park = (kind: SledKind, p: Vec2, yaw: number, skip = -1) => {
    const list = s.sleds.filter((d) => d.riders.length === 0 && d.id !== skip);
    const sled = list.find((d) => d.kind === kind) ?? list[0]!;
    return Object.assign(sled, { kind, x: p.x, z: p.z, y: heightAt(s.map, p.x, p.z), yaw, v: 0 });
  };
  if (lage === 'schlitten') {
    const one = park('rodel', near(s, { x: at.x + 1.5, z: at.z - 0.6 }), 0.5);
    park('hoerner', near(s, { x: at.x - 3.5, z: at.z - 2.5 }), -0.4, one.id);
  } else if (lage === 'fahrt' || lage === 'zuzweit') {
    const sled = park(lage === 'fahrt' ? 'rodel' : 'hoerner', at, (spot as { yaw?: number } | null)?.yaw ?? 0);
    mount(sled, mine);
    if (lage === 'zuzweit' && mate) mount(sled, mate);
    mine.yaw = sled.yaw;
    sled.v = 7;
  } else if (lage === 'rempler') {
    // Genau auf den nächsten Stamm zu, mit freier Strecke davor.
    const trees = [...treesNear(s.map, at.x, at.z, 60)].filter((t) => slopeAt(s.map, t.x, t.z).steep < 0.4).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
    for (const t of trees) {
      const from = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ x: t.x + Math.cos(i * 0.785) * 7, z: t.z + Math.sin(i * 0.785) * 7 })).find((p) => [0, 0.35, 0.7].every((k) => free(s, { x: p.x + (t.x - p.x) * k, z: p.z + (t.z - p.z) * k }) && heightAt(s.map, p.x, p.z) >= heightAt(s.map, t.x, t.z)));
      if (!from) continue;
      const sled = park('rodel', from, Math.atan2(t.x - from.x, -(t.z - from.z)));
      mount(sled, mine);
      mine.yaw = sled.yaw;
      sled.v = 12;
      break;
    }
  }
  if (lage === 'fangen' || lage === 'treffer') {
    const foe = foes.find((f) => f.state !== 'out')!;
    put(s, foe, near(s, { x: at.x, z: at.z - 11 }), Math.PI);
    if (lage === 'treffer') mine.warmth = 2;
    const [dx, dz] = [mine.x - foe.x, mine.z - foe.z];
    const d = Math.hypot(dx, dz);
    // Genau gezielter Wurf mit Vorhalt für Fall und Bremsung.
    const t = d / 15.5;
    foe.cooldown = 3;
    s.balls.push({ id: s.nextId++, squad: foe.squad, thrower: foe.id, kind: 'snow', splash: 0, x: foe.x, y: foe.y + T.HAND_HEIGHT, z: foe.z, vx: (dx / d) * 16.5, vy: (mine.y - foe.y - 0.4) / t + 4.9 * t, vz: (dz / d) * 16.5, steps: 0 });
  } else if (edge) {
    const foe = foes.find((f) => f.state !== 'out')!;
    put(s, foe, edge.down, Math.atan2(at.x - edge.down.x, -(at.z - edge.down.z)));
    // Unten steht jemand erst einmal ruhig, wirft und fängt nicht; geworfen wird von oben.
    foe.cooldown = foe.catchCooldown = 60;
    foe.dazeT = 60;
    mine.yaw = Math.atan2(edge.down.x - at.x, -(edge.down.z - at.z));
  } else if (lage === 'auftauen' && mate) {
    Object.assign(mate, near(s, { x: at.x + 0.4, z: at.z - 1.5 }), { state: 'snowed', warmth: 0, snowT: T.SNOWED_SECONDS });
    mate.y = heightAt(s.map, mate.x, mate.z);
  } else if (lage === 'eingeschneit') Object.assign(mine, { state: 'snowed', warmth: 0, snowT: T.SNOWED_SECONDS });
  else if ((lage === 'muetze' || lage === 'feuer') && mate) {
    leave(mate);
    if (lage === 'feuer') mine.caps = [mate.id];
    else cap(at.x + 0.5, at.z - 1.2);
  } else if (lage === 'eule') leave(mine);
  else if (lage === 'ende') for (const f of foes) leave(f);
  return at;
}
