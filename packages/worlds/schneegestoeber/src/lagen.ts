import type { KitId } from './bau/saetze';
import { turned } from './bau/teile';
import { areaOf, blockedAt, buildingsOf, clampTo, floorAt, heightAt, inArea, roofAt, slopeAt, treesOf } from './map';
import * as T from './tuning';
import type { Figure, RoundState, Vec2 } from './types';

/*
 * Testlagen: stellen in einer laufenden Runde gezielt eine Lage her (Fangen, Auftauen, Rückkehr, Eule, Rundenende), damit
 * Proben und Bildschirmfotos nicht auf den Zufall warten müssen. Nur über `window.__schneegestoeber.lage(…)` und in Tests.
 */

export const LAGEN = ['fangen', 'treffer', 'eingeschneit', 'auftauen', 'muetze', 'feuer', 'eule', 'ende', 'strasse', 'haus', 'oben', 'scheune', 'turm', 'ruine', 'bergfried', 'hoehle', 'eingang', 'wasserfall', 'wald', 'feld'] as const;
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
};

/** Stelle einer Schauplatz-Lage auf der Karte; `null`, wenn die Karte den Ort nicht hat. */
function sceneSpot(s: RoundState, lage: Lage): (Vec2 & { y?: number }) | null {
  if (lage === 'wald') {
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

const free = (s: RoundState, p: Vec2): boolean => inArea(s.area, p, 5) && !blockedAt(s.map, s.walls, p.x, p.z, 1) && roofAt(s.map, p.x, p.z, 1) === null && slopeAt(s.map, p.x, p.z).steep < 0.35;

/** Nächster freier Platz um `p`. */
function near(s: RoundState, p: Vec2): Vec2 {
  for (let i = 0; i < 400; i += 1) {
    const r = i * 0.15;
    const q = { x: p.x + Math.cos(i * 2.4) * r, z: p.z + Math.sin(i * 2.4) * r };
    if (free(s, q)) return q;
  }
  return p;
}

function put(s: RoundState, f: Figure, p: Vec2 & { y?: number }, yaw = 0): void {
  Object.assign(f, {
    state: 'up', x: p.x, z: p.z, y: p.y ?? heightAt(s.map, p.x, p.z), yaw, warmth: T.MAX_WARMTH, clothing: 0, glide: null, thaw: null, using: null, snowT: 0, coldT: 0,
    cooldown: 0, catchT: 0, catchCooldown: 0, slowT: 0, springT: 0, redeemT: 0, packT: 0, shield: -1, caps: [], balls: Math.max(f.balls, T.START_BALLS),
  } satisfies Partial<Figure>);
}

/** Stellt die Lage um die Figur `me` her und gibt ihren Ort zurück. Braucht außer bei `fangen` und `treffer` ein Squad ab zwei. */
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
  const spot = sceneSpot(s, lage);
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
