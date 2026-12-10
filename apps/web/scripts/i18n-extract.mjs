// apps/web/scripts/i18n-extract.mjs
//
// Lists the English text the interface can show, and (with --missing) which of it has no Bangla yet.
//
//   pnpm --filter @erp/web i18n:missing        text with no translation
//   pnpm --filter @erp/web i18n:extract        every piece of text, as JSON on standard output
//
// It reads the source files, so it finds text a screen shows only after some click or error. It
// looks at JSX text, text-like attributes, string literals that read as words, and sentences built
// with `${…}` or `{value}` in the middle (written as {0}, {1} … the way the dictionary writes them).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const ROOTS = [
  { dir: join(repo, 'apps/web/src'), skip: /\/test\/|\.test\.|\.spec\.|\.d\.ts$|\/lib\/i18n\// },
  { dir: join(repo, 'packages/contracts/src'), skip: /\.test\.|\.d\.ts$/ },
];
const API_ERRORS = {
  dir: join(repo, 'apps/api/src'),
  skip: /\.test\.|\.spec\.|\.d\.ts$|\/test\//,
};

function walk(dir, skip, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, skip, out);
    else if (/\.tsx?$/.test(name) && !skip.test(path)) out.push(path);
  }
  return out;
}

const normalise = (text) => text.replace(/\s+/g, ' ').trim();

function looksHuman(text) {
  if (text.length < 2 || text.length > 260) return false;
  if (!/[A-Za-z]/.test(text)) return false;
  if (/^[a-z0-9_.\-:/#@*?&=%]+$/.test(text)) return false;
  if (/^[A-Z0-9]+(_[A-Z0-9]+)+$/.test(text)) return false;
  if (/^[a-z]+([A-Z][a-z0-9]+)+$/.test(text)) return false;
  if (/^(GET|POST|PUT|PATCH|DELETE) \//.test(text)) return false;
  if (/^https?:|^\.{0,2}\//.test(text)) return false;
  if (
    /\b(flex|grid|px-|py-|mx-|my-|text-|bg-|border|rounded|gap-|items-|justify-|min-w|max-w|size-|h-|w-)\S*/.test(
      text,
    ) &&
    !/[.!?]$/.test(text) &&
    !/ [A-Z]/.test(text)
  )
    return false;
  if (/[<>;=]/.test(text.replace(/\{\d+\}/g, ''))) return false;
  if (/[{}]/.test(text.replace(/\{\d+\}/g, ''))) return false;
  return /^[A-Z0-9(₹'"“]/.test(text);
}

const SKIPPED_ATTRIBUTES =
  /^(className|class|key|id|type|name|to|href|role|htmlFor|data-.*|testId|variant|size|tone|icon|align|width|autoComplete|inputMode|method|target|rel|value|path|accept|style|d|viewBox|fill|stroke)$/;

function collect(file, found) {
  const source = readFileSync(file, 'utf8');
  const tree = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const add = (text, kind) => {
    const clean = normalise(text);
    if (!looksHuman(clean)) return;
    const entry = found.get(clean) ?? { files: new Set(), kinds: new Set() };
    entry.files.add(file.replace(`${repo}/`, ''));
    entry.kinds.add(kind);
    found.set(clean, entry);
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isJsxAttribute(node) && SKIPPED_ATTRIBUTES.test(node.name.getText())) return;
    if (ts.isJsxText(node)) add(node.getText(), 'jsx');
    else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
      add(node.text, 'string');
    else if (ts.isTemplateExpression(node)) {
      let text = node.head.text;
      node.templateSpans.forEach((span, index) => (text += `{${index}}${span.literal.text}`));
      add(text, 'template');
    } else if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
      const children = node.children;
      const hasElement = children.some(
        (child) =>
          ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child) || ts.isJsxFragment(child),
      );
      const hasExpression = children.some(
        (child) =>
          ts.isJsxExpression(child) && child.expression && !ts.isStringLiteral(child.expression),
      );
      if (!hasElement && hasExpression) {
        let text = '';
        let slot = 0;
        for (const child of children) {
          if (ts.isJsxText(child)) text += child.text;
          else if (ts.isJsxExpression(child) && child.expression) {
            if (ts.isStringLiteral(child.expression)) text += child.expression.text;
            else text += `{${slot++}}`;
          }
        }
        if (/[A-Za-z]{2}/.test(text.replace(/\{\d+\}/g, ''))) add(text, 'jsx-combined');
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
}

/** Messages thrown by the server that a person can end up reading. */
function collectApiMessages(found) {
  for (const file of walk(API_ERRORS.dir, API_ERRORS.skip)) {
    const source = readFileSync(file, 'utf8');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (ts.isNewExpression(node) && /Error$|Exception$/.test(node.expression.getText())) {
        for (const argument of node.arguments ?? []) {
          let text;
          if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))
            text = argument.text;
          else if (ts.isTemplateExpression(argument)) {
            text = argument.head.text;
            argument.templateSpans.forEach(
              (span, index) => (text += `{${index}}${span.literal.text}`),
            );
          }
          if (text) {
            const clean = normalise(text);
            if (looksHuman(clean) && clean.includes(' ')) {
              const entry = found.get(clean) ?? { files: new Set(), kinds: new Set() };
              entry.files.add(file.replace(`${repo}/`, ''));
              entry.kinds.add('server');
              found.set(clean, entry);
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
}

export function extract({ includeServer = true } = {}) {
  const found = new Map();
  for (const root of ROOTS) for (const file of walk(root.dir, root.skip)) collect(file, found);
  if (includeServer) collectApiMessages(found);
  return [...found.entries()]
    .map(([text, entry]) => ({ text, files: [...entry.files], kinds: [...entry.kinds] }))
    .sort((a, b) => a.text.localeCompare(b.text));
}

async function main() {
  const entries = extract();
  if (process.argv.includes('--missing')) {
    const { loadDictionary } = await import('./load-dictionary.mjs');
    const bn = await loadDictionary('bn');
    const missing = entries.filter((entry) => !bn[entry.text]);
    for (const entry of missing) console.log(entry.text);
    console.error(`${missing.length} of ${entries.length} texts have no Bangla yet.`);
    process.exitCode = missing.length > 0 && process.argv.includes('--strict') ? 1 : 0;
  } else {
    console.log(JSON.stringify(entries, null, 1));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
