/* Einstellungen und erledigte Hinweise je Gerät (kein Pass-Block). */

export interface ArenaSettings {
  /** Taste halten zeigt Reichweite und Form; aus: Fähigkeit geht schon beim Drücken los. */
  aimHelp: boolean;
  /** Kamera folgt der eigenen Figur. */
  follow: boolean;
  /** Kurze Hinweise in den ersten Runden. */
  tips: boolean;
}

export const SETTINGS_KEY = 'brett-und-blatt:arena-einstellungen';
export const TIPS_KEY = 'brett-und-blatt:arena-tipps';
export const DEFAULT_SETTINGS: ArenaSettings = { aimHelp: true, follow: true, tips: true };

export function parseSettings(raw: string | null): ArenaSettings {
  try {
    const v = JSON.parse(raw ?? '{}') as Partial<Record<keyof ArenaSettings, unknown>>;
    const flag = (k: keyof ArenaSettings): boolean => (typeof v?.[k] === 'boolean' ? (v[k] as boolean) : DEFAULT_SETTINGS[k]);
    return { aimHelp: flag('aimHelp'), follow: flag('follow'), tips: flag('tips') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function parseTips(raw: string | null): string[] {
  try {
    const v = JSON.parse(raw ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 40) : [];
  } catch {
    return [];
  }
}

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ohne Speicher gilt die Einstellung nur für diese Sitzung.
  }
};

export const loadSettings = (): ArenaSettings => parseSettings(read(SETTINGS_KEY));
export const saveSettings = (s: ArenaSettings): void => write(SETTINGS_KEY, s);
export const loadTips = (): string[] => parseTips(read(TIPS_KEY));
export const saveTips = (done: readonly string[]): void => write(TIPS_KEY, done);
