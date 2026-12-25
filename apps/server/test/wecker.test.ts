import { describe, expect, it } from 'vitest';
import { runWecker, weckerPaused, WECKER_WORKFLOW } from '../src/wecker';

const now = Date.parse('2026-12-26T15:07:00Z');

describe('Wecker für die Veröffentlichungstermine', () => {
  it('ruht ohne Token oder Ziel', async () => {
    const send = (() => Promise.reject(new Error('kein Aufruf erwartet'))) as unknown as typeof fetch;
    expect(await runWecker({}, now, send)).toBe('aus');
    expect(await runWecker({ GITHUB_WECKER_TOKEN: 't' }, now, send)).toBe('aus');
    expect(await runWecker({ GITHUB_WECKER_TOKEN: 't', WECKER_REPO: 'kein repo' }, now, send)).toBe('aus');
  });

  it('ruht bis zum Ende der Pause, auch bei unlesbarem Zeitpunkt', async () => {
    const send = (() => Promise.reject(new Error('kein Aufruf erwartet'))) as unknown as typeof fetch;
    const env = { GITHUB_WECKER_TOKEN: 't', WECKER_REPO: 'a/b' };
    expect(await runWecker({ ...env, WECKER_PAUSE_BIS: '2026-12-27T00:00:00+01:00' }, now, send)).toBe('pause');
    expect(await runWecker({ ...env, WECKER_PAUSE_BIS: 'morgen' }, now, send)).toBe('pause');
    expect(weckerPaused('2026-12-27T00:00:00+01:00', Date.parse('2026-12-26T23:00:00Z'))).toBe(false);
    expect(weckerPaused(undefined, now)).toBe(false);
  });

  it('stößt den Workflow auf main an und meldet Fehler mit Status', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const send = ((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(new Response(null, { status: calls.length === 1 ? 204 : 403 }));
    }) as unknown as typeof fetch;
    const env = { GITHUB_WECKER_TOKEN: 'geheim', WECKER_REPO: 'a/b' };
    expect(await runWecker(env, now, send)).toBe('angestossen');
    expect(calls[0]!.url).toBe(`https://api.github.com/repos/a/b/actions/workflows/${WECKER_WORKFLOW}/dispatches`);
    expect(calls[0]!.init.body).toBe('{"ref":"main"}');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer geheim');
    expect(await runWecker(env, now, send)).toBe('fehler 403');
  });
});
