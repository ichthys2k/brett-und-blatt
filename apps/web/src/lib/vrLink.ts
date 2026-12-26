/*
 * Verbindungsnummer mit der VR-Brille: je Pass, nur auf diesem Gerät (`SCOPED_KEYS` und `DEVICE_ONLY_KEYS`). Sie reist beim
 * Koppeln verschlüsselt in die Brille und kommt mit den Partien zurück – so landet nichts im falschen Pass.
 */
import { parseVrLink, randomVrLink } from '@brett-und-blatt/online/vr-games';

export const VR_LINK_KEY = 'brett-und-blatt:vr-verbindung';

export function currentVrLink(): string | null {
  try {
    return parseVrLink(window.localStorage.getItem(VR_LINK_KEY));
  } catch {
    return null;
  }
}

/** Die Nummer des aktiven Passes; beim ersten Koppeln neu gewürfelt, danach dieselbe. */
export function ensureVrLink(): string | null {
  const known = currentVrLink();
  if (known) return known;
  const link = randomVrLink();
  try {
    window.localStorage.setItem(VR_LINK_KEY, link);
  } catch {
    return null;
  }
  return link;
}
