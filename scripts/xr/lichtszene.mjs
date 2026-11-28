#!/usr/bin/env node
// Lichtszene für das Backen der Lightmaps (VR-Taverne T1, #908): liest den Raumplan der VR-App
// (apps/xr/src/world.ts, lightmap.ts) und schreibt eine JSON-Beschreibung für Blender – Empfänger
// (Boden, Decke, Wände mit Koordinaten im Lichtatlas), Ersatzkörper der Möbel als Quader und Zylinder,
// und die Lichter. Dann `blender -b -P scripts/xr/licht-backen.py -- <json> <ausgabe.png>`.
//
//   node scripts/xr/lichtszene.mjs <ziel.json>
import { registerHooks } from 'node:module';
import { writeFileSync } from 'node:fs';

// Der App-Code importiert ohne Endung („./world“); Node will bei TypeScript „./world.ts“.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const w = await import('../../apps/xr/src/world.ts');
const lm = await import('../../apps/xr/src/lightmap.ts');
const out = process.argv[2];
if (!out) {
  console.error('Zieldatei fehlt.');
  process.exit(1);
}

const { halfX, halfZ, height } = w.ROOM;

/** Ein Rechteck als Empfänger: vier Ecken (gegen den Uhrzeigersinn von vorn), Normale, Atlas-Koordinaten. */
function quad(corners, normal) {
  return { corners, normal, uv: corners.map((c) => lm.lightmapUV(c, normal)) };
}
const receivers = [
  quad([[-halfX, 0, halfZ], [halfX, 0, halfZ], [halfX, 0, -halfZ], [-halfX, 0, -halfZ]], [0, 1, 0]),
  quad([[-halfX, height, -halfZ], [halfX, height, -halfZ], [halfX, height, halfZ], [-halfX, height, halfZ]], [0, -1, 0]),
  quad([[-halfX, 0, -halfZ], [halfX, 0, -halfZ], [halfX, height, -halfZ], [-halfX, height, -halfZ]], [0, 0, 1]),
  quad([[halfX, 0, halfZ], [-halfX, 0, halfZ], [-halfX, height, halfZ], [halfX, height, halfZ]], [0, 0, -1]),
  quad([[-halfX, 0, halfZ], [-halfX, 0, -halfZ], [-halfX, height, -halfZ], [-halfX, height, halfZ]], [1, 0, 0]),
  quad([[halfX, 0, -halfZ], [halfX, 0, halfZ], [halfX, height, halfZ], [halfX, height, -halfZ]], [-1, 0, 0]),
];

// Ersatzkörper: Mitte, halbe Maße, Drehung um die Hochachse; Zylinder mit Radius und halber Höhe.
const boxes = [];
const cylinders = [];
const fp = w.FIREPLACE;
const fc = w.beforeFireplace(-fp.depth / 2);
// Kaminblock oberhalb der Öffnung und die beiden Pfeiler (die Öffnung bleibt frei, das Feuer scheint heraus).
const side = (s) => w.beforeFireplace(-fp.depth / 2, s);
const pillar = (fp.width - fp.opening.width) / 2;
for (const s of [-1, 1]) {
  const c = side((s * (fp.opening.width + pillar)) / 2);
  boxes.push({ center: [c[0], fp.opening.height / 2, c[2]], half: [pillar / 2, fp.opening.height / 2, fp.depth / 2], yaw: fp.yaw });
}
boxes.push({ center: [fc[0], fp.opening.height + (height - fp.opening.height) / 2, fc[2]], half: [fp.width / 2, (height - fp.opening.height) / 2, fp.depth / 2], yaw: fp.yaw });
const back = w.beforeFireplace(-fp.depth + (fp.depth - fp.opening.depth) / 2);
boxes.push({ center: [back[0], fp.opening.height / 2, back[2]], half: [fp.opening.width / 2, fp.opening.height / 2, (fp.depth - fp.opening.depth) / 2], yaw: fp.yaw });
// Möbel mit Grundfläche
// Möbel stehen auf Beinen bzw. sind nicht ganz kantig: Ersatzkörper 3 cm über dem Boden und etwas
// kleiner, sonst bleiben unter ihnen tiefschwarze Flächen mit harten Kanten.
const LIFT = 0.03;
for (const f of w.FURNISHINGS.filter((x) => x.footprint)) {
  const h = ((f.height ?? 0.5) - LIFT) / 2;
  boxes.push({ center: [f.position[0], f.position[1] + LIFT + h, f.position[2]], half: [f.footprint[0] * 0.85, h, f.footprint[1] * 0.85], yaw: f.yaw });
}
// Tische: Platte und Fuß; Stühle: Sitz und Lehne
for (const t of w.TABLES) {
  cylinders.push({ center: [t.center[0], t.center[1] - t.top / 2, t.center[2]], radius: t.radius, half: t.top / 2 });
  cylinders.push({ center: [t.center[0], LIFT + (t.center[1] - t.top - LIFT) / 2, t.center[2]], radius: 0.09, half: (t.center[1] - t.top - LIFT) / 2 });
}
for (const t of w.SIDE_TABLES) {
  for (const a of t.chairs) {
    const c = w.chairPosition(t, a);
    boxes.push({ center: [c[0], 0.45, c[2]], half: [0.2, 0.02, 0.2], yaw: a });
    if (!t.stools) {
      const bx = c[0] + Math.sin(a) * 0.2;
      const bz = c[2] + Math.cos(a) * 0.2;
      boxes.push({ center: [bx, 0.72, bz], half: [0.2, 0.25, 0.02], yaw: a });
    }
  }
}

// Lichter (Leistung in Watt wie in Blender). Feuer und Kronleuchter leuchten in der App zusätzlich in
// Echtzeit; sie tragen hier nur indirektes Licht bei (Schalter `realtime`).
const fire = w.beforeFireplace(0.15);
const lights = [
  { kind: 'point', at: [fire[0], 0.4, fire[2]], color: [1, 0.55, 0.25], watt: 260, radius: 0.25, realtime: true },
  { kind: 'point', at: [w.CHANDELIER[0], w.CHANDELIER[1] - 0.7, w.CHANDELIER[2]], color: [1, 0.72, 0.42], watt: 120, radius: 0.2, realtime: true },
  ...w.FURNISHINGS.filter((f) => f.model === 'laterne').map((f) => ({ kind: 'point', at: [f.position[0], f.position[1] + 0.28, f.position[2]], color: [1, 0.66, 0.36], watt: 28, radius: 0.08, realtime: false })),
  ...w.WINDOWS.map((win) => {
    const inward = win.wall === 'rechts' ? [-1, 0, 0] : win.wall === 'links' ? [1, 0, 0] : win.wall === 'vorn' ? [0, 0, -1] : [0, 0, 1];
    return { kind: 'area', at: [win.center[0] + inward[0] * 0.05, win.center[1], win.center[2] + inward[2] * 0.05], facing: inward, size: [win.width, win.height], color: [0.55, 0.65, 1], watt: 18, realtime: false };
  }),
];

const scene = { atlas: lm.ATLAS_SIZE, receivers, boxes, cylinders, lights, ambient: [0.02, 0.022, 0.03] };
writeFileSync(out, JSON.stringify(scene, null, 2));
console.log(`✓ Lichtszene ${out}: ${receivers.length} Empfänger, ${boxes.length} Quader, ${cylinders.length} Zylinder, ${lights.length} Lichter`);
