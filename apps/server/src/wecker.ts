/**
 * Wecker für die Veröffentlichungstermine: GitHubs eigener Zeitplan fällt oft aus, deshalb stößt der Spieleserver
 * den Workflow „Veröffentlichungstermin“ halbstündlich an. Ob wirklich etwas fällig ist, entscheidet weiter der Workflow
 * (`scripts/veroeffentlichen-faellig.mjs`); ohne Token oder Ziel geschieht nichts.
 */
export interface WeckerEnv {
  /** Fein eingegrenztes GitHub-Token (nur dieses Repo, „Actions: Read and write“), als Wrangler-Secret. */
  GITHUB_WECKER_TOKEN?: string;
  /** `besitzer/repo`, dessen Workflow angestoßen wird. */
  WECKER_REPO?: string;
  /** Bis zu diesem Zeitpunkt (ISO) ruht der Wecker. */
  WECKER_PAUSE_BIS?: string;
}

export const WECKER_WORKFLOW = 'veroeffentlichen-termin.yml';

export type WeckerResult = 'aus' | 'pause' | 'angestossen' | `fehler ${number}`;

/** Ruht der Wecker gerade? Ein unlesbarer Zeitpunkt zählt als Pause, damit ein Tippfehler nichts auslöst. */
export function weckerPaused(pauseBis: string | undefined, now: number): boolean {
  if (!pauseBis) return false;
  const until = Date.parse(pauseBis);
  return Number.isNaN(until) || now < until;
}

export async function runWecker(env: WeckerEnv, now: number, send: typeof fetch = fetch): Promise<WeckerResult> {
  const token = env.GITHUB_WECKER_TOKEN;
  const repo = env.WECKER_REPO;
  if (!token || !repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return 'aus';
  if (weckerPaused(env.WECKER_PAUSE_BIS, now)) return 'pause';
  const response = await send(`https://api.github.com/repos/${repo}/actions/workflows/${WECKER_WORKFLOW}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'brett-und-blatt-wecker',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main' }),
  });
  return response.status === 204 ? 'angestossen' : `fehler ${response.status}`;
}
