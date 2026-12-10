//apps/web/src/lib/i18n/languages.ts
/** The languages the interface can be shown in. The name is always written in the language itself. */
export const LANGUAGES = [
  { code: 'en', name: 'English', htmlLang: 'en' },
  { code: 'bn', name: 'বাংলা', htmlLang: 'bn' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

export function isLanguageCode(value: unknown): value is LanguageCode {
  return LANGUAGES.some((language) => language.code === value);
}
