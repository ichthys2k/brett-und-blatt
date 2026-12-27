import { FZ_PLAYABLE } from './maps';
import { fzSaying } from './sayings';
import type { FzAction } from './types';

const id = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9_-]{1,20}$/.test(v);

/** Aktion aus einer Nachricht: nur bekannte Felder, sonst null. */
export function cleanAction(raw: unknown): FzAction | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const a = raw as Record<string, unknown>;
  switch (a.act) {
    case 'enter':
    case 'quit':
    case 'start':
    case 'stop':
    case 'pickup':
    case 'escape':
    case 'power':
    case 'sneak':
      return { act: a.act };
    case 'touch':
    case 'card':
    case 'lantern':
      return id(a.target) ? { act: a.act, target: a.target } : null;
    case 'map':
      return FZ_PLAYABLE.some((m) => m.id === a.map) ? { act: 'map', map: a.map as string } : null;
    case 'addBot':
      return a.level === 'easy' || a.level === 'medium' || a.level === 'hard' ? { act: 'addBot', level: a.level } : null;
    case 'removeBot':
      return id(a.bot) ? { act: 'removeBot', bot: a.bot } : null;
    case 'say':
      return typeof a.say === 'number' && fzSaying(a.say) ? { act: 'say', say: a.say } : null;
    case 'quiet':
      return typeof a.on === 'boolean' ? { act: 'quiet', on: a.on } : null;
    case 'seal':
      return id(a.seal) ? { act: 'seal', seal: a.seal } : null;
    case 'guess':
      return Array.isArray(a.targets) && a.targets.length <= 2 && a.targets.every(id) ? { act: 'guess', targets: [...a.targets] } : null;
    default:
      return null;
  }
}
