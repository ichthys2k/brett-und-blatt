import { FEATURES, type Feature } from '@brett-und-blatt/online';
import { KnsInfoRow } from '@brett-und-blatt/ui';

/**
 * Hinweis an der Stelle einer freigabepflichtigen Schulfunktion (#1359), solange ihr Schalter aus ist. Steht nur dort, wo eine
 * Leitung oder Lehrkraft die Funktion sonst einschalten würde; Mitglieder sehen gar nichts.
 */
export function FeatureOffRow({ feature }: { feature: Feature }) {
  return <KnsInfoRow label="Noch nicht freigeschaltet" hint={`${FEATURES[feature].label}: Dafür fehlt noch die Datenschutz-Freigabe für Schulen. Bis dahin ist es auf Brett & Blatt ausgeschaltet.`} value="🔒" />;
}
