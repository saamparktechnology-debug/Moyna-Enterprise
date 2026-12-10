//apps/web/src/lib/i18n/dictionary/index.ts
import type { DictionarySource } from '../translator';
import type { LanguageCode } from '../languages';
import { bn } from './bn';

/** The dictionaries by language. English is the source language and has none. */
export const dictionaries: Partial<Record<LanguageCode, DictionarySource>> = { bn };
