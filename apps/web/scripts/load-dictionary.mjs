//apps/web/scripts/load-dictionary.mjs
// Loads a dictionary written in TypeScript for the i18n scripts, using Vite's own module runner.
import { runnerImport } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function loadDictionary(code = 'bn') {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const file = path.join(here, '..', 'src', 'lib', 'i18n', 'dictionary', `${code}.ts`);
  const { module } = await runnerImport(file);
  return module[code];
}
