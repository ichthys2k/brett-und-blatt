#!/usr/bin/env node
// Rollflächen des Minigolf-Parks (#2112): liest die Dreiecke der benutzten Teile aus Kenneys Minigolf-Kit (CC0, Repo
// ichthys2k/brett-und-blatt-kenney) und legt sie gerundet als `packages/worlds/mutschelbach/src/golf/netze.json` ab.
// Der Ball rollt damit genau auf dem, was man sieht, und Rechnung und Tests brauchen das Kenney-Repo nicht.
//
//   KENNEY_DIR=<geklontes Kenney-Repo> node scripts/3d/minigolf-netze.mjs [modell …]
//
// Ohne Namen kommen alle Modelle des Kits, die `kits.json` nennt und die eine Bahn bilden. Je Modell: `v` Ecken als
// ganze Zehntausendstel, `f` Dreiecke (Eckennummern), `m` je Dreieck `0` Filz oder `1` Holz/Stein. Bewegte Knoten
// (`blades` der Windmühle) stehen als eigenes Modell `<name>.blades` samt Drehpunkt `o`.
import { NodeIO } from '@gltf-transform/core';
import { KHRTextureTransform } from '@gltf-transform/extensions';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const KIT = join(process.env.KENNEY_DIR ?? join(ROOT, '..', 'brett-und-blatt-kenney'), 'kits/minigolf-kit');
const ZIEL = join(ROOT, 'packages/worlds/mutschelbach/src/golf/netze.json');
const OHNE_NETZ = /^(ball|club|flag|support|structure)/;

/** Farbtafel (PNG mit Palette, 8 Bit) als Funktion (u, v) → RGB. */
function farbtafel(datei) {
  const b = readFileSync(datei);
  let i = 8;
  let w = 0;
  let h = 0;
  let palette = null;
  const daten = [];
  while (i < b.length) {
    const n = b.readUInt32BE(i);
    const typ = b.toString('latin1', i + 4, i + 8);
    const d = b.subarray(i + 8, i + 8 + n);
    if (typ === 'IHDR') [w, h] = [d.readUInt32BE(0), d.readUInt32BE(4)];
    if (typ === 'PLTE') palette = d;
    if (typ === 'IDAT') daten.push(d);
    i += 12 + n;
  }
  const roh = inflateSync(Buffer.concat(daten));
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const art = roh[y * (w + 1)];
    for (let x = 0; x < w; x += 1) {
      const a = x > 0 ? px[y * w + x - 1] : 0;
      const o = y > 0 ? px[(y - 1) * w + x] : 0;
      const c = x > 0 && y > 0 ? px[(y - 1) * w + x - 1] : 0;
      const p = a + o - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - o);
      const pc = Math.abs(p - c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? o : c;
      px[y * w + x] = (roh[y * (w + 1) + 1 + x] + [0, a, o, (a + o) >> 1, paeth][art]) & 255;
    }
  }
  return (u, v) => {
    const k = px[Math.min(h - 1, Math.floor((v - Math.floor(v)) * h)) * w + Math.min(w - 1, Math.floor((u - Math.floor(u)) * w))] * 3;
    return [palette[k], palette[k + 1], palette[k + 2]];
  };
}

const farbe = farbtafel(join(KIT, 'Textures/colormap.png'));

function anfuegen(netz, knoten, name) {
  const m = knoten.getWorldMatrix();
  for (const prim of knoten.getMesh()?.listPrimitives() ?? []) {
    const pos = prim.getAttribute('POSITION');
    const uv = prim.getAttribute('TEXCOORD_0');
    const idx = prim.getIndices();
    const ecke = (n) => {
      const p = pos.getElement(n, []);
      const q = [0, 1, 2].map((r) => Math.round((m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]) * 1e4) || 0);
      const key = q.join();
      if (!netz.nr.has(key)) {
        netz.nr.set(key, netz.v.length / 3);
        netz.v.push(...q);
      }
      return netz.nr.get(key);
    };
    for (let k = 0; k < idx.getCount(); k += 3) {
      const n = [0, 1, 2].map((d) => idx.getScalar(k + d));
      const [a, b, c] = n.map(ecke);
      if (a === b || b === c || a === c) continue;
      // Der Boden der Kenney-Löcher ist flacher als der Ball: weglassen, damit er ganz hineinfällt.
      const y = netz.v[a * 3 + 1];
      if (/^hole-/.test(name) && [a, b, c].every((e) => netz.v[e * 3 + 1] === y && Math.hypot(netz.v[e * 3], netz.v[e * 3 + 2]) < 700) && y < 600) continue;
      const [u, v] = [0, 1].map((d) => n.reduce((s, x) => s + uv.getElement(x, [])[d], 0) / 3);
      const [r, g] = farbe(u, v);
      netz.f.push(a, b, c);
      netz.m += g > r ? '0' : '1';
    }
  }
}

const kits = JSON.parse(readFileSync(join(ROOT, 'packages/kenney3d/src/kits.json'), 'utf8')).kits;
const namen = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(kits['minigolf-kit'].models).filter((n) => !OHNE_NETZ.test(n));
const io = new NodeIO().registerExtensions([KHRTextureTransform]);
const aus = {};
for (const name of namen.sort()) {
  const doc = await io.read(join(KIT, `${name}.glb`));
  const teile = { [name]: { v: [], f: [], m: '', nr: new Map() } };
  doc.getRoot().getDefaultScene().traverse((knoten) => {
    if (!knoten.getMesh()) return;
    if (knoten.getName() !== 'blades') return anfuegen(teile[name], knoten, name);
    const t = knoten.getWorldMatrix();
    teile[`${name}.blades`] = { v: [], f: [], m: '', nr: new Map(), o: [t[12], t[13], t[14]].map((x) => Math.round(x * 1e4)) };
    anfuegen(teile[`${name}.blades`], knoten, name);
  });
  for (const [n, { nr: _nr, ...netz }] of Object.entries(teile)) aus[n] = netz;
}
const text = `{\n${Object.entries(aus).map(([n, netz]) => `  ${JSON.stringify(n)}: ${JSON.stringify(netz)}`).join(',\n')}\n}\n`;
writeFileSync(process.env.NETZE_ZIEL ?? ZIEL, text);
console.log(`${Object.keys(aus).length} Netze, ${Math.round(text.length / 1024)} KB`);
