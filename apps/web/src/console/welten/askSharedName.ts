import { askText } from '@brett-und-blatt/ui';
import { profileName } from '../../lib/sharedWorlds';

/** Unter welchem Namen die anderen einen sehen; `null`: abgebrochen. */
export async function askSharedName(): Promise<string | null> {
  return profileName() || (await askText({ title: 'Wie heißt du?', text: 'Diesen Namen sehen alle in der geteilten Welt.' }))?.trim() || null;
}
