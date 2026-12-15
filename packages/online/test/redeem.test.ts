import { describe, expect, it } from 'vitest';
import { makeTokenCode, REDEEM_MAX_MINUTES, claimHash, decideRedeem, makeRedeemCode, parseRedeemCode, validClaim, validRedeemKey, verifyRedeemCode } from '../src';

// Nur ein Testschlüssel (Bytes 0x00 bis 0x1f) – kein echter Schlüssel gehört ins Repo.
const TEST_KEY = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
const OTHER_KEY = 'ff'.repeat(32);
// Bekannte Antwort, unabhängig mit Pythons hmac-Modul berechnet (scripts/hausauftraege/einloese_code.py).
const KNOWN = 'b1.30.0123456789abcdef.3325504923b3ded825047fcc0e5cebc7';

describe('Backzeit-Gutscheine: Form', () => {
  it('liest einen Code und ganze Links', () => {
    expect(parseRedeemCode(KNOWN)).toMatchObject({ minutes: 30, id: '0123456789abcdef', signed: 'b1.30.0123456789abcdef' });
    expect(parseRedeemCode(`https://spiele.lipponer.de/#/einloesen/${KNOWN}`)?.minutes).toBe(30);
    expect(parseRedeemCode(`  ${KNOWN.toUpperCase()} `)?.id).toBe('0123456789abcdef');
  });

  it('lehnt falsche Formen ab', () => {
    for (const bad of ['', 'hallo', 'b1.0.0123456789abcdef.3325504923b3ded825047fcc0e5cebc7', 'b1.030.0123456789abcdef.3325504923b3ded825047fcc0e5cebc7', `b1.${REDEEM_MAX_MINUTES + 1}.0123456789abcdef.3325504923b3ded825047fcc0e5cebc7`, 'b2.30.0123456789abcdef.3325504923b3ded825047fcc0e5cebc7', 'b1.30.0123456789abcde.3325504923b3ded825047fcc0e5cebc7', 'b1.30.0123456789abcdef.3325504923b3ded825047fcc0e5cebc', '%E0%A4%A']) {
      expect(parseRedeemCode(bad), bad).toBeNull();
    }
  });

  it('prüft Schlüssel und Quittungen', () => {
    expect(validRedeemKey(TEST_KEY)).toBe(true);
    expect(validRedeemKey('abc')).toBe(false);
    expect(validRedeemKey(undefined)).toBe(false);
    expect(validClaim('0'.repeat(32))).toBe(true);
    expect(validClaim('xyz')).toBe(false);
  });
});

describe('Backzeit-Gutscheine: Unterschrift', () => {
  it('stimmt mit der bekannten Antwort überein', async () => {
    expect(await makeRedeemCode(TEST_KEY, 30, '0123456789abcdef')).toBe(KNOWN);
    expect(await verifyRedeemCode(parseRedeemCode(KNOWN)!, TEST_KEY)).toBe(true);
  });

  it('erkennt Fälschungen: andere Minuten, andere Kennung, anderer Schlüssel', async () => {
    const [, , id, mac] = KNOWN.split('.');
    expect(await verifyRedeemCode(parseRedeemCode(`b1.60.${id}.${mac}`)!, TEST_KEY)).toBe(false);
    expect(await verifyRedeemCode(parseRedeemCode(`b1.30.fedcba9876543210.${mac}`)!, TEST_KEY)).toBe(false);
    expect(await verifyRedeemCode(parseRedeemCode(KNOWN)!, OTHER_KEY)).toBe(false);
    expect(await verifyRedeemCode(parseRedeemCode(KNOWN)!, 'kaputt')).toBe(false);
  });

  it('erzeugt nur erlaubte Codes', async () => {
    await expect(makeRedeemCode(TEST_KEY, 0, '0123456789abcdef')).rejects.toThrow();
    await expect(makeRedeemCode(TEST_KEY, REDEEM_MAX_MINUTES + 1, '0123456789abcdef')).rejects.toThrow();
    await expect(makeRedeemCode(TEST_KEY, 10, 'xyz')).rejects.toThrow();
  });
});

describe('Backzeit-Gutscheine: nur einmal einlösen', () => {
  it('neu → ok, gleiche Quittung → again, andere Quittung → used', async () => {
    const mine = await claimHash('a'.repeat(32));
    const theirs = await claimHash('b'.repeat(32));
    expect(decideRedeem(undefined, mine)).toBe('ok');
    const entry = { at: 1, claim: mine };
    expect(decideRedeem(entry, mine)).toBe('again');
    expect(decideRedeem(entry, theirs)).toBe('used');
  });
});

// Node-Bausteine ohne @types/node (wie in tests/xr-licht.test.ts).
type Spawned = { status: number | null; stdout: string; stderr: string };
const proc = (globalThis as unknown as { process: { getBuiltinModule(name: string): unknown } }).process;
const { spawnSync: spawnRaw } = proc.getBuiltinModule('node:child_process') as { spawnSync(cmd: string, args: string[], options: { encoding: 'utf8' }): Spawned };
const spawnSync = (cmd: string, args: string[], _options?: unknown): Spawned => spawnRaw(cmd, args, { encoding: 'utf8' });
const { mkdtempSync, rmSync, writeFileSync } = proc.getBuiltinModule('node:fs') as { mkdtempSync(prefix: string): string; rmSync(path: string, options: { recursive: true; force: true }): void; writeFileSync(path: string, data: string): void };
const { tmpdir } = proc.getBuiltinModule('node:os') as { tmpdir(): string };
const join = (...parts: string[]) => parts.join('/');

// Das Referenzskript für Home Assistant muss Codes erzeugen, die der Server annimmt.
const python = (() => {
  try {
    return spawnSync('python3', ['--version']).status === 0;
  } catch {
    return false;
  }
})();
describe.skipIf(!python)('Referenzskript für Home Assistant (Python)', () => {
  const script = new URL('../../../scripts/hausauftraege/einloese_code.py', import.meta.url).pathname;

  it('erzeugt einen Link mit gültigem, frischem Code', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bub-backzeit-'));
    try {
      const keyFile = join(dir, 'schluessel');
      writeFileSync(keyFile, `${TEST_KEY}\n`);
      const run = spawnSync('python3', [script, '25', '--schluessel-datei', keyFile, '--basis', 'https://beispiel.invalid/'], { encoding: 'utf8' });
      expect(run.status, run.stderr).toBe(0);
      const link = run.stdout.trim();
      expect(link.startsWith('https://beispiel.invalid/#/einloesen/b1.25.')).toBe(true);
      const code = parseRedeemCode(link);
      expect(code?.minutes).toBe(25);
      expect(await verifyRedeemCode(code!, TEST_KEY)).toBe(true);
      expect(await verifyRedeemCode(code!, OTHER_KEY)).toBe(false);
      // Zwei Aufrufe ergeben zwei verschiedene Kennungen.
      const again = spawnSync('python3', [script, '25', '--schluessel-datei', keyFile, '--nur-code'], { encoding: 'utf8' });
      expect(parseRedeemCode(again.stdout)?.id).not.toBe(code!.id);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('wirft in den Briefkasten ein und meldet Ablehnungen mit Exit-Code 2', async () => {
    type Req = { url?: string; on(event: string, cb: (chunk?: unknown) => void): void };
    type Res = { writeHead(status: number, headers: Record<string, string>): void; end(body: string): void };
    type Server = { listen(port: number, host: string, cb: () => void): void; address(): { port: number }; close(): void };
    const http = proc.getBuiltinModule('node:http') as { createServer(handler: (req: Req, res: Res) => void): Server };
    const { execFile } = proc.getBuiltinModule('node:child_process') as { execFile(cmd: string, args: string[], cb: (err: { code?: number } | null, stdout: string, stderr: string) => void): void };
    const run = (args: string[]) => new Promise<{ code: number; stdout: string }>((resolve) => execFile('python3', [script, ...args], (err, stdout) => resolve({ code: err?.code ?? 0, stdout })));
    const seen: { url?: string; body?: string }[] = [];
    let accept = true;
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += String(chunk)));
      req.on('end', () => {
        seen.push({ url: req.url, body });
        res.writeHead(accept ? 200 : 409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(accept ? { ok: true, open: 1, bound: true } : { ok: false, error: 'full' }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const dir = mkdtempSync(join(tmpdir(), 'bub-backzeit-'));
    try {
      const keyFile = join(dir, 'schluessel');
      writeFileSync(keyFile, TEST_KEY);
      const box = 'ab'.repeat(16);
      const base = ['--schluessel-datei', keyFile, '--briefkasten', box, '--server', `http://127.0.0.1:${server.address().port}`];
      const ok = await run(['15', ...base]);
      expect(ok.code).toBe(0);
      const code = parseRedeemCode(ok.stdout)!;
      expect(seen[0]?.url).toBe(`/briefkasten/${box}/einwerfen`);
      expect(JSON.parse(seen[0]?.body ?? '')).toEqual({ code: `${code.signed}.${code.mac}` });
      accept = false;
      const refused = await run(['15', ...base]);
      expect(refused.code).toBe(2);
      // Der Link kommt trotzdem, damit Home Assistant auf den QR-Code ausweichen kann.
      expect(parseRedeemCode(refused.stdout)?.minutes).toBe(15);
      const fresh = await run(['--neue-briefkasten-kennung', '--basis', 'https://beispiel.invalid/']);
      const [id, link] = fresh.stdout.trim().split('\n');
      expect(id).toMatch(/^[0-9a-f]{32}$/);
      expect(link).toBe(`https://beispiel.invalid/#/verbinden/${id}`);
    } finally {
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('bricht ohne gültigen Schlüssel und bei zu vielen Minuten ab', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bub-backzeit-'));
    try {
      const keyFile = join(dir, 'schluessel');
      writeFileSync(keyFile, 'zu-kurz');
      expect(spawnSync('python3', [script, '10', '--schluessel-datei', keyFile]).status).toBe(1);
      writeFileSync(keyFile, TEST_KEY);
      expect(spawnSync('python3', [script, String(REDEEM_MAX_MINUTES + 1), '--schluessel-datei', keyFile]).status).toBe(1);
      expect(spawnSync('python3', [script, '10', '--schluessel-datei', join(dir, 'fehlt')]).status).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Wertmarken für den Figuren-Laden', () => {
  it('liest eine Wertmarke, prüft ihre Unterschrift und trennt sie von Backzeit-Gutscheinen', async () => {
    const code = await makeTokenCode(TEST_KEY, 2, '0123456789abcdef');
    const parsed = parseRedeemCode(code)!;
    expect(parsed).toMatchObject({ version: 'w1', tier: 2, minutes: 0, id: '0123456789abcdef' });
    expect(await verifyRedeemCode(parsed, TEST_KEY)).toBe(true);
    expect(await verifyRedeemCode(parsed, OTHER_KEY)).toBe(false);
    // Stufe verändern bricht die Unterschrift; dieselbe Unterschrift gilt nicht als Backzeit-Gutschein.
    expect(await verifyRedeemCode(parseRedeemCode(code.replace('w1.2.', 'w1.3.'))!, TEST_KEY)).toBe(false);
    expect(parseRedeemCode(code.replace('w1.2.', 'b1.30.'))?.tier).toBeUndefined();
    expect(await verifyRedeemCode(parseRedeemCode(code.replace('w1.2.', 'b1.30.'))!, TEST_KEY)).toBe(false);
  });
  it('stimmt mit dem Referenzskript für Home Assistant überein', async () => {
    // Mit Pythons hmac-Modul berechnet (scripts/hausauftraege/einloese_code.py --wertmarke).
    const known = 'w1.2.0123456789abcdef.957e0d6bc31558cff2b2fdfda87b8614';
    expect(await makeTokenCode(TEST_KEY, 2, '0123456789abcdef')).toBe(known);
  });
  it('lehnt Stufen außerhalb von 1 bis 3 ab', async () => {
    expect(parseRedeemCode('w1.4.0123456789abcdef.' + '0'.repeat(32))).toBeNull();
    await expect(makeTokenCode(TEST_KEY, 4 as 1, '0123456789abcdef')).rejects.toThrow();
  });
});
