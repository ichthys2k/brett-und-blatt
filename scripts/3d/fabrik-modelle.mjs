#!/usr/bin/env node
// Baut die eigenen Modelle fürs Aufbauspiel (Etappen D1 bis D4) aus Grundkörpern und schreibt sie als GLB nach
// packages/fabrik/assets/modelle/. Eigene Modelle, CC BY-SA 4.0; Auswahl von Cornelius am 28.12.2026.
// Je Modell ein Netz mit Eckfarben (ein Zeichenaufruf), Maße in Metern, Boden bei y = 0, mittig in x und z.
//   node scripts/3d/fabrik-modelle.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(resolve(ROOT, 'packages/tisch3d/package.json'));
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
// Die ESM-Fassung: dieselbe, die auch die Zusätze darunter laden (require.resolve nennt die CommonJS-Datei).
const T = await load(resolve(dirname(require.resolve('three')), 'three.module.js'));
const { GLTFExporter } = await load('three/addons/exporters/GLTFExporter.js');
const { mergeGeometries } = await load('three/addons/utils/BufferGeometryUtils.js');

// GLTFExporter liest Blobs über den FileReader des Browsers.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = b;
      this.onloadend?.();
    });
  }
};

const M=(col,o={})=>new T.MeshStandardMaterial({color:col,flatShading:true,roughness:.85,...o});
const add=(g,geo,col,x=0,y=0,z=0,o)=>{const m=new T.Mesh(geo,M(col,o));m.position.set(x,y,z);g.add(m);return m};
const box=(g,w,h,d,col,x,y,z)=>add(g,new T.BoxGeometry(w,h,d),col,x,y,z);
const cyl=(g,a,b,h,col,x,y,z,n=10)=>add(g,new T.CylinderGeometry(a,b,h,n),col,x,y,z);
const ico=(g,s,col,x,y,z,o)=>add(g,new T.IcosahedronGeometry(s,0),col,x,y,z,o);
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const beam=(g,a,b,t,col)=>{const A=new T.Vector3(...a),Bv=new T.Vector3(...b),d=Bv.clone().sub(A);const m=box(g,t,t,d.length(),col,0,0,0);m.position.copy(A).add(Bv).multiplyScalar(.5);m.lookAt(Bv);return m};
const HO=0x8a5c38,H2=0xa9764a,D=0x5b3a22,I=0x77736c,S=0x9d9a92,R=0xcdbb8a,ERD=0x8a5a36;
const wheel=(g,x,y,z,r,w=.12,sp=6)=>{const G=new T.Group();g.add(G);G.position.set(x,y,z);add(G,new T.TorusGeometry(r,w*.45,5,14),HO,0,0,0);for(let i=0;i<sp;i++){const s=box(G,r*2,.05,.05,H2,0,0,0);s.rotation.z=i/sp*3.1416}const h=cyl(G,.07,.07,w*1.8,D,0,0,0);h.rotation.x=Math.PI/2;return G};
const bucket=(g,x,y,z,s=1,full=true)=>{cyl(g,.18*s,.13*s,.26*s,H2,x,y,z,8);const t=add(g,new T.TorusGeometry(.17*s,.02*s,4,8),I,x,y+.08*s,z);t.rotation.x=Math.PI/2;if(full)ico(g,.13*s,ERD,x,y+.14*s,z)};
const heap=(g,x,z,s=1,col=ERD)=>{for(let i=0;i<12;i++)ico(g,(.1+rnd()*.14)*s,col,x+(rnd()-.5)*.6*s,.08*s+rnd()*.12*s,z+(rnd()-.5)*.6*s)};

// Fester Zufall, damit jeder Lauf dieselben Dateien schreibt (`seed` wird je Modell zurückgesetzt).
const MODELS = {
  kiepe(g){cyl(g,.45,.3,.85,0xb07c43,0,.43,0,9);for(const y of[.15,.45,.84]){const t=add(g,new T.TorusGeometry(.31+y*.17,.035,5,9),0x7a5230,0,y,0);t.rotation.x=Math.PI/2}for(let i=0;i<9;i++){const a=i/9*6.283;const s=box(g,.05,.86,.03,0x8a5c32,Math.cos(a)*.385,.43,Math.sin(a)*.385);s.lookAt(0,.43,0);}for(let i=0;i<9;i++)ico(g,.13+rnd()*.05,0x9d9a92,(rnd()-.5)*.55,.86+rnd()*.1,(rnd()-.5)*.55);for(const x of[-.2,.2])box(g,.09,.75,.05,0x5b3a22,x,.45,-.47)},
  ofenLehm(g){const d=add(g,new T.SphereGeometry(.75,9,6,0,6.283,0,1.571),0xc07a4e,0,.2,0);cyl(g,.8,.85,.22,0x9c9488,0,.11,0,9);box(g,.42,.36,.2,0x2b1c14,0,.4,.66);box(g,.24,.16,.05,0xffa030,0,.3,.77).material.emissive.set(0xc04000);cyl(g,.13,.17,.45,0xa9633d,0,1.05,-.15)},
  ader(g,kind,col){const rock=(x,y,z,s,sy)=>{const m=ico(g,s,0x97948c,x,y,z);m.scale.y=sy;m.rotation.set(rnd(),rnd()*6,rnd())};rock(0,.35,0,.65,.8);rock(.55,.2,.15,.35,.8);rock(-.5,.18,.25,.3,.8);
  if(kind==0)for(let i=0;i<26;i++){const a=rnd()*6.283,b=rnd()*1.3;ico(g,.075+rnd()*.05,col,Math.cos(a)*Math.cos(b)*.6,.35+Math.sin(b)*.48,Math.sin(a)*Math.cos(b)*.6,{metalness:.3,roughness:.5})}
  if(kind==1){for(const [y,s] of [[.18,.66],[.45,.63],[.68,.48]]){const t=add(g,new T.TorusGeometry(s-.07,.075,4,9),col,0,y,0,{metalness:.3});t.rotation.x=Math.PI/2+(rnd()-.5)*.3;t.rotation.y=(rnd()-.5)*.3}}
  if(kind==2)for(let i=0;i<9;i++){const a=rnd()*6.283,rr=rnd()*.45;const m=add(g,new T.OctahedronGeometry(.13,0),col,Math.cos(a)*rr,.75+rnd()*.12-rr*.4,Math.sin(a)*rr,{metalness:.35,roughness:.35});m.scale.y=2;m.rotation.set((rnd()-.5),rnd(),(rnd()-.5))}},
  tretradkran(g){box(g,1.9,.12,1.1,D,0,.06,0);for(const z of[-.42,.42]){beam(g,[-.5,.1,z],[-.15,2.1,z*.3],.12,HO);beam(g,[.35,.1,z],[-.15,2.1,z*.3],.12,HO)}
  for(const z of[-.24,.24])wheel(g,-.2,.85,z,.68,.1,8);for(let i=0;i<14;i++){const a=i/14*6.283;box(g,.1,.06,.52,H2,-.2+Math.cos(a)*.66,.85+Math.sin(a)*.66,0).rotation.z=a+1.571}
  beam(g,[-.5,1.7,0],[1.45,2.35,0],.12,HO);beam(g,[-.15,2.1,0],[1.45,2.35,0],.03,R);beam(g,[1.45,2.35,0],[1.45,.75,0],.025,R);
  for(const s of[-1,1]){const m=box(g,.3,.34,.4,I,1.45+s*.14,.55,0);m.rotation.z=s*.35;for(let i=0;i<3;i++)box(g,.05,.12,.05,0xbbbbbb,1.45+s*.07,.34,-.12+i*.12)}heap(g,1.45,0,.9)},
  holztrichter(g){const h=1;for(const sx of[-1,1])for(const sz of[-1,1])beam(g,[sx*.55,0,sz*.55],[sx*.42,h,sz*.42],.11,D);for(const sx of[-1,1])beam(g,[sx*.53,.2,-.53],[sx*.47,h*.7,.47],.05,D);
  const f=cyl(g,.85,.3,.7,HO,0,h+.3,0,4);f.rotation.y=Math.PI/4;for(const [y,r] of[[h-.02,.34],[h+.63,.85]]){const t=add(g,new T.TorusGeometry(r,.045,4,4),I,0,y,0);t.rotation.set(Math.PI/2,0,Math.PI/4)}
  for(let i=0;i<14;i++)ico(g,.13+rnd()*.07,S,(rnd()-.5)*.8,h+.66+rnd()*.1,(rnd()-.5)*.8);
  const c=new T.Group();g.add(c);box(c,.34,.05,.9,H2,0,0,0);for(const s of[-1,1])box(c,.05,.16,.9,HO,s*.19,.06,0);for(let i=0;i<4;i++)ico(c,.08,S,(rnd()-.5)*.15,.08,-.3+i*.2);c.position.set(0,h*.62,.62);c.rotation.x=.55;heap(g,0,1.2,.9,S)},
  ochsenschuerfe(g){const ox=(z)=>{box(g,.7,.42,.34,0x9a6b45,.75,.62,z);box(g,.28,.3,.28,0x8a5c38,1.2,.78,z);for(const s of[-1,1]){const h=cyl(g,.01,.04,.22,0xe8e0c8,1.24,.99,z+s*.14,5);h.rotation.x=s*.7}for(const x of[.5,1.0])for(const s of[-1,1])box(g,.1,.42,.1,0x6b4a2c,x,.21,z+s*.11)};ox(-.28);ox(.28);
  box(g,.12,.09,.9,D,1.02,.92,0);beam(g,[1.02,.9,0],[-.35,.35,0],.07,HO);
  box(g,.75,.1,.8,H2,-.75,.16,0);for(const s of[-1,1])box(g,.75,.34,.08,HO,-.75,.32,s*.42);box(g,.08,.34,.8,HO,-1.12,.32,0);box(g,.09,.05,.86,I,-.36,.1,0);
  for(const s of[-1,1])beam(g,[-1.1,.4,s*.35],[-1.6,.95,s*.3],.06,D);heap(g,-.72,0,.8);heap(g,-.1,.1,.4)},
  lederband(g){for(const x of[-1.25,1.25]){const r=cyl(g,.24,.24,.78,H2,x,.55,0,12);r.rotation.x=Math.PI/2;for(const z of[-.46,.46])box(g,.14,.66,.09,D,x,.3,z)}for(const z of[-.46,.46])box(g,2.5,.09,.07,HO,0,.42,z);
  for(const y of[.805,.3])box(g,2.5,.05,.66,0x7a4a2a,0,y,0);for(let i=0;i<12;i++)box(g,.03,.012,.66,0xd8b47a,-1.15+i*.21,.836,0);
  const w=wheel(g,1.25,.55,.62,.36,.1,4);beam(g,[1.25,.55,.68],[1.25,.8,.78],.06,I);for(let i=0;i<14;i++)ico(g,.08+rnd()*.05,[S,ERD,0xcdbb8a][i%3],-1+rnd()*1.9,.89,(rnd()-.5)*.4)},
};

/** Name der Datei → [Bauplan, Argumente, Höhe in Metern]. */
const BUILD = {
  kiepe: ['kiepe', [], 0.8],
  lehmofen: ['ofenLehm', [], 1.6],
  'erzader-bohnerz': ['ader', [0, 0x9a4a2a], 1.1],
  tretradkran: ['tretradkran', [], 4],
  ochsenschuerfe: ['ochsenschuerfe', [], 1.5],
  holztrichter: ['holztrichter', [], 2],
  lederband: ['lederband', [], 0.9],
};

const out = resolve(ROOT, 'packages/fabrik/assets/modelle');
mkdirSync(out, { recursive: true });
for (const [file, [name, args, height]] of Object.entries(BUILD)) {
  seed = 7;
  const group = new T.Group();
  MODELS[name](group, ...args);
  group.updateMatrixWorld(true);
  const geometries = [];
  group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    g.deleteAttribute('uv');
    const { r, g: green, b } = mesh.material.color;
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, green, b], i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    geometries.push(g);
  });
  const merged = mergeGeometries(geometries);
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  const scale = height / (box.max.y - box.min.y);
  merged.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  merged.scale(scale, scale, scale);
  merged.computeVertexNormals();
  const mesh = new T.Mesh(merged, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0 }));
  mesh.name = file;
  const glb = await new GLTFExporter().parseAsync(mesh, { binary: true });
  writeFileSync(resolve(out, `${file}.glb`), Buffer.from(glb));
  console.log(`✓ ${file}.glb ${Math.round(glb.byteLength / 1024)} KB, ${merged.attributes.position.count / 3} Dreiecke`);
}
