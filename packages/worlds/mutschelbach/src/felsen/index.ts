/* Die Felsen der Lobbywelt: Formen (`form.ts`), Zuordnung (`ersatz.ts`) und Anmeldung beim Zeichner. */
import { registriereKenneyErzeuger, type KenneyModelData } from '@brett-und-blatt/kenney3d';
import { BufferAttribute, BufferGeometry, Matrix4, MeshStandardMaterial } from 'three';
import { FELS_KIT } from './ersatz';
import { felsNetz, type FelsForm } from './form';

export { mitFelsen } from './ersatz';

const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
const eins = new Matrix4();

function modell(name: string): KenneyModelData {
  const [form, stufe, r, g, b, moos, variante] = name.split('.');
  const netz = felsNetz({ form: form as FelsForm, stufe: Number(stufe), farbe: [Number(r), Number(g), Number(b)], moos: Number(moos) / 100, variante: Number(variante) });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(netz.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(netz.normals, 3));
  geometry.setAttribute('color', new BufferAttribute(netz.colors, 3));
  geometry.userData.fels = true;
  return { parts: [{ geometry, material, matrix: eins }] };
}

registriereKenneyErzeuger(FELS_KIT, modell);
