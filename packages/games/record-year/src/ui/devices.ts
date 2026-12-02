/*
 * Wiedergabe über Spotify Connect (#1112, Schritt D1): Statt im Browser spielt Spotify das Lied auf
 * einem gewählten Gerät (Lautsprecher, Fernseher, PC, Handy-App). Die Wahl bleibt auf diesem Gerät.
 */

/** Ein Spotify-Gerät, wie `/me/player/devices` es nennt (Typ z. B. Computer, Smartphone, Speaker, TV). */
export interface PlaybackDevice {
  id: string;
  name: string;
  type: string;
}

const DEVICE_KEY = 'bub-plattenjahr:geraet';

function isDevice(value: unknown): value is PlaybackDevice {
  const d = value as PlaybackDevice | null;
  return Boolean(d) && typeof d!.id === 'string' && d!.id.length > 0 && d!.id.length <= 100 && typeof d!.name === 'string' && typeof d!.type === 'string';
}

/** Das gewählte Gerät, oder null für „dieser Browser“ (Web Playback SDK). */
export function chosenDevice(): PlaybackDevice | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(DEVICE_KEY) ?? 'null');
    return isDevice(stored) ? { id: stored.id, name: stored.name.slice(0, 100), type: stored.type.slice(0, 40) } : null;
  } catch {
    return null;
  }
}

export function saveDevice(device: PlaybackDevice | null): void {
  try {
    if (device) localStorage.setItem(DEVICE_KEY, JSON.stringify({ id: device.id, name: device.name, type: device.type }));
    else localStorage.removeItem(DEVICE_KEY);
  } catch {
    /* ohne Speicher gilt die Wahl bis zum Neuladen nicht */
  }
}

/** Zeigt das Gerät Titel und Cover an? Bei der Spotify-App auf Handy oder Tablet ja. */
export const showsTitle = (device: PlaybackDevice | null) => Boolean(device) && /smartphone|tablet/i.test(device!.type);

const TYPE_LABEL: Record<string, string> = { computer: 'PC', smartphone: 'Handy', tablet: 'Tablet', speaker: 'Lautsprecher', tv: 'Fernseher', castaudio: 'Lautsprecher', castvideo: 'Fernseher', avr: 'Verstärker', stb: 'Fernseher', audiodongle: 'Lautsprecher', gameconsole: 'Konsole', automobile: 'Auto' };
export const deviceLabel = (device: PlaybackDevice) => `${device.name} (${TYPE_LABEL[device.type.toLowerCase()] ?? device.type})`;

/**
 * Auswahl für die Einrichtung: „Dieser Browser“, die gefundenen Geräte und das gespeicherte, auch
 * wenn Spotify es gerade nicht meldet (ruhende Geräte fehlen oft in der Liste).
 */
export function deviceChoices(found: readonly PlaybackDevice[], saved: PlaybackDevice | null): { value: string; label: string }[] {
  const list = [...found];
  if (saved && !list.some((d) => d.id === saved.id)) list.push(saved);
  return [{ value: '', label: 'Dieser Browser' }, ...list.map((d) => ({ value: d.id, label: found.some((f) => f.id === d.id) ? deviceLabel(d) : `${deviceLabel(d)} – zuletzt gewählt` }))];
}
