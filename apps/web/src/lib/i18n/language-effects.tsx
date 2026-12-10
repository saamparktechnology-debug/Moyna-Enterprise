//apps/web/src/lib/i18n/language-effects.tsx
import { useEffect } from 'react';
import { LANGUAGES } from './languages';
import { useLanguage } from './language-store';

/**
 * Applies the chosen language to the whole page: sets the page's language (for screen readers and
 * fonts) and, for any language other than English, loads its dictionary and translates the page.
 * English needs nothing, and the dictionary is not downloaded unless somebody asks for it.
 * It shows nothing itself.
 */
export function LanguageEffects(): null {
  const { language } = useLanguage();

  useEffect(() => {
    const htmlLang = LANGUAGES.find((entry) => entry.code === language)?.htmlLang ?? 'en';
    document.documentElement.lang = htmlLang;
    if (language === 'en') return undefined;

    let stop: (() => void) | undefined;
    let cancelled = false;
    void Promise.all([import('./translator'), import('./dictionary')]).then(
      ([{ compileDictionary, startTranslating }, { dictionaries }]) => {
        const source = dictionaries[language];
        if (cancelled || !source) return;
        stop = startTranslating(compileDictionary(source));
      },
    );
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [language]);

  return null;
}
