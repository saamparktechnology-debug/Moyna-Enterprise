//apps/web/src/lib/i18n/dictionary/bn.ts
import type { DictionarySource } from '../translator';
import { bn01 } from './bn-01';
import { bn02 } from './bn-02';
import { bn03 } from './bn-03';
import { bn04 } from './bn-04';
import { bn05 } from './bn-05';
import { bn06 } from './bn-06';
import { bn07 } from './bn-07';
import { bn08 } from './bn-08';
import { bn09 } from './bn-09';
import { bn10 } from './bn-10';
import { bn11 } from './bn-11';
import { bn12 } from './bn-12';
import { bn13 } from './bn-13';
import { bn14 } from './bn-14';

/**
 * Bangla (বাংলা) dictionary. English text is the key; `{0}`, `{1}` stand for values
 * that stay as they are (numbers, names, codes). Digits stay Western on purpose so
 * money, dates and document numbers read the same in both languages.
 */
export const bn: DictionarySource = {
  ...bn01,
  ...bn02,
  ...bn03,
  ...bn04,
  ...bn05,
  ...bn06,
  ...bn07,
  ...bn08,
  ...bn09,
  ...bn10,
  ...bn11,
  ...bn12,
  ...bn13,
  ...bn14,
};
