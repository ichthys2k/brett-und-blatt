/** Weitere Kulissen aus den Vorlagen des Kulissenmodus, fest zum Auswählen. */
import type { Backdrop, BackdropProps } from '../types';
import { VORLAGEN } from './bauen';
import { dioramaCamera } from './index';
import { Diorama } from './Diorama';

function ausVorlage(vorlage: string, id: string, name: string, description: string): Backdrop {
  const doc = { ...VORLAGEN.find((v) => v.id === vorlage)!.doc(), id, name };
  return {
    id,
    name,
    description,
    kinds: ['brett', 'stern', 'gestell', 'wuerfel', 'lege', 'plaetze', 'karten', 'kampf'],
    camera: (footprint) => dioramaCamera(footprint, doc),
    budget: { pointLights: 0 },
    Component: (props: BackdropProps) => <Diorama {...props} doc={doc} />,
  };
}

export const oase = ausVorlage('oase', 'oase', 'Wüste mit Oase', 'Sand, Palmen, Kakteen und ein Teich rund um das Brett.');
export const pirateninsel = ausVorlage('insel', 'pirateninsel', 'Pirateninsel', 'Eine Insel im Meer mit Palmen, Piratenschiff, Wachturm und Schatz.');
export const winterwald = ausVorlage('winter', 'winterwald', 'Winterwald', 'Verschneites Land mit Tannen, Teich und fallendem Schnee.');
