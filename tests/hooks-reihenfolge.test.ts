/**
 * Kein React-Hook hinter einer frühen Rückgabe: Sonst stürzt die Seite ab, sobald eine Komponente beim nächsten
 * Zeichnen weiterläuft („Rendered more hooks than during the previous render“, so im Turm der Eule).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'vite';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Rückgabe hängt an einer Eigenschaft des Geräts, die sich während der Seite nicht ändert. */
const ALLOWED = new Set(['apps/web/src/console/rumpelpfad/ConsoleRumpel.tsx']);

type Node = { type: string; start: number; [key: string]: unknown };

const isFunction = (node: Node) => /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type);
const children = (node: Node): Node[] =>
  Object.values(node)
    .flat()
    .filter((value): value is Node => typeof (value as Node | null)?.type === 'string');
const returns = (node: Node): boolean => node.type === 'ReturnStatement' || (!isFunction(node) && children(node).some(returns));

function lateHooks(file: string): string[] {
  const code = readFileSync(join(root, file), 'utf8');
  const found: string[] = [];
  const visit = (node: Node) => {
    const body = node.body as Node | undefined;
    if (isFunction(node) && body?.type === 'BlockStatement') {
      let returned = false;
      const walk = (inner: Node) => {
        if (isFunction(inner)) return;
        const callee = inner.callee as (Node & { name?: string }) | undefined;
        if (returned && inner.type === 'CallExpression' && callee?.type === 'Identifier' && /^use[A-Z]/.test(callee.name!)) {
          found.push(`${file}:${code.slice(0, inner.start).split('\n').length} ${callee.name}`);
        }
        children(inner).forEach(walk);
      };
      for (const statement of body.body as Node[]) {
        walk(statement);
        returned ||= returns(statement);
      }
    }
    children(node).forEach(visit);
  };
  visit(parseAst(code, { lang: 'tsx' }) as unknown as Node);
  return found;
}

const sources = (dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'test') return [];
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? sources(path) : path.endsWith('.tsx') ? [path] : [];
  });

describe('Reihenfolge der React-Hooks', () => {
  it('kein Hook steht hinter einer frühen Rückgabe', () => {
    const files = [...sources('apps'), ...sources('packages')].filter((file) => !ALLOWED.has(file));
    expect(files.length).toBeGreaterThan(100);
    expect(files.flatMap(lateHooks)).toEqual([]);
  }, 60_000);
});
