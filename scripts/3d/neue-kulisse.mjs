#!/usr/bin/env node
/**
 * Legt eine neue 3D-Kulisse an (#1498 K3): Ordner `packages/tisch3d/src/kulissen/<id>/` mit Steckbrief und
 * Komponente aus der Vorlage und Eintrag in `BACKDROPS` (`kulissen/registry.ts`). Die Zuordnung zu Tischarten
 * oder Spielen (`zuordnung.json`) bleibt bewusst Handarbeit.
 *
 *   node scripts/3d/neue-kulisse.mjs <id> "<Name>" [tischart …]
 *   node scripts/3d/neue-kulisse.mjs wirtsstube "Wirtsstube" wuerfel karten
 *
 * Danach: Kulisse auf der Schauseite `#/kulissen` ansehen (Dev-Server neu starten), ausbauen nach
 * docs/grafik/kulisse-entwerfen.md.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TABLE_KINDS = ['brett', 'stern', 'gestell', 'wuerfel', 'lege', 'plaetze', 'karten', 'kampf', 'ohne'];

/** Erlaubte Kennung: klein, deutsch umschrieben, mit Bindestrichen (Ordnername). */
export const validId = (id) => /^[a-z][a-z0-9-]{1,30}$/.test(id);

/** Name der Komponente aus der Kennung: `wirtsstube` → `Wirtsstube`, `alter-hafen` → `AlterHafen`. */
export const componentName = (id) =>
  id
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');

/** Bezeichner des Steckbriefs: `alter-hafen` → `alterHafen`. */
export const exportName = (id) => {
  const c = componentName(id);
  return c[0].toLowerCase() + c.slice(1);
};

/** Dateien der neuen Kulisse (Pfad relativ zu `kulissen/<id>/` → Inhalt). */
export function backdropFiles(id, name, kinds) {
  const C = componentName(id);
  const e = exportName(id);
  return {
    [`${C}.tsx`]: `/**
 * Kulisse „${name}“ (#1498, aus der Vorlage \`scripts/3d/neue-kulisse.mjs\`).
 * Anleitung: docs/grafik/kulisse-entwerfen.md. Rechnet in Metern; \`footprint\` ist die Grundfläche des Spiels
 * (frei lassen!), \`worldScale\`/\`yOffset\` gelten für das 3D-Schach, \`vr\` für die leichte VR-Fassung.
 */
import { TableBursts } from '../bausteine/Funken';
import { EveningFireflies } from '../bausteine/Gluehwuermchen';
import type { BackdropCamera, BackdropProps, Footprint } from '../types';

/** Wie weit die Umgebung für große Grundflächen auseinanderrückt (1 = Brett bis 0,34 m Radius). */
export const spread${C} = (footprint: Footprint): number => Math.max(1, footprint.radius / 0.34);

/** Blick und Grenzen fürs Drehen und Zoomen. */
export function camera${C}(footprint: Footprint): BackdropCamera {
  const k = spread${C}(footprint);
  return { polar: 0.8, radius: 1.0 * k, lookY: 0.04, minPolar: 0.3, maxPolar: 1.25, minRadius: 0.5 * k, maxRadius: 1.5 * k };
}

export function ${C}({ spec, footprint, vr = false, worldScale = 1, yOffset = 0 }: BackdropProps) {
  const s = Math.max(0.1, worldScale);
  const env = s * spread${C}(footprint);
  return (
    <>
      {!vr && (
        <>
          <color attach="background" args={['#1d1a16']} />
          <ambientLight intensity={0.45} />
          <directionalLight position={[0.6, 1.4, 0.9]} intensity={1.4} />
        </>
      )}
      {/* Umgebung: wächst mit der Grundfläche */}
      <group position={[0, yOffset, 0]} scale={env}>
        {/* Boden – hier beginnt die eigene Gestaltung */}
        <mesh position={[0, -0.02, 0]} receiveShadow={!vr}>
          <cylinderGeometry args={[0.8, 0.8, 0.03, 48]} />
          <meshStandardMaterial color="#5b4a3a" roughness={0.9} />
        </mesh>
        <EveningFireflies vr={vr} />
      </group>
      {/* Podest und Spiel-Reaktionen im Maßstab des Tischs */}
      <group position={[0, yOffset, 0]} scale={s}>
        <mesh position={[0, -0.004, 0]} receiveShadow={!vr}>
          <boxGeometry args={[footprint.halfWidth * 2 + 0.05, 0.014, footprint.halfDepth * 2 + 0.05]} />
          <meshStandardMaterial color="#3c2a1b" roughness={0.8} />
        </mesh>
        <TableBursts spec={spec} />
      </group>
    </>
  );
}
`,
    'index.ts': `/** Steckbrief der Kulisse „${name}“ (#1498). */
import type { Backdrop } from '../types';
import { ${C}, camera${C} } from './${C}';

export const ${e}: Backdrop = {
  id: '${id}',
  name: '${name.replace(/'/g, "\\'")}',
  description: 'Noch zu beschreiben.',
  kinds: [${kinds.map((k) => `'${k}'`).join(', ')}],
  // Eine VR-Fassung erst eintragen, wenn sie mit \`vr\` leicht genug ist (apps/xr/test/leistung.mjs):
  // vrMaxRadius: 0.34,
  camera: camera${C},
  budget: { pointLights: 2 },
  Component: ${C},
};
`,
  };
}

/** Trägt den Steckbrief in `registry.ts` ein (Import und Liste); gibt den neuen Text zurück. */
export function registerBackdrop(registry, id) {
  const e = exportName(id);
  const imports = [...registry.matchAll(/^import \{ \w+ \} from '\.\/[\w-]+';$/gm)];
  if (imports.length === 0) throw new Error('registry.ts: keine Kulissen-Importe gefunden');
  const last = imports[imports.length - 1];
  const at = last.index + last[0].length;
  let out = `${registry.slice(0, at)}\nimport { ${e} } from './${id}';${registry.slice(at)}`;
  const list = /\[((?:\w+, )*\w+)\]\.map\(\(b\) => \[b\.id, b\]\)/;
  if (!list.test(out)) throw new Error('registry.ts: Liste der Kulissen nicht gefunden');
  out = out.replace(list, (_, items) => `[${items}, ${e}].map((b) => [b.id, b])`);
  return out;
}

function main() {
  const [id, name, ...kinds] = process.argv.slice(2);
  if (!id || !name) {
    console.error('Aufruf: node scripts/3d/neue-kulisse.mjs <id> "<Name>" [tischart …]');
    process.exit(1);
  }
  if (!validId(id)) throw new Error(`Kennung „${id}“: nur Kleinbuchstaben, Ziffern und Bindestriche (Ordnername).`);
  const chosen = kinds.length > 0 ? kinds : ['brett'];
  for (const k of chosen) if (!TABLE_KINDS.includes(k)) throw new Error(`Unbekannte Tischart „${k}“ (erlaubt: ${TABLE_KINDS.join(', ')}).`);
  const root = join(dirname(fileURLToPath(import.meta.url)), '../../packages/tisch3d/src/kulissen');
  const dir = join(root, id);
  if (existsSync(dir)) throw new Error(`Die Kulisse „${id}“ gibt es schon (${dir}).`);
  const registryPath = join(root, 'registry.ts');
  const registry = registerBackdrop(readFileSync(registryPath, 'utf8'), id);
  mkdirSync(dir);
  for (const [file, text] of Object.entries(backdropFiles(id, name, chosen))) writeFileSync(join(dir, file), text);
  writeFileSync(registryPath, registry);
  console.log(`Kulisse „${name}“ angelegt: packages/tisch3d/src/kulissen/${id}/ (in BACKDROPS eingetragen).`);
  console.log('Nächste Schritte: auf #/kulissen ansehen (Dev-Server neu starten), gestalten, dann in zuordnung.json zuordnen.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
